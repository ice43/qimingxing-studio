const trailer = document.getElementById("trailer-video");
const trailerCover = document.getElementById("trailer-cover");
const trailerStart = document.getElementById("trailer-start");
const trailerBack = document.getElementById("trailer-back");
const trailerMessage = document.getElementById("trailer-message");
let bufferTimer;

function clearBufferMessage() {
  clearTimeout(bufferTimer);
  trailerMessage.textContent = "";
}

function watchBuffer() {
  clearTimeout(bufferTimer);
  if (trailer.hidden || trailer.paused) return;
  bufferTimer = setTimeout(() => {
    if (!trailer.hidden && !trailer.paused && trailer.readyState < 3) {
      trailerMessage.textContent = "宣传片仍在缓冲。可以直接打开视频，也可以先下载正式版或进入网页试玩。";
    }
  }, 8000);
}

trailer.addEventListener("waiting", watchBuffer);
trailer.addEventListener("playing", clearBufferMessage);
trailer.addEventListener("pause", () => {
  if (!trailer.hidden) clearBufferMessage();
});

function showTrailerCover() {
  clearBufferMessage();
  trailer.pause();
  trailer.hidden = true;
  trailerBack.hidden = true;
  trailerCover.hidden = false;
  trailerStart.focus({ preventScroll: true });
}

function showTrailerError() {
  if (trailer.hidden) return;
  showTrailerCover();
  trailerMessage.textContent = "暂时无法播放。可重试或直接打开视频，游戏也可通过上方的百度网盘下载。";
}

trailerStart.addEventListener("click", async event => {
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  trailerCover.hidden = true;
  trailer.hidden = false;
  trailerBack.hidden = false;
  trailerMessage.textContent = "";
  if (trailer.error) trailer.load();
  if (trailer.ended) trailer.currentTime = 0;
  trailer.focus({ preventScroll: true });
  try {
    const started = trailer.play();
    watchBuffer();
    await started;
  } catch (error) {
    if (error.name !== "AbortError") showTrailerError();
  }
});
trailer.addEventListener("error", showTrailerError);
trailerBack.addEventListener("click", showTrailerCover);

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
const androidAvailable = showLink("android-link", settings?.androidUrl);
const appleAvailable = showLink("apple-link", settings?.testFlightUrl);
const userAgent = navigator.userAgent;
const android = /Android/i.test(userAgent);
const apple = /iPhone|iPad|iPod/i.test(userAgent)
  || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const mobile = android || apple || Boolean(navigator.userAgentData?.mobile) || /HarmonyOS|Mobile/i.test(userAgent);
const platformCards = document.getElementById("trial-platforms");
if (apple) platformCards.prepend(document.getElementById("trial-apple"));
else if (android) platformCards.prepend(document.getElementById("trial-android"));

document.getElementById("download-actions").hidden = mobile || !hasDownload;
document.getElementById("download-status").hidden = mobile || hasDownload;
document.getElementById("windows-transfer").hidden = !mobile || !hasDownload;
document.getElementById("android-download-actions").hidden = !androidAvailable;
document.getElementById("apple-download-actions").hidden = !appleAvailable;
document.getElementById("android-status").hidden = androidAvailable;
document.getElementById("android-instructions").hidden = !androidAvailable;
document.getElementById("apple-status").hidden = appleAvailable;
document.getElementById("trial-wechat").hidden = !/MicroMessenger/i.test(userAgent);
if (androidAvailable && Number.isFinite(settings.androidBytes)) {
  document.getElementById("android-size").textContent =
    "序章三关测试版 · 约 " + Math.ceil(settings.androidBytes / 1000000) + " MB";
}

const windowsShare = document.getElementById("windows-share");
windowsShare.addEventListener("click", async event => {
  event.preventDefault();
  try {
    await navigator.clipboard.writeText(windowsShare.href);
    document.getElementById("windows-share-status").textContent = "已复制。";
  } catch {
    windowsShare.textContent = windowsShare.href;
    document.getElementById("windows-share-status").textContent = "可长按链接复制。";
  }
});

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

for (const link of document.querySelectorAll("[data-open-quick]")) {
  link.addEventListener("click", () => {
    document.getElementById("quick-clip").open = true;
  });
}

const guideArchive = document.getElementById("guide-full");
for (const link of document.querySelectorAll("[data-open-guide]")) {
  link.addEventListener("click", event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    guideArchive.open = true;
  });
}
function revealGuideChapter() {
  if (location.hash === "#guide-chapters") guideArchive.open = true;
}
revealGuideChapter();
window.addEventListener("hashchange", revealGuideChapter);

const pageVideos = document.querySelectorAll("main video");
for (const video of pageVideos) {
  video.addEventListener("play", () => {
    for (const other of pageVideos) {
      if (other !== video && !other.paused) other.pause();
    }
  });
}

for (const recording of document.querySelectorAll("[data-recording]")) {
  const video = recording.querySelector("video");
  const playButton = recording.querySelector("[data-recording-play]");
  const cues = recording.querySelector(".recording-cues");
  const status = recording.querySelector(".recording-status");
  const loadError = "本关录像暂时无法播放，可重试或下载本关 MP4。";

  async function playRecording(time) {
    if (video.error) video.load();
    if (time !== undefined || video.ended) video.currentTime = time ?? 0;
    video.focus({ preventScroll: true });
    video.scrollIntoView({ block: "nearest" });
    try {
      await video.play();
    } catch (error) {
      if (error.name === "AbortError") return;
      status.textContent = error.name === "NotAllowedError" ? "请点播放器上的播放按钮继续。" : loadError;
    }
  }

  playButton.hidden = false;
  cues.hidden = false;
  playButton.addEventListener("click", () => playRecording());
  for (const cue of cues.querySelectorAll("button")) {
    cue.addEventListener("click", () => playRecording(Number(cue.dataset.recordingTime)));
  }
  video.addEventListener("waiting", () => {
    if (!video.paused) status.textContent = "正在加载本关录像…";
  });
  video.addEventListener("playing", () => { status.textContent = ""; });
  video.addEventListener("pause", () => {
    if (!video.error) status.textContent = "";
  });
  video.addEventListener("error", () => { status.textContent = loadError; });
}

showLink("guide-file", settings?.guideVideoUrl);

const guide = document.getElementById("guide-video");
const guideStatus = document.getElementById("guide-status");
const timestamps = Array.from(document.querySelectorAll("button[data-seek]"));
const boundaries = settings?.guideSegmentBoundaries;
guideArchive.addEventListener("toggle", () => {
  if (!guideArchive.open) guide.pause();
});
if (boundaries?.length > 1) {
  const segmentPicker = document.getElementById("guide-segment");
  const segmentFile = document.getElementById("guide-segment-file");
  const retryButton = document.getElementById("guide-retry");
  const stackedGuide = window.matchMedia("(max-width: 880px)");
  const segmentStarts = boundaries.slice(0, -1);
  let currentSegment = -1;
  let pendingSeek = null;
  let bufferingTimer = 0;
  let playRequest = 0;

  guide.hidden = false;
  document.getElementById("guide-preview").hidden = true;
  document.getElementById("guide-segments").hidden = false;

  function timecode(seconds) {
    const rounded = Math.round(seconds);
    return [Math.floor(rounded / 60), rounded % 60].map(value => String(value).padStart(2, "0")).join(":");
  }

  for (const [index, start] of segmentStarts.entries()) {
    const label = `${index + 1} · ${timecode(start)}–${timecode(boundaries[index + 1])}`;
    segmentPicker.add(new Option(label, index));
  }

  function updateGuideChapter(seconds) {
    let active = timestamps[0];
    for (const button of timestamps) {
      if (Number(button.dataset.seek) <= seconds + 0.04) active = button;
    }
    for (const button of timestamps) {
      button.setAttribute("aria-current", String(button === active));
    }
  }

  function showGuideStatus(message = "", canRetry = false) {
    guideStatus.textContent = message;
    guideStatus.hidden = !message;
    retryButton.hidden = !canRetry;
  }

  function stopBufferingTimer() {
    window.clearTimeout(bufferingTimer);
    bufferingTimer = 0;
  }

  function beginBuffering() {
    if (bufferingTimer || !retryButton.hidden) return;
    showGuideStatus("正在加载本段…");
    bufferingTimer = window.setTimeout(() => {
      bufferingTimer = 0;
      showGuideStatus("本段加载较慢，可重试或打开本段 MP4。", true);
    }, 8000);
  }

  function applyPendingSeek() {
    if (pendingSeek === null || guide.readyState < 1 || guide.currentSrc !== segmentFile.href) return;
    const target = Math.min(pendingSeek, Math.max(0, guide.duration - 0.05));
    pendingSeek = null;
    if (Math.abs(guide.currentTime - target) > 0.02) guide.currentTime = target;
  }

  function openSegment(index, offset = 0, { play = true, reload = false } = {}) {
    const request = ++playRequest;
    stopBufferingTimer();
    showGuideStatus();
    const nextFile = `assets/guide/part-${String(index).padStart(2, "0")}.mp4`;
    pendingSeek = offset;
    if (currentSegment !== index) {
      currentSegment = index;
      guide.src = nextFile;
      segmentFile.href = nextFile;
      segmentPicker.value = String(index);
    } else if (reload) {
      guide.load();
    }
    updateGuideChapter(segmentStarts[index] + offset);
    applyPendingSeek();
    if (!play) return;

    beginBuffering();
    guide.play()?.catch(error => {
      if (request !== playRequest || error.name === "AbortError") return;
      stopBufferingTimer();
      const message = error.name === "NotAllowedError"
        ? "请点播放器上的播放按钮继续。"
        : "本段暂时无法播放，可重试或打开本段 MP4。";
      showGuideStatus(message, true);
    });
  }

  function playGuideAt(seconds, { scroll, focus }) {
    let index = 0;
    while (index + 1 < segmentStarts.length && segmentStarts[index + 1] <= seconds) index += 1;
    openSegment(index, seconds - segmentStarts[index]);
    if (focus) guide.focus({ preventScroll: true });
    if (scroll) guide.scrollIntoView({ block: "start" });
  }

  openSegment(0, 0, { play: false });
  segmentPicker.addEventListener("change", () => openSegment(Number(segmentPicker.value)));
  retryButton.addEventListener("click", () => {
    openSegment(currentSegment, pendingSeek ?? guide.currentTime, { reload: true });
  });

  for (const button of timestamps) {
    button.disabled = false;
    button.addEventListener("click", event => {
      playGuideAt(Number(button.dataset.seek), {
        scroll: stackedGuide.matches,
        focus: stackedGuide.matches && event.detail === 0
      });
    });
  }
  guide.addEventListener("loadedmetadata", applyPendingSeek);
  guide.addEventListener("timeupdate", () => {
    updateGuideChapter(segmentStarts[currentSegment] + (pendingSeek ?? guide.currentTime));
  });
  guide.addEventListener("play", () => {
    if (guide.readyState < 3) beginBuffering();
  });
  guide.addEventListener("waiting", () => {
    if (!guide.paused) beginBuffering();
  });
  guide.addEventListener("playing", () => {
    stopBufferingTimer();
    showGuideStatus();
  });
  guide.addEventListener("pause", () => {
    if (guide.paused) {
      stopBufferingTimer();
      if (retryButton.hidden) showGuideStatus();
    }
  });
  guide.addEventListener("ended", () => {
    if (currentSegment + 1 < segmentStarts.length) openSegment(currentSegment + 1);
  });
  guide.addEventListener("error", () => {
    stopBufferingTimer();
    showGuideStatus("本段加载失败，可重试或打开本段 MP4。", true);
  });
}
