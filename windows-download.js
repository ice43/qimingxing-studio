(() => {
  function bindWindowsDownload(prefix, { root, raw, name, total, digest, manifestDigest, diskRequired = false }) {
  const button = document.getElementById(prefix + "-fast-button");
  const panel = document.getElementById(prefix + "-progress");
  const progress = document.getElementById(prefix + "-progress-bar");
  const message = document.getElementById(prefix + "-progress-message");
  const cancel = document.getElementById(prefix + "-cancel-button");
  const save = document.getElementById(prefix + "-save-link");
  if (!button || !panel || !progress || !message || !cancel || !save || !window.crypto?.subtle ||
      !AbortSignal.any || !AbortSignal.timeout || (diskRequired && !navigator.storage?.getDirectory)) return;
  const chunkSize = 16 * 1024 * 1024;
  const chunkCount = Math.ceil(total / chunkSize);
  const formatMB = bytes => (bytes / 1000000).toFixed(1);
  const parallel = 4;
  let transfer;

  async function sha256(bytes) {
    const hash = await crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(hash), value => value.toString(16).padStart(2, "0")).join("");
  }

  function checkedManifest(manifest) {
    if (manifest.name !== name || manifest.bytes !== total || manifest.sha256 !== digest ||
        !Array.isArray(manifest.parts) || manifest.parts.length !== chunkCount) {
      throw new Error("The requested package does not match the released version.");
    }
    return manifest.parts.map((part, index) => {
      const file = "part-" + String(index + 1).padStart(2, "0") + ".bin";
      const expectedBytes = Math.min(chunkSize, total - index * chunkSize);
      if (part.file !== file || part.bytes !== expectedBytes || !/^[a-f0-9]{64}$/.test(part.sha256)) {
        throw new Error("Malformed package part.");
      }
      return part;
    });
  }

  async function fetchPart(part, signal, report) {
    const bytes = new Uint8Array(part.bytes);
    let written = 0;
    for (let attempt = 0; attempt < 5; attempt++) {
      signal.throwIfAborted();
      const connection = new AbortController();
      let timeout;
      const touch = () => {
        clearTimeout(timeout);
        timeout = setTimeout(() => connection.abort(), 22000);
      };
      try {
        touch();
        const end = part.bytes - 1;
        const host = attempt % 2 === 0 ? root : raw;
        const response = await fetch(new URL(part.file, host), {
          signal: AbortSignal.any([signal, connection.signal]),
          credentials: "omit",
          redirect: "error",
          headers: written ? { Range: "bytes=" + written + "-" + end } : undefined
        });
        if (response.status !== 200 && (response.status !== 206 || !written)) throw new Error("HTTP " + response.status);
        const contentRange = response.headers.get("content-range");
        if (response.status === 206 && contentRange &&
            contentRange !== "bytes " + written + "-" + end + "/" + part.bytes) {
          throw new Error("Incorrect range.");
        }
        let skip = response.status === 200 ? written : 0;
        const reader = response.body.getReader();
        while (written < part.bytes) {
          touch();
          const { done, value } = await reader.read();
          if (done) throw new Error("Incomplete download.");
          const skipped = Math.min(value.length, skip);
          skip -= skipped;
          const next = value.subarray(skipped);
          if (written + next.length > part.bytes) {
            written = 0;
            report(0);
            throw new Error("Unexpected download size.");
          }
          bytes.set(next, written);
          written += next.length;
          report(written);
        }
        clearTimeout(timeout);
        await reader.cancel().catch(() => {});
        if (await sha256(bytes) !== part.sha256) {
          written = 0;
          report(0);
          throw new Error("Download integrity check failed.");
        }
        return bytes;
      } catch (error) {
        if (signal.aborted || attempt === 4) throw error;
      } finally {
        clearTimeout(timeout);
        connection.abort();
      }
    }
  }

  async function openTemporaryFile() {
    let directory, temporaryName;
    try {
      if (!navigator.storage?.getDirectory) return null;
      const storage = await navigator.storage.getDirectory();
      directory = await storage.getDirectoryHandle("greytide-download", { create: true });
      for await (const file of directory.keys()) {
        const timestamp = Number(/^(?:trial|windows|full)-(\d+)-[a-f0-9-]+\.zip$/.exec(file)?.[1]);
        if (timestamp && Date.now() - timestamp > 24 * 60 * 60 * 1000) {
          await directory.removeEntry(file).catch(() => {});
        }
      }
      temporaryName = prefix + "-" + Date.now() + "-" + crypto.randomUUID() + ".zip";
      const handle = await directory.getFileHandle(temporaryName, { create: true });
      const writer = await handle.createWritable();
      return {
        write: bytes => writer.write(bytes),
        async finish() { await writer.close(); return handle.getFile(); },
        async discard() {
          await writer.abort().catch(() => {});
          await directory.removeEntry(temporaryName).catch(() => {});
        }
      };
    } catch {
      if (directory && temporaryName) await directory.removeEntry(temporaryName).catch(() => {});
      return null;
    }
  }

  async function startDownload() {
    if (transfer) return;
    transfer = new AbortController();
    const signal = transfer.signal;
    button.disabled = true;
    cancel.hidden = false;
    panel.hidden = false;
    progress.value = 0;
    message.textContent = "准备下载…";
    const buffered = [];
    let temporary;
    try {
      temporary = await openTemporaryFile();
      if (diskRequired && !temporary) throw new Error("Browser storage is unavailable.");
      signal.throwIfAborted();
      const manifest = await fetch(new URL("manifest.json", root), {
        signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]),
        credentials: "omit",
        redirect: "error"
      });
      if (!manifest.ok) throw new Error("Package list HTTP " + manifest.status);
      const manifestBytes = await manifest.arrayBuffer();
      if (await sha256(manifestBytes) !== manifestDigest) throw new Error("Package list checksum differs.");
      const parts = checkedManifest(JSON.parse(new TextDecoder().decode(manifestBytes)));
      const started = performance.now();
      const received = parts.map(() => 0);
      const pending = new Map();
      let lastReport = 0;
      message.textContent = "正在下载。请保持此页面打开。";
      function enqueue(index) {
        if (index >= parts.length) return;
        const task = fetchPart(parts[index], signal, length => {
          received[index] = length;
          const now = performance.now();
          if (now - lastReport < 250) return;
          lastReport = now;
          const downloaded = received.reduce((sum, size) => sum + size, 0);
          const speed = downloaded / Math.max(1, (now - started) / 1000);
          progress.value = downloaded / total * 100;
          message.textContent = formatMB(downloaded) + " / " + formatMB(total) + " MB · " +
            (speed >= 100000 ? formatMB(speed) + " MB/s" : Math.round(speed / 1000) + " KB/s");
        }).then(bytes => ({ bytes }), error => ({ error }));
        pending.set(index, task);
      }
      for (let index = 0; index < parallel; index++) enqueue(index);
      for (let index = 0; index < parts.length; index++) {
        const result = await pending.get(index);
        if (result.error) throw result.error;
        signal.throwIfAborted();
        if (temporary) await temporary.write(result.bytes);
        else buffered.push(new Blob([result.bytes]));
        pending.delete(index);
        enqueue(index + parallel);
      }
      signal.throwIfAborted();
      const file = temporary ? await temporary.finish() : new Blob(buffered, { type: "application/zip" });
      signal.throwIfAborted();
      save.href = URL.createObjectURL(file);
      save.download = name;
      save.hidden = false;
      button.hidden = true;
      progress.value = 100;
      message.textContent = "安装包校验完成。点「保存 ZIP」，再完整解压压缩包。";
    } catch (error) {
      if (temporary) await temporary.discard();
      message.textContent = signal.aborted
        ? "已取消下载。"
        : "下载中断。请重试，或切换 GitHub、百度网盘入口。";
      transfer.abort();
    } finally {
      cancel.hidden = true;
      button.disabled = false;
      transfer = undefined;
    }
  }

  button.hidden = false;
  button.addEventListener("click", startDownload);
  cancel.addEventListener("click", () => transfer?.abort());
  }

  bindWindowsDownload("windows", {
    root: new URL("assets/windows-v1/", document.baseURI),
    raw: new URL("https://raw.githubusercontent.com/ice43/qimingxing-studio/7114a590def0b121630faa6aa08890776fc72b0d/assets/windows-v1/"),
    name: "Greytide-Prologue-Windows-x64.zip",
    total: 642646097,
    digest: "10bc8391864046e14df9b707fda079c6dd58393a1d3c3b109f282ca53ab57b69",
    manifestDigest: "813e333388fa2a2e906928bce19f6140430685b917718b5d570ffbc879c7a8c0"
  });

  const formal = window.qimingxingStudio?.formalDownload;
  if (formal) {
    bindWindowsDownload("full", {
      root: new URL(formal.root),
      raw: new URL(formal.root),
      name: "Greytide-Full-Windows-x64.zip",
      total: 664044254,
      digest: "e5d3d3253fb4054765a4b6a1d53240e6225775c81d71bcac8efd16852c1d62f9",
      manifestDigest: formal.manifestDigest,
      diskRequired: true
    });
  }
})();
