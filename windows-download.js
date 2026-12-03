(() => {
  const button = document.getElementById("windows-fast-button");
  const panel = document.getElementById("windows-progress");
  const progress = document.getElementById("windows-progress-bar");
  const message = document.getElementById("windows-progress-message");
  const cancel = document.getElementById("windows-cancel-button");
  if (!button || !panel || !progress || !message || !cancel || !window.crypto?.subtle) return;

  const root = new URL("assets/windows-v1/", document.baseURI);
  const name = "Greytide-Prologue-Windows-x64.zip";
  const total = 642646097;
  const digest = "10bc8391864046e14df9b707fda079c6dd58393a1d3c3b109f282ca53ab57b69";
  const chunkSize = 16 * 1024 * 1024;
  const chunkCount = Math.ceil(total / chunkSize);
  const formatMB = bytes => (bytes / 1000000).toFixed(1);
  let transfer;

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

  async function fetchPart(part, signal) {
    for (let attempt = 0; attempt < 3; attempt++) {
      signal.throwIfAborted();
      try {
        const response = await fetch(new URL(part.file, root), { signal, redirect: "error" });
        if (!response.ok) throw new Error("HTTP " + response.status);
        const bytes = await response.arrayBuffer();
        if (bytes.byteLength !== part.bytes) throw new Error("Incomplete download.");
        const hash = await crypto.subtle.digest("SHA-256", bytes);
        const hex = Array.from(new Uint8Array(hash), value => value.toString(16).padStart(2, "0")).join("");
        if (hex !== part.sha256) throw new Error("Download integrity check failed.");
        return bytes;
      } catch (error) {
        if (signal.aborted || attempt === 2) throw error;
      }
    }
  }

  async function chooseFile() {
    if (typeof window.showSaveFilePicker !== "function") return null;
    try {
      return await window.showSaveFilePicker({
        suggestedName: name,
        types: [{ description: "ZIP 压缩包", accept: { "application/zip": [".zip"] } }]
      });
    } catch (error) {
      if (error.name === "SecurityError" || error.name === "NotSupportedError") return null;
      throw error;
    }
  }

  function saveAsDownload(blobs) {
    const url = URL.createObjectURL(new Blob(blobs, { type: "application/zip" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 60000);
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
    let writable;
    try {
      const selectedFile = await chooseFile();
      signal.throwIfAborted();
      const manifest = await fetch(new URL("manifest.json", root), { signal, redirect: "error" });
      if (!manifest.ok) throw new Error("Package list HTTP " + manifest.status);
      const parts = checkedManifest(await manifest.json());
      if (selectedFile) writable = await selectedFile.createWritable();
      const started = performance.now();
      let downloaded = 0;
      message.textContent = "正在下载。请保持此页面打开。";
      for (let index = 0; index < parts.length; index += 3) {
        const batch = await Promise.all(parts.slice(index, index + 3).map(part => fetchPart(part, signal)));
        for (const bytes of batch) {
          signal.throwIfAborted();
          if (writable) await writable.write(bytes);
          else buffered.push(new Blob([bytes]));
          downloaded += bytes.byteLength;
          const speed = downloaded / Math.max(1, (performance.now() - started) / 1000);
          progress.value = downloaded / total * 100;
          message.textContent = formatMB(downloaded) + " / " + formatMB(total) + " MB · " + formatMB(speed) + " MB/s";
        }
      }
      signal.throwIfAborted();
      if (writable) await writable.close();
      else saveAsDownload(buffered);
      message.textContent = "安装包校验完成。请完整解压 ZIP，再打开 Greytide-Prologue.exe。";
    } catch (error) {
      if (writable) await writable.abort().catch(() => {});
      message.textContent = signal.aborted || error.name === "AbortError"
        ? "已取消下载。"
        : "下载中断。可重试快速下载或使用百度网盘。";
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
})();
