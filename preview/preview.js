const chapters = new Map([
  [1, "序章一 · 整军出征"],
  [2, "序章二 · 知敌而战"],
  [3, "序章三 · 巨神镇压"],
  [6, "第 6 关 · 誓桥·双营会师"],
  [8, "第 8 关 · 黑暗灯塔"],
]);
const guidedChapters = new Set([6, 8]);
const openingHint = "开战后可查看当前行动的建议及依据。";
const introductions = new Map([
  [1, "先把盾兵布在前排、游侠放在后方。跟随关卡指引，练习移动、攻击和使用技能。"],
  [2, "先看敌人的护甲和法术抗性。让目标沾水，再用雷系技能触发元素反应。"],
  [3, "巨神的外部部位会复苏。先让输出部队就位，再打破最后一个部位，趁核心暴露时集火。"],
  [6, "至少守住一座营地。给补给车留出通道，再决定游侠是提前支援，还是留到第三波从敌后突袭。"],
  [8, "留意守塔法师的护盾和元素变化。成年雪怪到场后，先看两名首领谁会行动，再安排控制和输出。"],
]);

const selection = document.querySelector("#selection");
const player = document.querySelector("#player");
const title = document.querySelector("#mission-title");
const canvas = document.querySelector("#game");
const loading = document.querySelector("#loading");
const loadingText = document.querySelector("#loading-text");
const progress = document.querySelector("#loading-progress");
const retry = document.querySelector("#retry");
const loadDownload = document.querySelector(".load-download");
const runtimeConfiguration = document.querySelector("#runtime-configuration");
const choose = document.querySelector("#choose");
const fullscreen = document.querySelector("#fullscreen");
const guide = document.querySelector("#guide");
const guideContext = document.querySelector("#guide-context");
const agent = document.querySelector("#agent");
const confirmation = document.querySelector("#agent-confirmation");
const modeSelection = document.querySelector("#mode-selection");
const hint = document.querySelector("#hint");
const guideStatus = document.querySelector("#guide-status");
const explanation = document.querySelector("#explanation");
const message = document.querySelector("#player-message");
const subtitleBar = document.querySelector("#subtitle-bar");
const subtitle = document.querySelector("#subtitle");
const subtitleToggle = document.querySelector("#subtitle-toggle");

let engine;
let startup;
let engineReady = false;
let desiredChapter = 0;
let sentChapter = 0;
let playableChapter = 0;
let aiOn = false;
let finished = false;
let returning = false;
let chapterButton;
let pendingChoice;
let startWithAssist = false;
let readyTimeout;
let startupPhase = "loader";
let subtitleTimer;
let captionReadyAt = 0;
let nextCaption = "";

function send(method, value = "") {
  engine.SendMessage("GreytideWebPreview", method, String(value));
}

function showMessage(value) {
  message.hidden = !value;
  message.textContent = value;
}

function showCaption(value, readingTime) {
  clearTimeout(subtitleTimer);
  nextCaption = "";
  captionReadyAt = performance.now() + readingTime;
  subtitle.textContent = value;
}

function queueCaption(value) {
  nextCaption = value;
  clearTimeout(subtitleTimer);
  subtitleTimer = setTimeout(() => showCaption(nextCaption, 3200), Math.max(0, captionReadyAt - performance.now()));
}

function updateGuide() {
  guide.hidden = !guidedChapters.has(desiredChapter);
  const available = guidedChapters.has(playableChapter) && !finished && !returning;
  agent.disabled = !available;
  hint.disabled = !available || aiOn;
  guideContext.textContent = desiredChapter === 6
    ? "AI 代理指挥时，援军支援和突袭仍由你选择。"
    : "可随时交还手动操作。";
  agent.setAttribute("aria-pressed", String(aiOn));
  agent.textContent = aiOn ? "接回手动指挥" : "开启 AI 代理指挥";
  guideStatus.textContent = aiOn ? "AI 正在代理指挥" : "手动指挥";
}

function setCanvasAccessible(value) {
  canvas.toggleAttribute("inert", !value);
  canvas.setAttribute("aria-hidden", String(!value));
}

function showLoadActions(value) {
  retry.hidden = !value;
  if (loadDownload) loadDownload.hidden = !value;
}

function showSelection() {
  clearTimeout(readyTimeout);
  if (confirmation.open) confirmation.close("cancel");
  desiredChapter = sentChapter = playableChapter = 0;
  startWithAssist = false;
  showCaption("", 0);
  subtitleBar.hidden = true;
  aiOn = finished = returning = false;
  choose.disabled = false;
  setCanvasAccessible(false);
  player.hidden = true;
  selection.hidden = false;
  const url = new URL(location.href);
  if (url.searchParams.has("chapter")) {
    url.searchParams.delete("chapter");
    url.searchParams.delete("mode");
    history.replaceState(history.state, "", url);
  }
  if (document.fullscreenElement === player) document.exitFullscreen().catch(() => {});
  chapterButton?.focus();
}

function showLoadFailure() {
  clearTimeout(readyTimeout);
  if (!desiredChapter || returning || playableChapter) return;
  loading.hidden = false;
  progress.hidden = true;
  setCanvasAccessible(false);
  if (startupPhase === "loader") {
    loadingText.textContent = "游戏启动文件连接超时。请重新载入。";
  } else if (startupPhase === "resources") {
    loadingText.textContent = "游戏资源载入失败。请重新载入，或下载正式版。";
  } else {
    loadingText.textContent = "战场启动失败。请重新载入，或下载正式版。";
  }
  showLoadActions(true);
}

function reloadPreview(chapter) {
  const url = new URL(location.href);
  if (chapter) url.searchParams.set("chapter", String(chapter));
  else url.searchParams.delete("chapter");
  if (chapter && startWithAssist) url.searchParams.set("mode", "assist");
  else url.searchParams.delete("mode");
  window.location.assign(url);
}

function watchStartup() {
  clearTimeout(readyTimeout);
  readyTimeout = window.setTimeout(showLoadFailure, 120000);
}

function sendPendingChapter() {
  if (!desiredChapter || sentChapter || returning || !engine || !engineReady) return;
  clearTimeout(readyTimeout);
  sentChapter = desiredChapter;
  startupPhase = "battle";
  progress.hidden = false;
  showLoadActions(false);
  loadingText.textContent = "正在载入「" + chapters.get(desiredChapter) + "」";
  progress.removeAttribute("value");
  showMessage("");
  readyTimeout = window.setTimeout(showLoadFailure, 60000);
  send("SelectChapter", desiredChapter);
}

window.greytidePublish = (kind, value) => {
  if (kind === "ready") {
    engineReady = true;
    sendPendingChapter();
    return;
  }
  if (kind === "selection") {
    showSelection();
    return;
  }
  if (!desiredChapter || returning) return;
  if (kind === "playable" && Number(value) === sentChapter) {
    clearTimeout(readyTimeout);
    playableChapter = Number(value);
    fullscreen.disabled = !player.requestFullscreen || !document.fullscreenEnabled;
    loading.hidden = true;
    showLoadActions(false);
    subtitleBar.hidden = false;
    showCaption(introductions.get(playableChapter), 6500);
    setCanvasAccessible(true);
    updateGuide();
    canvas.focus({ preventScroll: true });
    if (startWithAssist && guidedChapters.has(playableChapter)) {
      startWithAssist = false;
      send("SetAgent", "on");
    }
  } else if (kind === "agent") {
    aiOn = value === "on";
    showMessage("");
    updateGuide();
  } else if (kind === "explanation") {
    showMessage("");
    explanation.textContent = value;
    queueCaption(value);
  } else if (kind === "notice") {
    showMessage(value.replaceAll("AI 代打", "AI 代理指挥").replaceAll("开启代打", "开启 AI 代理指挥"));
  } else if (kind === "result") {
    finished = true;
    if (confirmation.open) confirmation.close("cancel");
    updateGuide();
    const result = value === "victory" ? "本关战斗胜利。" : "战斗结束。可返回选关再次挑战。";
    showMessage(result);
    showCaption(result, 0);
  }
};

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    function finish(error) {
      clearTimeout(timeout);
      script.onload = script.onerror = null;
      if (error) {
        script.remove();
        reject(error);
      } else {
        resolve();
      }
    }
    script.src = src;
    script.onload = () => finish(window.createUnityInstance ? null : new Error("Unity loader did not initialize."));
    script.onerror = () => finish(new Error("Unity loader could not be downloaded."));
    const timeout = setTimeout(() => finish(new Error("Unity loader download timed out.")), 20000);
    document.head.append(script);
  });
}

async function readRuntimeConfiguration() {
  if (runtimeConfiguration) return JSON.parse(runtimeConfiguration.textContent);
  // Older copies of the page can pick up this script before they refresh their HTML.
  const response = await fetch("runtime.json", { signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error("Runtime configuration could not be downloaded.");
  return response.json();
}

async function startEngine() {
  const { loader, ...config } = await readRuntimeConfiguration();
  const embeddedLoader = document.querySelector("#unity-loader-source");
  if (!window.createUnityInstance && embeddedLoader) {
    const script = document.createElement("script");
    script.textContent = embeddedLoader.textContent;
    document.head.append(script);
    script.remove();
  }
  if (!window.createUnityInstance) {
    try {
      await loadScript(loader);
    } catch {
      if (desiredChapter) loadingText.textContent = "正在重新连接游戏";
      await loadScript(loader);
    }
  }
  startupPhase = "resources";
  if (desiredChapter && retry.hidden) {
    loadingText.textContent = "正在加载游戏资源";
    progress.removeAttribute("value");
  }
  const versionedAssets = new Set([config.dataUrl, config.frameworkUrl, config.codeUrl]);
  engine = await window.createUnityInstance(canvas, {
    ...config,
    cacheControl: url => versionedAssets.has(url) ? "immutable" : "no-store",
    devicePixelRatio: Math.min(window.devicePixelRatio || 1, 1.5),
    showBanner(value, type) {
      if (type === "error") {
        console.error(value);
        showLoadFailure();
      }
    },
  }, ratio => {
    if (!desiredChapter || sentChapter || !retry.hidden) return;
    watchStartup();
    const percent = Math.min(100, Math.floor(ratio * 100));
    progress.value = percent;
    loadingText.textContent = percent === 100 ? "正在启动战场" : "正在加载游戏资源 · " + percent + "%";
  });
  sendPendingChapter();
}

function startOrResume() {
  loading.hidden = false;
  progress.hidden = false;
  progress.removeAttribute("value");
  showLoadActions(false);
  watchStartup();
  if (!startup) {
    startupPhase = "loader";
    loadingText.textContent = "正在连接游戏";
    startup = startEngine().catch(error => {
      if (startupPhase === "loader") startup = undefined;
      engineReady = false;
      console.error(error);
      showLoadFailure();
    });
  } else {
    loadingText.textContent = "正在加载游戏资源";
    sendPendingChapter();
  }
}

function openChapter(chapter, button, assist = false) {
  if (desiredChapter || !chapters.has(chapter)) return;
  chapterButton = button;
  desiredChapter = chapter;
  startWithAssist = assist;
  title.textContent = chapters.get(chapter) + " · 一般";
  selection.hidden = true;
  player.hidden = false;
  fullscreen.disabled = true;
  explanation.textContent = openingHint;
  subtitleBar.hidden = true;
  showMessage("");
  updateGuide();
  title.focus();
  window.scrollTo(0, 0);

  startOrResume();
}

for (const button of document.querySelectorAll("[data-chapter]")) {
  button.addEventListener("click", () => {
    const chapter = Number(button.dataset.chapter);
    if (!guidedChapters.has(chapter)) {
      openChapter(chapter, button);
      return;
    }
    pendingChoice = { chapter, button };
    modeSelection.returnValue = "cancel";
    modeSelection.showModal();
  });
  button.disabled = false;
}
modeSelection.addEventListener("close", () => {
  const choice = pendingChoice;
  pendingChoice = undefined;
  const mode = modeSelection.returnValue;
  if (choice && (mode === "manual" || mode === "assist")) {
    openChapter(choice.chapter, choice.button, mode === "assist");
  }
});
choose.addEventListener("click", () => {
  if (!sentChapter) {
    showSelection();
    return;
  }
  returning = true;
  choose.disabled = true;
  fullscreen.disabled = true;
  if (confirmation.open) confirmation.close("cancel");
  setCanvasAccessible(false);
  subtitleBar.hidden = true;
  showCaption("", 0);
  updateGuide();
  clearTimeout(readyTimeout);
  loading.hidden = false;
  loadingText.textContent = "正在返回选关";
  progress.hidden = false;
  progress.removeAttribute("value");
  showLoadActions(false);
  readyTimeout = window.setTimeout(() => reloadPreview(0), 15000);
  try {
    send("ReturnToSelection");
  } catch {
    reloadPreview(0);
  }
});
retry.addEventListener("click", () => {
  if (startup) reloadPreview(desiredChapter);
  else startOrResume();
});
agent.addEventListener("click", () => {
  if (!aiOn) {
    confirmation.returnValue = "cancel";
    confirmation.showModal();
    return;
  }
  send("SetAgent", "off");
  canvas.focus({ preventScroll: true });
});
confirmation.addEventListener("close", () => {
  if (confirmation.returnValue !== "enable" || agent.disabled || aiOn) return;
  send("SetAgent", "on");
  canvas.focus({ preventScroll: true });
});
hint.addEventListener("click", () => {
  captionReadyAt = 0;
  send("RequestHint");
  canvas.focus({ preventScroll: true });
});
subtitleToggle.addEventListener("click", () => {
  subtitle.hidden = !subtitle.hidden;
  subtitleToggle.setAttribute("aria-pressed", String(!subtitle.hidden));
});
fullscreen.addEventListener("click", async () => {
  try {
    if (document.fullscreenElement === player) await document.exitFullscreen();
    else await player.requestFullscreen();
    canvas.focus({ preventScroll: true });
  } catch {
    showMessage("浏览器未能打开全屏。");
  }
});
document.addEventListener("fullscreenchange", () => {
  fullscreen.textContent = document.fullscreenElement === player ? "退出全屏" : "全屏";
});
const retryParams = new URLSearchParams(location.search);
const retryChapter = Number(retryParams.get("chapter"));
if (chapters.has(retryChapter)) {
  const button = document.querySelector(`.chapter[data-chapter="${retryChapter}"]`);
  openChapter(retryChapter, button, retryParams.get("mode") === "assist");
}
