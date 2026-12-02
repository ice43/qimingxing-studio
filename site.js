function showLink(id, address) {
  if (!address) return false;
  try {
    const url = new URL(address);
    if (url.protocol !== "https:") return false;
    const link = document.getElementById(id);
    link.href = url.href;
    link.hidden = false;
    return true;
  } catch {
    return false;
  }
}

const settings = window.qimingxingStudio;
const directAvailable = showLink("download-link", settings?.downloadUrl);
if (directAvailable) showLink("hero-download", settings.downloadUrl);
const baiduAvailable = showLink("baidu-link", settings?.baiduUrl);
const hasDownload = directAvailable || baiduAvailable;
document.getElementById("download-actions").hidden = !hasDownload;
document.getElementById("download-status").hidden = hasDownload;

if (baiduAvailable) {
  document.getElementById("baidu-option").hidden = false;
  const baiduLink = document.getElementById("baidu-link");
  const code = new URL(baiduLink.href).searchParams.get("pwd");
  if (code) {
    document.getElementById("baidu-code-value").textContent = code;
    document.getElementById("baidu-code").hidden = false;
    baiduLink.setAttribute("aria-describedby", "baidu-code-label");

    const copyButton = document.getElementById("copy-code");
    const copyStatus = document.getElementById("copy-status");
    copyButton.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(code);
        copyButton.textContent = "已复制";
        copyStatus.textContent = "已复制网盘提取码。";
      } catch {
        copyButton.textContent = "请手动复制";
        copyStatus.textContent = "请手动选择并复制网盘提取码。";
      }
    });
  }
}

document.getElementById("campaign-link").addEventListener("click", () => {
  document.getElementById("campaign").open = true;
});
document.querySelector('a[href="#quick-clip"]').addEventListener("click", () => {
  document.getElementById("quick-clip").open = true;
});

const guide = document.getElementById("guide-video");
const guideStatus = document.getElementById("guide-status");
const timestamps = Array.from(document.querySelectorAll("button[data-seek]"));
if (showLink("guide-file", settings?.guideVideoUrl)) {
  guide.src = document.getElementById("guide-file").href;
  guide.hidden = false;
  guideStatus.hidden = true;
  document.getElementById("guide-preview").hidden = true;

  const stackedGuide = window.matchMedia("(max-width: 880px)");
  function updateGuideChapter() {
    const active = timestamps.findLast(button => Number(button.dataset.seek) <= guide.currentTime + 0.001);
    for (const button of timestamps) {
      button.setAttribute("aria-current", String(button === active));
    }
  }

  function playGuideAt(seconds, { scroll, focus }) {
    guide.currentTime = seconds;
    updateGuideChapter();
    guide.play().catch(() => {});
    if (focus) guide.focus({ preventScroll: true });
    if (scroll) guide.scrollIntoView({ block: "start" });
  }

  updateGuideChapter();
  for (const button of timestamps) {
    button.disabled = false;
    button.addEventListener("click", event => {
      playGuideAt(Number(button.dataset.seek), {
        scroll: stackedGuide.matches,
        focus: stackedGuide.matches && event.detail === 0
      });
    });
  }
  for (const encounter of document.querySelectorAll("a[data-guide-jump]")) {
    encounter.addEventListener("click", event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      playGuideAt(Number(encounter.dataset.guideJump), { scroll: true, focus: event.detail === 0 });
    });
  }
  guide.addEventListener("timeupdate", updateGuideChapter);
  guide.addEventListener("error", () => {
    guideStatus.textContent = "播放器暂时无法加载，可打开 MP4。";
    guideStatus.hidden = false;
  });
}
