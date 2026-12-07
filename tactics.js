(() => {
  const section = document.querySelector("[data-tactics]");
  if (!section) return;

  const before = document.getElementById("tactics-before");
  const after = document.getElementById("tactics-after");
  const video = document.getElementById("tactics-video");
  const markers = document.getElementById("tactics-markers");
  const legend = document.getElementById("tactics-legend");
  const inspect = document.getElementById("tactics-inspect");
  const ignite = document.getElementById("tactics-ignite");
  const reset = document.getElementById("tactics-reset");
  const download = document.getElementById("tactics-download");
  const status = document.getElementById("tactics-status");
  const lesson = "草火会沿相连的草地蔓延，需要控火时，可以用水扑灭草火。";
  let state = "ready";
  let playback = 0;
  let bufferingTimer;

  function clearBufferingTimer() {
    window.clearTimeout(bufferingTimer);
  }

  function showResult(fallback = false) {
    if (state !== "loading" && state !== "playing") return;
    const returnFocus = document.activeElement === video || document.activeElement === document.body;
    state = "result";
    clearBufferingTimer();
    video.pause();
    video.hidden = true;
    if (!after.hasAttribute("src")) after.src = after.dataset.src;
    after.hidden = false;
    before.hidden = true;
    reset.hidden = false;
    download.hidden = false;
    status.textContent = fallback ? "短片暂未加载，画面显示同一战斗稍后的草火。" + lesson : lesson;
    if (returnFocus) reset.focus({ preventScroll: true });
  }

  function startBufferingTimer() {
    if (state !== "loading" && state !== "playing") return;
    clearBufferingTimer();
    bufferingTimer = window.setTimeout(() => showResult(true), 6500);
  }

  document.getElementById("tactics-direct").hidden = true;
  inspect.hidden = false;
  inspect.addEventListener("click", () => {
    state = "inspect";
    markers.hidden = false;
    legend.hidden = false;
    inspect.hidden = true;
    ignite.hidden = false;
    status.textContent = "右侧是货车。看看待点燃的草格与友军的位置，留意相连的草地。";
    ignite.focus({ preventScroll: true });
  });

  ignite.addEventListener("click", () => {
    if (state !== "inspect") return;
    state = "loading";
    const request = ++playback;
    markers.hidden = true;
    legend.hidden = true;
    ignite.hidden = true;
    reset.hidden = false;
    video.hidden = false;
    status.textContent = "正在加载点火实机片段。";
    if (!video.hasAttribute("src")) video.src = video.dataset.src;
    startBufferingTimer();
    video.focus({ preventScroll: true });
    video.play().catch(() => {
      if (request === playback) showResult(true);
    });
  });

  video.addEventListener("playing", () => {
    if (state !== "loading" && state !== "playing") return;
    clearBufferingTimer();
    before.hidden = true;
    if (state === "loading") status.textContent = "短片先展示点火，再切到同一战斗稍后的火势。";
    state = "playing";
  });
  video.addEventListener("waiting", startBufferingTimer);
  video.addEventListener("error", () => showResult(true));
  video.addEventListener("ended", () => showResult());

  reset.addEventListener("click", () => {
    state = "ready";
    playback++;
    clearBufferingTimer();
    video.pause();
    if (video.hasAttribute("src")) {
      video.removeAttribute("src");
      video.load();
    }
    video.hidden = true;
    after.hidden = true;
    before.hidden = false;
    markers.hidden = true;
    legend.hidden = true;
    ignite.hidden = true;
    reset.hidden = true;
    download.hidden = true;
    inspect.hidden = false;
    status.textContent = "";
    inspect.focus({ preventScroll: true });
  });
})();
