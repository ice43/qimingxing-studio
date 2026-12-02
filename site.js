function showDownload(id, address) {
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

const downloads = window.qimingxingStudio;
const directAvailable = showDownload("download-link", downloads?.downloadUrl);
const baiduAvailable = showDownload("baidu-link", downloads?.baiduUrl);
document.getElementById("download-status").hidden = directAvailable || baiduAvailable;
document.getElementById("baidu-status").hidden = !directAvailable || baiduAvailable;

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
if (showDownload("guide-file", downloads?.guideVideoUrl)) {
  guide.src = document.getElementById("guide-file").href;
  guide.hidden = false;
  guideStatus.hidden = true;
  document.getElementById("guide-preview").hidden = true;
  for (const button of timestamps) {
    button.disabled = false;
    button.addEventListener("click", () => {
      guide.currentTime = Number(button.dataset.seek);
      guide.play().catch(() => {});
    });
  }
  guide.addEventListener("timeupdate", () => {
    const active = timestamps.findLast(button => Number(button.dataset.seek) <= guide.currentTime);
    for (const button of timestamps) button.setAttribute("aria-current", String(button === active));
  });
  guide.addEventListener("error", () => {
    guideStatus.textContent = "播放器暂时无法加载，可打开 MP4。";
    guideStatus.hidden = false;
  });
}
