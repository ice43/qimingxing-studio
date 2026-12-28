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
  const artLink = hero.querySelector('.yu-open-art');
  const poster = document.querySelector('#yu-artwork');
  if (artLink && poster && poster.showModal) {
    const picture = poster.querySelector('img');
    const save = poster.querySelector('[download]');
    const variants = [...poster.querySelectorAll('[data-art]')];
    const close = poster.querySelector('[data-dismiss]');
    const artStatus = poster.querySelector('[role="status"]');
    let chosen;
    function showArt(btn) {
      chosen = btn;
      for (const other of variants) other.setAttribute('aria-pressed',String(btn === other));
      save.href = btn.dataset.art;
      save.download = '玉玲镇·檐上逐枭-' + btn.textContent.trim() + '.jpg';
      artStatus.textContent = '正在载入…';
      picture.alt = '《玉玲镇》檐上逐枭 · ' + btn.textContent.trim();
      picture.src = btn.dataset.art;
    }
    picture.addEventListener('load', () => {
      artStatus.textContent = picture.naturalWidth + ' × ' + picture.naturalHeight;
    });
    picture.addEventListener('error', () => { artStatus.textContent='图像未载入，试试直接保存'; });
    for (const b of variants) b.addEventListener('click', () => showArt(b));
    close.addEventListener('click', () => poster.close());
    poster.addEventListener('click',e => { if (e.target.classList.contains('yu-sheet-view') || e.target === poster) poster.close(); });
    poster.addEventListener('keydown',e => {
      if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
        e.preventDefault();
        showArt(variants[chosen === variants[0] ? 1 : 0]);
        chosen.focus();
      }
    });
    poster.addEventListener('close',()=>artLink.focus({preventScroll:true}));
    artLink.addEventListener('click',e => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || e.button !== 0) return;
      e.preventDefault();
      video.pause();
      poster.showModal();
      showArt(chosen || variants[matchMedia('(orientation: portrait)').matches ? 1 : 0]);
      close.focus({preventScroll:true});
    });
  }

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
    let active = 0;
    const range = gallery.querySelector('.yu-slides');
    const bar = document.createElement('div');
    bar.className = 'yu-browse';
    const makeButton = (label, text, fn) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = text;
      b.setAttribute('aria-label',label);
      b.addEventListener('click', fn);
      bar.append(b);
      return b;
    };
    const step = dir => select((active + dir + slides.length) % slides.length);
    makeButton('上一张实机截图', '←', () => step(-1));
    makeButton('下一张实机截图', '→', () => step(1));
    let reset;
    const share = makeButton('复制这张实机截图的页面链接','复制此页链接',async () => {
      const u = new URL(location.href);
      u.hash = 'shot-' + slides[active].dataset.frame;
      u.search = '';
      try {
        await navigator.clipboard.writeText(u.href);
        share.textContent = '链接已复制';
        clearTimeout(reset);
        reset = setTimeout(()=>{share.textContent='复制此页链接';},2300);
      } catch {
        const field = document.createElement('input');
        field.readOnly = true;
        field.className = 'yu-copyfield';
        field.value = u.href;
        field.setAttribute('aria-label','选中后复制画面链接');
        field.addEventListener('blur', () => field.remove(), {once:true});
        gallery.append(field);
        field.select();
        field.focus();
      }
    });
    share.setAttribute('aria-live','polite');
    picks.after(bar);
    let touch = null;
    range.addEventListener('touchstart', e => {
      touch = e.touches.length === 1 ? [e.touches[0].clientX,e.touches[0].clientY] : null;
    }, {passive:true});
    range.addEventListener('touchcancel', () => { touch=null; }, {passive:true});
    range.addEventListener('touchend', e => {
      if (!touch || e.touches.length || !e.changedTouches.length) return;
      const dx=e.changedTouches[0].clientX-touch[0],dy=e.changedTouches[0].clientY-touch[1];
      touch=null;
      if (Math.abs(dx)>48 && Math.abs(dx)>2*Math.abs(dy)) step(dx<0?1:-1);
    },{passive:true});
    function select(n) {
      active = n;
      share.textContent = '复制此页链接';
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
  function followScreenshot() {
    const id=location.hash.slice(1);
    if (!id.startsWith('shot-')) return;
    const target = all.find(item => 'shot-' + item.dataset.frame === id);
    if (!target || !choices.has(target)) return;
    choices.get(target)();
    requestAnimationFrame(()=>target.closest('[data-gallery]').scrollIntoView({block:'start',behavior:'instant'}));
  }
  addEventListener('hashchange',followScreenshot);
  followScreenshot();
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
