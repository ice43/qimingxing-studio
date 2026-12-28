(() => {
  'use strict';
  const hero = document.getElementById('yuling');
  const video = hero.querySelector('video');
  const cover = hero.querySelector('.yu-cover');
  const back = hero.querySelector('.yu-back');
  const status = hero.querySelector('.yu-status');
  const marks = [...hero.querySelectorAll('[data-when]')];
  const control = marks[0];
  const clips = marks.slice(1);
  let buffering, request = 0;
  function clearStatus() {
    clearTimeout(buffering);
    status.replaceChildren();
  }
  function report(message) {
    clearStatus();
    const a = document.createElement('a');
    a.href = video.src;
    a.textContent = '单独打开实机录像';
    status.append(message + ' ', a);
  }
  function locate() {
    const current = clips.filter(link => Number(link.dataset.when) <= video.currentTime + .02).pop();
    clips.forEach(link => link === current && !video.hidden ? link.setAttribute('aria-current', 'true') : link.removeAttribute('aria-current'));
  }
  function showPoster() {
    ++request;
    video.pause();
    clearStatus();
    video.hidden = true;
    back.hidden = true;
    cover.hidden = false;
    locate();
    control.focus({preventScroll: true});
    if (hero.getBoundingClientRect().top < -5) hero.scrollIntoView({block:'start',behavior:'instant'});
  }
  const failed = () => {
    if (!video.hidden) report('暂时无法在此播放，你可以重试或');
  };
  video.addEventListener('error', failed);
  video.addEventListener('playing', clearStatus);
  video.addEventListener('pause', clearStatus);
  video.addEventListener('waiting', () => {
    clearStatus();
    buffering = setTimeout(() => {
      if (!video.hidden && !video.paused && video.readyState < 3) report('视频正在缓冲。也可以');
    }, 7200);
  });
  video.addEventListener('timeupdate',locate);
  video.addEventListener('seeking',locate);
  back.addEventListener('click',showPoster);
  hero.addEventListener('keydown', e => {
    if(e.key === 'Escape' && !video.hidden && !document.fullscreenElement) showPoster();
  });
  marks.forEach(link => link.addEventListener('click',async event => {
    if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey || event.button !== 0) return;
    event.preventDefault();
    const id = ++request;
    clearStatus();
    cover.hidden = true;
    back.hidden = false;
    video.hidden = false;
    try {
      if (video.error) video.load();
      video.currentTime = Number(link.dataset.when);
      video.focus({preventScroll:true});
      if (hero.getBoundingClientRect().top < 0) hero.scrollIntoView({block:'start',behavior:'instant'});
      await video.play();
    } catch (err) {
      if (id === request && err.name !== 'AbortError') failed();
    }
  }));
  const light = document.querySelector('.yu-light');
  if (!light) return;
  const image = light.querySelector('img'), counter = light.querySelector('span');
  const all = [...document.querySelectorAll('[data-frame]')];
  const choices = new Map();
  let at = 0;
  function enlarge(n) {
    at = (n + all.length) % all.length;
    const target = all[at];
    image.src = target.querySelector('a').href;
    image.alt = target.querySelector('img').alt;
    counter.textContent = (at + 1) + ' / ' + all.length + '　' + target.querySelector('strong').textContent;
    choices.get(target)();
  }
  for (const gallery of document.querySelectorAll('[data-gallery]')) {
    const picks = gallery.querySelector('.yu-picks');
    const slides = [...gallery.querySelectorAll('[data-frame]')];
    const buttons = [...picks.querySelectorAll('button')];
    if (buttons.length !== slides.length) continue;
    function select(n) {
      slides.forEach((slide,i) => {
        slide.hidden = i !== n;
        buttons[i].setAttribute('aria-pressed', String(i === n));
      });
    }
    buttons.forEach((button,i) => {
      const a = slides[i].querySelector('a');
      choices.set(slides[i], () => select(i));
      button.addEventListener('click',() => select(i));
      button.addEventListener('keydown',e => {
        if (!['ArrowLeft','ArrowRight','Home','End'].includes(e.key)) return;
        e.preventDefault();
        const n = e.key === 'Home' ? 0 : e.key === 'End' ? slides.length-1 : (i+(e.key === 'ArrowRight' ? 1 : -1)+slides.length)%slides.length;
        select(n);
        buttons[n].focus();
      });
      a.addEventListener('click',e => {
        if (!light.showModal || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        video.pause();
        enlarge(all.indexOf(slides[i]));
        light.showModal();
        light.querySelector('[data-close]').focus();
      });
    });
    select(0);
    picks.hidden=false;
  }
  light.querySelector('[data-close]').addEventListener('click',() => light.close());
  light.querySelector('[data-prev]').addEventListener('click',() => enlarge(at-1));
  light.querySelector('[data-next]').addEventListener('click',() => enlarge(at+1));
  light.addEventListener('keydown',e => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      enlarge(at+(e.key === 'ArrowLeft' ? -1 : 1));
    }
  });
  light.addEventListener('click', e => {
    if (e.target === light || e.target === image.parentElement) light.close();
  });
  light.addEventListener('close',() => {
    const a=all[at].querySelector('a');
    if (a.getBoundingClientRect().top < 50 || a.getBoundingClientRect().top > innerHeight - 40) a.scrollIntoView({block:'center',behavior:'instant'});
    a.focus({preventScroll:true});
  });
  let startX, startY;
  image.addEventListener('touchstart',e => {
    startX=e.touches.length===1 ? e.touches[0].clientX : null;
    startY=e.touches[0].clientY;
  },{passive:true});
  image.addEventListener('touchend',e => {
    if (startX == null || e.touches.length) return;
    const dx=e.changedTouches[0].clientX-startX, dy=e.changedTouches[0].clientY-startY;
    if (Math.abs(dx)>55 && Math.abs(dx)>Math.abs(dy)*2) enlarge(at+(dx<0?1:-1));
    startX=null;
  },{passive:true});
})();
