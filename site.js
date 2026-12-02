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

const chapterList = document.querySelector(".chapter-tabs");
const chapters = Array.from(chapterList.querySelectorAll('[role="tab"]'), tab => ({
  tab,
  panel: document.getElementById(tab.getAttribute("aria-controls"))
}));

function selectChapter(selected) {
  for (const chapter of chapters) {
    const active = chapter === selected;
    chapter.tab.setAttribute("aria-selected", String(active));
    chapter.tab.tabIndex = active ? 0 : -1;
    chapter.panel.hidden = !active;
  }
}

for (const [index, chapter] of chapters.entries()) {
  chapter.panel.setAttribute("role", "tabpanel");
  chapter.panel.setAttribute("aria-labelledby", chapter.tab.id);
  chapter.tab.addEventListener("click", () => selectChapter(chapter));
  chapter.tab.addEventListener("keydown", event => {
    const targets = {
      ArrowLeft: (index - 1 + chapters.length) % chapters.length,
      ArrowRight: (index + 1) % chapters.length,
      Home: 0,
      End: chapters.length - 1
    };
    if (!Object.hasOwn(targets, event.key)) return;
    event.preventDefault();
    const next = chapters[targets[event.key]];
    selectChapter(next);
    next.tab.focus();
  });
}

selectChapter(chapters[0]);
chapterList.hidden = false;

document.querySelector('a[href="#lesson-clip"]').addEventListener("click", () => {
  document.getElementById("lesson-clip").open = true;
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

  updateGuideChapter();
  for (const button of timestamps) {
    button.disabled = false;
    button.addEventListener("click", event => {
      guide.currentTime = Number(button.dataset.seek);
      updateGuideChapter();
      guide.play().catch(() => {});
      if (stackedGuide.matches) {
        if (event.detail === 0) guide.focus({ preventScroll: true });
        guide.scrollIntoView({ block: "start" });
      }
    });
  }
  guide.addEventListener("timeupdate", updateGuideChapter);
  guide.addEventListener("error", () => {
    guideStatus.textContent = "播放器暂时无法加载，可打开 MP4。";
    guideStatus.hidden = false;
  });
}
