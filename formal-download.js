(() => {
  const config = window.qimingxingStudio?.formalDownload;
  const button = document.getElementById('full-fast-button');
  const panel = document.getElementById('full-progress');
  const progress = document.getElementById('full-progress-bar');
  const status = document.getElementById('full-progress-message');
  const pause = document.getElementById('full-cancel-button');
  const save = document.getElementById('full-save-link');
  if (!config || !button || !panel || !progress || !status || !pause || !save ||
      !window.crypto?.subtle || !navigator.storage?.getDirectory || !navigator.locks ||
      !AbortSignal.any || !AbortSignal.timeout) return;

  const name = 'Greytide-Full-Windows-x64.zip';
  const bytes = 664044254;
  const zipDigest = 'e5d3d3253fb4054765a4b6a1d53240e6225775c81d71bcac8efd16852c1d62f9';
  const partSize = 16 * 1024 * 1024;
  const archiveRangeSize = 4 * 1024 * 1024;
  const sources = config.sources.map(source => new URL(source));
  const archiveSource = config.archiveUrl ? new URL(config.archiveUrl, document.baseURI) : null;
  const partSources = archiveSource ? [archiveSource, ...sources] : sources;
  const manifestSources = sources.map(source => new URL('manifest.json', source));
  if (config.manifestUrl) manifestSources.unshift(new URL(config.manifestUrl, document.baseURI));
  const cacheKey = 'greytide-full-' + config.manifestDigest.slice(0, 20);
  const mb = count => (count / 1e6).toFixed(1);
  let active;

  function requestFor(source, options) {
    const url = new URL(source);
    const headers = new Headers(options.headers);
    if (url.hostname === 'api.github.com') {
      url.searchParams.set('ref', config.commit);
      headers.set('Accept', 'application/vnd.github.raw+json');
    }
    return fetch(url, { ...options, credentials: 'omit', cache: 'no-store', redirect: 'error', headers });
  }

  async function digest(data) {
    const hash = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(hash), value => value.toString(16).padStart(2, '0')).join('');
  }

  function validatedParts(manifest) {
    const parts = manifest.parts;
    if (manifest.name !== name || manifest.bytes !== bytes || manifest.sha256 !== zipDigest ||
        !Array.isArray(parts) || parts.length !== Math.ceil(bytes / partSize)) {
      throw new Error('Archive manifest does not match this release.');
    }
    return parts.map((part, index) => {
      const offset = index * partSize;
      const file = 'part-' + String(index + 1).padStart(2, '0') + '.bin';
      if (part.file !== file || part.bytes !== Math.min(partSize, bytes - offset) ||
          !/^[a-f0-9]{64}$/.test(part.sha256)) {
        throw new Error('Invalid manifest part.');
      }
      return { ...part, offset };
    });
  }

  async function loadManifest(signal) {
    let lastError;
    for (const source of manifestSources) {
      try {
        const response = await requestFor(source, {
          signal: AbortSignal.any([signal, AbortSignal.timeout(9000)]),
        });
        if (!response.ok) throw new Error('Manifest HTTP ' + response.status);
        const data = await response.arrayBuffer();
        if (await digest(data) !== config.manifestDigest) throw new Error('Manifest SHA-256 mismatch.');
        validatedParts(JSON.parse(new TextDecoder().decode(data)));
        return data;
      } catch (error) {
        signal.throwIfAborted();
        lastError = error;
      }
    }
    throw lastError;
  }

  async function readFile(directory, filename) {
    try {
      return await (await directory.getFileHandle(filename)).getFile();
    } catch (error) {
      if (error.name !== 'NotFoundError') throw error;
      return null;
    }
  }

  async function fetchPart(part, signal, report) {
    const data = new Uint8Array(part.bytes);
    let written = 0;
    let failures = 0;
    while (written < part.bytes) {
      signal.throwIfAborted();
      const connection = new AbortController();
      const idle = 18000;
      let timer;
      const renew = () => {
        clearTimeout(timer);
        timer = setTimeout(() => connection.abort(new Error('Download stalled.')), idle);
      };
      let reader;
      try {
        renew();
        const source = partSources[failures % partSources.length];
        const fromArchive = source === archiveSource;
        const offset = fromArchive ? part.offset : 0;
        const limit = fromArchive ? Math.min(written + archiveRangeSize, part.bytes) : part.bytes;
        const start = offset + written;
        const end = offset + limit - 1;
        const useRange = fromArchive || written > 0;
        const url = fromArchive ? source : new URL(part.file, source);
        const response = await requestFor(url, {
          signal: AbortSignal.any([signal, connection.signal]),
          headers: useRange ? { Range: `bytes=${start}-${end}` } : undefined,
        });
        const validStatus = response.status === 206 ? useRange : !fromArchive && response.status === 200;
        if (!validStatus) {
          await response.body?.cancel();
          throw new Error('Download HTTP ' + response.status);
        }
        const expectedRange = `bytes ${start}-${end}/${fromArchive ? bytes : part.bytes}`;
        const contentRange = response.headers.get('content-range');
        if (response.status === 206 && (fromArchive || contentRange) && contentRange !== expectedRange) {
          await response.body?.cancel();
          throw new Error('Invalid download range.');
        }
        let skip = response.status === 200 ? written : 0;
        reader = response.body.getReader();
        while (written < limit) {
          renew();
          const { done, value } = await reader.read();
          if (done) throw new Error('Download ended before the part was complete.');
          const alreadyReceived = Math.min(value.length, skip);
          skip -= alreadyReceived;
          const chunk = value.subarray(alreadyReceived);
          if (written + chunk.length > limit) {
            written = 0;
            report(0);
            throw new Error('Unexpected part length.');
          }
          data.set(chunk, written);
          written += chunk.length;
          report(written);
        }
        clearTimeout(timer);
        if (written === part.bytes) {
          if (await digest(data) !== part.sha256) {
            written = 0;
            report(0);
            throw new Error('Part SHA-256 mismatch.');
          }
          return data;
        }
      } catch (error) {
        signal.throwIfAborted();
        failures += 1;
        if (failures >= 9) throw new Error(`${part.file}: ${error.message}`, { cause: error });
        console.debug(`Greytide download retry ${part.file}, next line ${1 + (failures % partSources.length)}`);
      } finally {
        clearTimeout(timer);
        reader?.cancel().catch(() => {});
        connection.abort();
      }
    }
  }

  async function cachePart(directory, part, data) {
    const handle = await directory.getFileHandle(part.file, { create: true });
    const writer = await handle.createWritable();
    try {
      await writer.write(data);
      await writer.close();
    } catch (error) {
      await writer.abort().catch(() => {});
      throw error;
    }
  }

  async function existingArchive(directory, parts, signal) {
    const file = await readFile(directory, name);
    if (file?.size !== bytes) return null;
    for (const part of parts) {
      signal.throwIfAborted();
      const slice = file.slice(part.offset, part.offset + part.bytes);
      if (await digest(await slice.arrayBuffer()) !== part.sha256) return null;
    }
    return file;
  }

  async function assemble(directory, parts, signal) {
    const handle = await directory.getFileHandle(name, { create: true });
    const writer = await handle.createWritable();
    try {
      for (const part of parts) {
        signal.throwIfAborted();
        const file = await readFile(directory, part.file);
        if (file?.size !== part.bytes) throw new Error('A verified part disappeared.');
        await writer.write(file);
      }
      await writer.close();
    } catch (error) {
      await writer.abort().catch(() => {});
      throw error;
    }
    const file = await handle.getFile();
    if (file.size !== bytes) throw new Error('The assembled ZIP size does not match.');
    for (const part of parts) await directory.removeEntry(part.file).catch(() => {});
    return file;
  }

  async function download(controller) {
    const signal = controller.signal;
    const storage = await navigator.storage.getDirectory();
    const directory = await storage.getDirectoryHandle(cacheKey, { create: true });
    const manifest = await readFile(directory, 'manifest.json');
    let manifestData = manifest ? await manifest.arrayBuffer() : null;
    if (!manifestData || await digest(manifestData) !== config.manifestDigest) {
      manifestData = await loadManifest(signal);
      await cachePart(directory, { file: 'manifest.json' }, manifestData);
    }
    const parts = validatedParts(JSON.parse(new TextDecoder().decode(manifestData)));
    status.textContent = '检查上次已下载的分段…';
    const existing = await existingArchive(directory, parts, signal);
    if (existing) return existing;

    const sizes = new Array(parts.length).fill(0);
    const cached = new Set();
    let cachedBytes = 0;
    for (const [index, part] of parts.entries()) {
      signal.throwIfAborted();
      const file = await readFile(directory, part.file);
      if (file?.size === part.bytes && await digest(await file.arrayBuffer()) === part.sha256) {
        cached.add(index);
        cachedBytes += part.bytes;
        sizes[index] = part.bytes;
      }
    }

    status.dataset.cachedBytes = String(cachedBytes);
    status.dataset.completedParts = String(cached.size);
    const started = performance.now();
    let lastPaint = 0;
    let nextIndex = 0;
    let firstError;
    function report(force = false) {
      const now = performance.now();
      if (!force && now - lastPaint < 300) return;
      lastPaint = now;
      const received = sizes.reduce((total, size) => total + size, 0);
      const speed = mb((received - cachedBytes) / Math.max(1, (now - started) / 1000));
      progress.value = received / bytes * 100;
      status.textContent = `${mb(received)} / ${mb(bytes)} MB · ${speed} MB/s`;
    }
    report(true);

    async function worker() {
      try {
        while (nextIndex < parts.length) {
          signal.throwIfAborted();
          const index = nextIndex++;
          if (cached.has(index)) continue;
          const part = parts[index];
          const data = await fetchPart(part, signal, size => {
            sizes[index] = size;
            report();
          });
          await cachePart(directory, part, data);
          cached.add(index);
          status.dataset.completedParts = String(cached.size);
        }
      } catch (error) {
        if (!signal.aborted) {
          firstError = error;
          controller.abort(error);
        }
      }
    }
    await Promise.all(Array.from({ length: 4 }, worker));
    if (firstError) throw firstError;
    signal.throwIfAborted();
    report(true);
    status.textContent = '合并已校验的分段，生成 ZIP…';
    return assemble(directory, parts, signal);
  }

  async function start() {
    if (active) return;
    const controller = new AbortController();
    active = controller;
    panel.hidden = false;
    button.disabled = true;
    pause.hidden = false;
    save.hidden = true;
    progress.value = 0;
    status.textContent = '检查可用下载线路…';
    try {
      const file = await navigator.locks.request(cacheKey, { ifAvailable: true }, lock => {
        if (!lock) throw new Error('Another tab is downloading this package.');
        return download(controller);
      });
      controller.signal.throwIfAborted();
      save.href = URL.createObjectURL(file);
      save.download = name;
      save.hidden = false;
      button.hidden = true;
      progress.value = 100;
      status.textContent = '校验完成。点击「保存正式版 ZIP」。';
    } catch (error) {
      const paused = controller.signal.reason?.name === 'AbortError';
      if (!paused) console.warn('Greytide formal download:', error.message);
      status.textContent = paused
        ? '已暂停。继续时会复用已校验的分段。'
        : '下载中断。可点击「继续分段下载」，或改用上方的百度网盘。';
      const cloud = document.getElementById('formal-baidu-download');
      if (!paused && cloud) {
        const link = cloud.cloneNode(false);
        link.removeAttribute('id');
        link.textContent = '百度网盘下载正式版 · f66t ↗';
        status.textContent = '下载中断。可继续分段下载，或从网盘重新下载：';
        status.append(link);
      }
      button.textContent = '继续分段下载';
    } finally {
      active = undefined;
      button.disabled = false;
      pause.hidden = true;
    }
  }

  button.hidden = false;
  button.addEventListener('click', start);
  pause.addEventListener('click', () => active?.abort());
})();
