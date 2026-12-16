(() => {
'use strict';
document.body.classList.add('is-loading');
const S = window.SITE;
const HOME = (document.body.dataset.page || 'home') === 'home';
const P = window.PHOTOS || {};
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const pad = (n, l = 2) => String(n).padStart(l, '0');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = {
  get(k, d) { try { const v = localStorage.getItem('yl:' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('yl:' + k, JSON.stringify(v)); } catch (e) {} }
};

/* ================= DONNÉES ================= */
const galleries = S.galleries
  .map(g => ({ ...g, photos: (P[g.id] || []).filter(p => p && p.src) }))
  .filter(g => g.photos.length);
const allPhotos = galleries.flatMap(g => g.photos);
const heroPics = (() => {
  const pick = (S.hero || []).map(src => allPhotos.find(p => p.src === src)).filter(Boolean);
  return (pick.length ? pick : allPhotos).slice(0, 8);
})();
let startHero = () => {};

/* ================= SONS D'INTERFACE =================
   Courts et discrets : tap, survol, ouverture / fermeture, glissement, crans de défilement. */
let actx = null, sfxOut = null, sfxNoise = null;
const sound = {
  on: true,
  ctx() {
    if (!actx) {
      try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; }
      const lp = actx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 9000;
      sfxOut = actx.createGain(); sfxOut.gain.value = 0.9;
      const verb = actx.createConvolver(), len = Math.floor(actx.sampleRate * 0.9), ir = actx.createBuffer(2, len, actx.sampleRate);
      for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 4); }
      verb.buffer = ir; const wet = actx.createGain(); wet.gain.value = 0.18;
      sfxOut.connect(lp).connect(actx.destination); sfxOut.connect(verb).connect(wet).connect(actx.destination);
      sfxNoise = actx.createBuffer(1, actx.sampleRate, actx.sampleRate);
      const w = sfxNoise.getChannelData(0); for (let i = 0; i < w.length; i++) w[i] = Math.random() * 2 - 1;
    }
    if (actx.state !== 'running') actx.resume().catch(() => {});
    return actx;
  },
  unlock() { // pendant un vrai geste (clic, toucher relâché, touche)
    if (!this.on || !this.ctx() || (this.unlocked && actx.state === 'running')) return;
    this.unlocked = true;
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {} // iPhone : ignore le bouton silencieux
    const b = actx.createBuffer(1, 1, 22050), s = actx.createBufferSource(); s.buffer = b; s.connect(actx.destination); s.start(0);
  },
  ready() { return this.on && !!this.ctx(); },
  run(fn) {
    if (!this.ready()) return;
    if (actx.state === 'running') fn.call(this, actx.currentTime);
    else actx.resume().then(() => fn.call(this, actx.currentTime)).catch(() => {});
  },
  tone(f, t, peak, dur, { type = 'sine', to = 0, attack = 0.004, pan = 0 } = {}) {
    const o = actx.createOscillator(), g = actx.createGain(); o.type = type;
    o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let node = o.connect(g);
    if (pan && actx.createStereoPanner) { const p = actx.createStereoPanner(); p.pan.value = pan; node = node.connect(p); }
    node.connect(sfxOut); o.start(t); o.stop(t + dur + 0.02);
  },
  air(t, f0, f1, peak, dur, pan = 0) {
    const s = actx.createBufferSource(), bp = actx.createBiquadFilter(), g = actx.createGain();
    s.buffer = sfxNoise; bp.type = 'bandpass'; bp.Q.value = 1.1;
    bp.frequency.setValueAtTime(f0, t); bp.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + dur * 0.45); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let node = s.connect(bp).connect(g);
    if (pan && actx.createStereoPanner) { const p = actx.createStereoPanner(); p.pan.value = pan; node = node.connect(p); }
    node.connect(sfxOut); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
  },
  tap() { this.run(t => { this.tone(1750, t, 0.05, 0.035, { to: 1150 }); this.air(t, 5000, 3000, 0.015, 0.02); }); },
  hover() { if (this.ready() && actx.state === 'running') this.tone(2600, actx.currentTime, 0.012, 0.025); },
  tick() { if (this.ready() && actx.state === 'running') this.tone(3200, actx.currentTime, 0.018, 0.018, { type: 'triangle' }); },
  tock() { if (this.ready() && actx.state === 'running') this.tone(520, actx.currentTime, 0.03, 0.12, { to: 440, attack: 0.006 }); },
  open() { this.run(t => { this.air(t, 500, 2600, 0.05, 0.28); this.tone(587, t + 0.02, 0.028, 0.3, { to: 880, attack: 0.03 }); }); },
  close() { this.run(t => { this.air(t, 2400, 500, 0.04, 0.22); this.tone(784, t, 0.022, 0.22, { to: 523, attack: 0.02 }); }); },
  swipe(dir = 1) { this.run(t => this.air(t, dir > 0 ? 900 : 2200, dir > 0 ? 2200 : 900, 0.04, 0.18, dir * 0.4)); },
  toggle(on) { this.run(t => { this.tone(on ? 880 : 1175, t, 0.04, 0.08); this.tone(on ? 1175 : 880, t + 0.07, 0.04, 0.12); }); }
};
// Safari n'accepte que click / touchend / keydown comme geste valable
['click', 'touchend', 'keydown'].forEach(ev => addEventListener(ev, () => sound.unlock(), { capture: true, passive: true }));
document.addEventListener('click', e => {
  const el = e.target.closest('a, button, [role="button"], input[type="range"]');
  if (el) sound.tap();
}, true);
if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
  let lastHover = null, lastT = 0;
  document.addEventListener('pointerover', e => {
    const el = e.target.closest('a, button, .shot, .serie');
    if (!el || el === lastHover) return;
    lastHover = el;
    const t = performance.now(); if (t - lastT < 70) return; lastT = t;
    sound.hover();
  });
}

/* ================= SCROLL ================= */
const scrollFx = [];
let scrollQueued = false;
const runScroll = () => {
  scrollQueued = false;
  const bar = $('#scroll-prog'), max = document.documentElement.scrollHeight - innerHeight;
  if (bar) bar.style.transform = `scaleX(${max > 0 ? scrollY / max : 0})`;
  scrollFx.forEach(f => { try { f(); } catch (e) { console.error(e); } });
};
const queueScroll = () => { if (!scrollQueued) { scrollQueued = true; requestAnimationFrame(runScroll); } };
addEventListener('scroll', queueScroll, { passive: true });
addEventListener('resize', queueScroll);
addEventListener('scroll', () => $('.nav').classList.toggle('scrolled', scrollY > 40), { passive: true });

/* ================= DÉFILEMENT DOUX =================
   Souris et trackpad : chaque cran avance moins loin, puis la page glisse avec de l'inertie.
   Le tactile garde le défilement natif du téléphone. Désactivé si les animations sont réduites. */
(() => {
  if (reduce || !matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  const SPEED = .5;   // part du cran de molette réellement parcourue
  const EASE = .075;  // inertie : plus petit = plus lent et plus fluide
  let target = scrollY, cur = scrollY, raf = 0, ours = false;
  const maxY = () => document.documentElement.scrollHeight - innerHeight;
  const blocked = e => e.ctrlKey || $('.lb.open') || (e.target.closest && e.target.closest('.mp'));
  const loop = () => {
    cur += (target - cur) * EASE;
    if (Math.abs(target - cur) < .4) cur = target;
    ours = true; window.scrollTo({ top: cur, behavior: 'instant' });
    raf = cur !== target ? requestAnimationFrame(loop) : 0;
  };
  addEventListener('wheel', e => {
    if (blocked(e) || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    e.preventDefault();
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1;
    if (!raf) target = cur = scrollY;
    target = Math.min(maxY(), Math.max(0, target + e.deltaY * unit * SPEED));
    if (!raf) raf = requestAnimationFrame(loop);
  }, { passive: false });
  // clavier, barre de défilement, liens d'ancre : on se recale sur la vraie position
  addEventListener('scroll', () => { if (ours) { ours = false; return; } if (!raf) target = cur = scrollY; }, { passive: true });
  addEventListener('keydown', () => { if (raf) { cancelAnimationFrame(raf); raf = 0; } target = cur = scrollY; });
})();


/* ================= ÉCRAN DE CHARGEMENT ================= */
function runLoader() {
  const loader = $('#loader');
  const ready = () => {
    document.body.classList.remove('is-loading');
    requestAnimationFrame(() => document.body.classList.add('ready'));
    startHero();
  };
  if (loader && document.documentElement.classList.contains('pt-enter')) { clearTimeout(window.__ylFailsafe); loader.remove(); ready(); return; }
  if (!loader) { ready(); return; }
  let again = false;
  try { again = sessionStorage.getItem('yl:loaded') === '1'; sessionStorage.setItem('yl:loaded', '1'); } catch (e) {}
  const srcs = heroPics.map(p => p.src);
  let done = 0; const total = srcs.length + 1;
  srcs.forEach(src => { const im = new Image(); im.onload = im.onerror = () => done++; im.src = src; });
  (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(() => done++, () => done++);
  const minT = reduce ? 0 : again ? 450 : 1800, maxT = 4500, t0 = performance.now();
  const countEl = $('#ld-count'), barEl = $('#ld-bar'), fillEl = $('#ld-fill');
  let shown = 0, finished = false;
  const finish = () => {
    if (finished) return; finished = true;
    clearTimeout(window.__ylFailsafe);
    loader.classList.add('open');
    ready();
    setTimeout(() => loader.remove(), 1400);
  };
  const tick = now => {
    const el = now - t0;
    const real = el > maxT ? 1 : done / total;
    const target = Math.min(real, minT ? el / minT : 1);
    shown += (target - shown) * (reduce ? 1 : .14);
    if (target >= 1 && shown > .995) shown = 1;
    const pct = Math.round(shown * 100);
    countEl.textContent = pct;
    barEl.style.transform = `scaleX(${shown})`;
    fillEl.style.clipPath = `inset(${100 - pct}% 0 0 0)`;
    if (shown >= 1) setTimeout(finish, reduce ? 0 : 250); else requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

/* ================= LIGHTBOX ================= */
const lb = $('#lb'), stage = $('#lb-stage');
let cur$ = null; // {g, i}
function fitBox(ratio) {
  const mw = innerWidth * (innerWidth < 640 ? .94 : .82), mh = innerHeight * .76;
  let w = mw, h = w / ratio; if (h > mh) { h = mh; w = h * ratio; }
  return { w, h, x: (innerWidth - w) / 2, y: (innerHeight - h) / 2 };
}
const thumbOf = (gid, i) => $(`.shot[data-g="${gid}"][data-i="${i}"] .frame`);
const ratioOf = (it, thumb) => {
  if (thumb) { const r = thumb.getBoundingClientRect(); if (r.width && r.height) return r.width / r.height; }
  return +it.ratio || 2 / 3;
};
function fillStage(g, it, i) {
  stage.innerHTML = `<img src="${esc(it.src)}" alt="${esc(it.alt || it.caption || g.title)}">`;
  $('#lb-count').textContent = `${g.title} — ${pad(i + 1)} / ${pad(g.photos.length)}`;
  $('#lb-caption').textContent = it.caption || '';
}
function place(box) { Object.assign(stage.style, { left: box.x + 'px', top: box.y + 'px', width: box.w + 'px', height: box.h + 'px' }); }
function openLB(gid, i) {
  const g = galleries.find(x => x.id === gid), it = g.photos[i];
  cur$ = { g, i };
  const thumb = thumbOf(gid, i), box = fitBox(+it.ratio || ratioOf(it, thumb));
  fillStage(g, it, i); place(box);
  lb.classList.add('open'); lb.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';
  sound.open();
  if (thumb && !reduce) {
    const r = thumb.getBoundingClientRect();
    stage.animate([
      { transform: `translate(${r.left - box.x}px, ${r.top - box.y}px) scale(${r.width / box.w}, ${r.height / box.h})` },
      { transform: 'none' }
    ], { duration: 600, easing: 'cubic-bezier(.16,1,.3,1)' });
  }
  $('#lb-close').focus({ preventScroll: true });
}
function navLB(d) {
  if (!cur$) return;
  const { g } = cur$, n = g.photos.length, i = (cur$.i + d + n) % n, it = g.photos[i];
  cur$.i = i;
  const box = fitBox(+it.ratio || ratioOf(it, thumbOf(g.id, i)));
  const go = () => {
    fillStage(g, it, i); place(box);
    if (!reduce) stage.animate([{ opacity: 0, transform: `translateX(${d * 40}px)` }, { opacity: 1, transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.16,1,.3,1)' });
  };
  if (reduce) go(); else stage.animate([{ opacity: 1 }, { opacity: 0, transform: `translateX(${-d * 40}px)` }], { duration: 160 }).onfinish = go;
  sound.swipe(d);
}
function closeLB() {
  if (!cur$) return;
  sound.close();
  const thumb = thumbOf(cur$.g.id, cur$.i);
  const done = () => { lb.classList.remove('open'); lb.setAttribute('aria-hidden', 'true'); document.body.style.overflow = ''; stage.innerHTML = ''; };
  if (thumb && !reduce) {
    const r = thumb.getBoundingClientRect(), s = stage.getBoundingClientRect();
    $('.lb-bg', lb).style.opacity = 0;
    stage.animate([{ transform: 'none' }, { transform: `translate(${r.left - s.left}px, ${r.top - s.top}px) scale(${r.width / s.width}, ${r.height / s.height})` }],
      { duration: 460, easing: 'cubic-bezier(.16,1,.3,1)' }).onfinish = () => { $('.lb-bg', lb).style.opacity = ''; done(); };
  } else done();
  const f = $(`.shot[data-g="${cur$.g.id}"][data-i="${cur$.i}"]`); cur$ = null;
  if (f) f.focus({ preventScroll: true });
}
$('#lb-close').addEventListener('click', closeLB);
$('.lb-bg', lb).addEventListener('click', closeLB);
$('#lb-prev').addEventListener('click', () => navLB(-1));
$('#lb-next').addEventListener('click', () => navLB(1));
(() => { let sx = null;
  stage.addEventListener('pointerdown', e => { sx = e.clientX; });
  stage.addEventListener('pointerup', e => { if (sx == null) return; const dx = e.clientX - sx; sx = null; if (Math.abs(dx) > 50) navLB(dx < 0 ? 1 : -1); });
})();
addEventListener('resize', () => { if (cur$) { const it = cur$.g.photos[cur$.i]; place(fitBox(+it.ratio || 2 / 3)); } });
addEventListener('keydown', e => {
  if (!cur$) return;
  if (e.key === 'Escape') closeLB();
  if (e.key === 'ArrowRight') navLB(1);
  if (e.key === 'ArrowLeft') navLB(-1);
});
const bindShots = root => $$('.shot', root).forEach(el => {
  el.addEventListener('click', () => openLB(el.dataset.g, +el.dataset.i));
  el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openLB(el.dataset.g, +el.dataset.i); } });
});

/* ================= SÉRIES (cartes) ================= */
function currentId() {
  const h = decodeURIComponent(location.hash.slice(1));
  const g = galleries.find(x => x.id === h) || galleries[0];
  return g && g.id;
}
function renderSeries() {
  const box = $('#series-list'); if (!box) return;
  const list = HOME ? galleries : galleries.filter(g => g.id !== currentId());
  box.innerHTML = list.map(g => {
    const cover = g.photos.find(p => (+p.ratio || 0) < 1) || g.photos[0];
    const k = galleries.indexOf(g) + 1;
    return `<a class="serie reveal" href="galerie.html#${g.id}">
      <div class="serie-media"><img src="${esc(cover.src)}" alt="" loading="lazy" decoding="async" style="object-position:${esc(cover.focus || '50% 40%')}"></div>
      <div class="serie-meta"><span class="serie-n">${pad(k)}</span><h3 class="serie-title">${esc(g.title)}</h3><span class="serie-count">${g.photos.length} photos</span></div>
    </a>`;
  }).join('');
}

/* ================= PAGE GALERIE ================= */
function bestCols(items) {
  const units = items.reduce((a, it) => a + ((+it.ratio || 0) > 1.1 ? 2 : 1), 0);
  return [5, 4, 3].reduce((best, c) => ((c - units % c) % c) < ((best - units % best) % best) ? c : best, 5);
}
function renderGallery() {
  const box = $('#gallery-sections'); if (!box) return;
  const g = galleries.find(x => x.id === currentId()); if (!g) return;
  document.title = `${g.title} — ${S.name}`;
  box.innerHTML = `<section class="gal-page">
    <a class="back" href="index.html#series">← Toutes les séries</a>
    <header class="gal-head reveal">
      <div><p class="eyebrow">${esc(g.kicker || '')}</p><h1 class="gal-title">${esc(g.title)}</h1><p class="gal-intro">${esc(g.intro || '')}</p></div>
      <p class="gal-count">${g.photos.length} photos</p>
    </header>
    <div class="grid" style="--cols:${bestCols(g.photos)}">
      ${g.photos.map((p, i) => `
        <figure class="shot${(+p.ratio || 0) > 1.1 ? ' wide' : ''}" data-g="${g.id}" data-i="${i}" style="--d:${(i % 3) * .1}s" tabindex="0" role="button" aria-label="Ouvrir la photo ${i + 1}">
          <div class="frame"><img src="${esc(p.src)}" alt="${esc(p.alt || p.caption || g.title + ' ' + (i + 1))}" loading="lazy" decoding="async"></div>
          ${p.caption ? `<figcaption>${esc(p.caption)}</figcaption>` : ''}
        </figure>`).join('')}
    </div>
  </section>`;
  bindShots(box);
}

if (HOME) {
  /* ---------- accueil : nom lettre par lettre ---------- */
  $$('[data-split]').forEach((el, li) => {
    el.innerHTML = [...el.textContent].map((c, i) => `<span class="ch${c === 'ı' ? ' wm-i' : ''}" style="--i:${i + li * 5}">${esc(c)}</span>`).join('');
  });

  /* ---------- diaporama plein écran ---------- */
  (() => {
    const box = $('#hero-slides'), bars = $('#hero-bars');
    if (!box || !heroPics.length) return;
    box.innerHTML = heroPics.map(p => `<div class="hslide" style="background-image:url('${encodeURI(p.src)}');background-position:${esc(p.focus || '50% 40%')}"></div>`).join('');
    bars.innerHTML = heroPics.map((_, i) => `<button class="hb" data-i="${i}" aria-label="Photo ${i + 1}"><i></i></button>`).join('');
    $('#hero-total').textContent = pad(heroPics.length);
    const DUR = 5500;
    let cur = -1, timer = 0;
    const show = i => {
      const sl = $$('.hslide', box), prev = cur;
      cur = (i + sl.length) % sl.length;
      sl.forEach((s, k) => { s.classList.toggle('on', k === cur); s.classList.toggle('prev', k === prev && prev !== cur); });
      $$('.hb', bars).forEach((b, k) => { b.classList.toggle('done', k < cur); b.classList.remove('run'); if (k === cur) { void b.offsetWidth; b.classList.add('run'); } });
      $('#hero-idx').textContent = pad(cur + 1);
      clearTimeout(timer);
      if (!reduce && sl.length > 1) timer = setTimeout(() => show(cur + 1), DUR);
    };
    bars.addEventListener('click', e => { const b = e.target.closest('.hb'); if (b) { e.stopPropagation(); sound.swipe(+b.dataset.i > cur ? 1 : -1); show(+b.dataset.i); } });
    document.addEventListener('visibilitychange', () => { if (!document.hidden && cur >= 0) show(cur); });
    startHero = () => { if (cur < 0) show(0); };
  })();

  /* ---------- parallaxe de l'accueil ---------- */
  (() => {
    const slides = $('#hero-slides'), inner = $('#hero-inner'), side = $('.hero-side'), dim = $('#hero-dim');
    if (!slides || reduce) return;
    scrollFx.push(() => {
      const vh = innerHeight, p = Math.min(scrollY / vh, 1.2);
      if (p > 1.15) return;
      slides.style.transform = `translate3d(0,${p * vh * .3}px,0) scale(${1 + p * .1})`;
      dim.style.opacity = Math.min(.6, p * .55);
      inner.style.transform = `translate3d(0,${-p * vh * .18}px,0)`;
      inner.style.opacity = Math.max(0, 1 - p * 1.4);
      side.style.opacity = Math.max(0, 1 - p * 2);
    });
  })();

  /* ---------- sélection : défilement horizontal ---------- */
  (() => {
    const sec = $('#selection'), track = $('#hs-track');
    const find = src => { for (const g of galleries) { const i = g.photos.findIndex(p => p.src === src); if (i >= 0) return { g, p: g.photos[i], i }; } return null; };
    let items = (S.selection || []).map(find).filter(Boolean);
    if (!items.length) items = galleries.flatMap(g => g.photos.map((p, i) => ({ g, p, i })));
    if (!items.length) { sec.remove(); return; }
    track.innerHTML = items.map(({ g, p, i }, k) => `
      <figure class="hs-item shot" style="--r:${+p.ratio || 2 / 3}" data-g="${g.id}" data-i="${i}" tabindex="0" role="button" aria-label="Ouvrir la photo ${k + 1}">
        <div class="frame"><img src="${esc(p.src)}" alt="${esc(p.alt || g.title + ' ' + (k + 1))}" loading="lazy" decoding="async"></div>
        <figcaption>${esc(g.title)}</figcaption>
      </figure>`).join('');
    $('#hs-total').textContent = pad(items.length);
    bindShots(track);
    const imgs = $$('img', track), figs = $$('.hs-item', track);
    let span = 0, lastHs = 0;
    const size = () => { span = Math.max(0, track.scrollWidth - innerWidth); sec.style.height = (span * 1.6 + innerHeight) + 'px'; };
    size(); addEventListener('resize', size);
    imgs.forEach(im => im.addEventListener('load', size, { once: true }));
    scrollFx.push(() => {
      const r = sec.getBoundingClientRect(), total = sec.offsetHeight - innerHeight;
      if (r.bottom < 0 || r.top > innerHeight) return;
      const p = total > 0 ? Math.min(1, Math.max(0, -r.top / total)) : 0;
      track.style.transform = `translate3d(${-p * span}px,0,0)`;
      $('#hs-bar').style.transform = `scaleX(${p})`;
      const hsI = Math.min(items.length, Math.round(p * (items.length - 1)) + 1);
      if (hsI !== lastHs) { if (lastHs) sound.tick(); lastHs = hsI; }
      $('#hs-idx').textContent = pad(hsI);
      if (!reduce) figs.forEach((f, k) => {
        const b = f.getBoundingClientRect(), off = ((b.left + b.width / 2) - innerWidth / 2) / innerWidth;
        imgs[k].style.transform = `translate3d(${-off * 8}%,0,0) scale(1.14)`;
      });
    });
  })();

  /* ---------- à propos ---------- */
  $('#about-text').innerHTML = (S.about || []).map(p => `<p>${esc(p).split(/(\s+)/).map(w => /^\s+$/.test(w) || !w ? w : `<span class="aw">${w}</span>`).join('')}</p>`).join('');
  const aboutImg = $('#about-img');
  if (S.aboutPhoto) aboutImg.src = S.aboutPhoto; else aboutImg.closest('figure').remove();

  /* ---------- contact ---------- */
  (() => {
    const fig = $('#contact-photo'), img = $('#contact-img');
    if (!S.contactPhoto) { fig.remove(); $('.contact-wrap').classList.add('no-photo'); }
    else {
      if (img.getAttribute('src') !== S.contactPhoto) img.src = S.contactPhoto;
      if (!reduce) scrollFx.push(() => {
        const r = fig.getBoundingClientRect();
        if (r.bottom < 0 || r.top > innerHeight) return;
        img.style.transform = `translate3d(0,${(r.top + r.height / 2 - innerHeight / 2) / innerHeight * -6}%,0) scale(1.1)`;
      });
    }
    const btns = [];
    if (S.email) btns.push(`<a class="btn" href="mailto:${esc(S.email)}">${esc(S.email)}</a>`);
    if (S.instagram) btns.push(`<a class="btn ghost" href="https://instagram.com/${encodeURIComponent(S.instagram)}" target="_blank" rel="noopener">Instagram @${esc(S.instagram)}</a>`);
    $('#contact-actions').innerHTML = btns.join('');
  })();
}

/* ---------- pied de page ---------- */
$('#year').textContent = new Date().getFullYear();
$('#foot-links').innerHTML = [
  S.instagram ? `<a href="https://instagram.com/${encodeURIComponent(S.instagram)}" target="_blank" rel="noopener">Instagram</a>` : '',
  S.email ? `<a href="mailto:${esc(S.email)}">${esc(S.email)}</a>` : ''
].filter(Boolean).join('<span aria-hidden="true"> · </span>');

/* ---------- titres mot par mot ---------- */
$$('[data-split-words]').forEach(el => {
  let i = 0;
  const walk = node => [...node.childNodes].forEach(n => {
    if (n.nodeType === 3) {
      const frag = document.createDocumentFragment();
      n.textContent.split(/(\s+)/).forEach(w => {
        if (!w) return;
        if (/^\s+$/.test(w)) { frag.append(w); return; }
        const s = document.createElement('span'); s.className = 'w'; s.style.setProperty('--i', i++); s.textContent = w; frag.append(s);
      });
      n.replaceWith(frag);
    } else walk(n);
  });
  walk(el);
});

/* ================= APPARITIONS AU SCROLL ================= */
const counted = new WeakSet();
function countUp(el) {
  if (counted.has(el)) return; counted.add(el);
  const to = +el.dataset.count || 0, t0 = performance.now(), d = 1200;
  const step = now => { const t = Math.min((now - t0) / d, 1); el.textContent = Math.round(to * (1 - Math.pow(1 - t, 3))); if (t < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
const io = new IntersectionObserver(entries => entries.forEach(en => {
  if (!en.isIntersecting) return;
  en.target.classList.add('in');
  if (en.target.dataset.count != null) countUp(en.target);
  io.unobserve(en.target);
}), { threshold: .12, rootMargin: '0px 0px -5% 0px' });
const observe = () => $$('.reveal:not(.in), .shot:not(.in), [data-count], .contact-title:not(.in)').forEach(el => io.observe(el));
$$('.sec-head, .about-grid, .contact-sub, .contact-actions').forEach(el => el.classList.add('reveal'));
setTimeout(() => $$('.reveal:not(.in), .shot:not(.in), .contact-title:not(.in)').forEach(el => {
  const r = el.getBoundingClientRect(); if (r.top < innerHeight && r.bottom > 0) el.classList.add('in');
}), 2500);
(() => { // cran doux quand une section arrive au centre de l'écran
  let lastT = 0;
  const secIO = new IntersectionObserver(es => es.forEach(en => {
    if (!en.isIntersecting || scrollY < 40) return;
    const t = performance.now(); if (t - lastT < 600) return; lastT = t;
    sound.tock();
  }), { rootMargin: '-48% 0px -48% 0px' });
  $$('main > section, .gal-page').forEach(el => secIO.observe(el));
})();

/* ================= 5 ANIMATIONS ================= */
let scrWatch = () => {};
const fineP = matchMedia('(hover: hover) and (pointer: fine)').matches;

/* 1. projecteur : la grille de points s'illumine autour du curseur (ou du doigt) */
(() => {
  if (reduce) return;
  const root = document.documentElement;
  let x = -999, y = -999, tx = -999, ty = -999, raf = 0, idle = 0;
  const loop = () => {
    x += (tx - x) * .18; y += (ty - y) * .18;
    root.style.setProperty('--mx', x.toFixed(1) + 'px'); root.style.setProperty('--my', y.toFixed(1) + 'px');
    raf = Math.abs(tx - x) + Math.abs(ty - y) > .5 ? requestAnimationFrame(loop) : 0;
  };
  const move = (cx, cy) => {
    if (x < -900) { x = cx; y = cy; }
    tx = cx; ty = cy; document.body.classList.add('glow-on');
    clearTimeout(idle); if (!fineP) idle = setTimeout(() => document.body.classList.remove('glow-on'), 1200);
    if (!raf) raf = requestAnimationFrame(loop);
  };
  addEventListener('pointermove', e => move(e.clientX, e.clientY), { passive: true });
  addEventListener('pointerdown', e => move(e.clientX, e.clientY), { passive: true });
  document.addEventListener('pointerleave', () => document.body.classList.remove('glow-on'));
})();

/* 2. nom en police variable : chaque lettre s'affine et s'élargit selon la distance au curseur */
(() => {
  const hero = $('#hero'), chars = $$('.hero-name .ch');
  if (!hero || !chars.length || reduce) return;
  const st = chars.map(() => ({ w: 800, d: 100, tw: 800, td: 100 }));
  let mx = null, my = null, raf = 0;
  const loop = () => {
    let moving = false;
    chars.forEach((c, i) => {
      const s = st[i];
      if (mx == null) { s.tw = 800; s.td = 100; }
      else {
        const r = c.getBoundingClientRect(), dx = r.left + r.width / 2 - mx, dy = r.top + r.height / 2 - my;
        const k = Math.max(0, 1 - Math.hypot(dx, dy) / 340);
        s.tw = 800 - k * 600; s.td = 100 - k * 25;
      }
      s.w += (s.tw - s.w) * .16; s.d += (s.td - s.d) * .16;
      if (Math.abs(s.tw - s.w) > .5 || Math.abs(s.td - s.d) > .2) moving = true;
      c.style.fontVariationSettings = `"wght" ${s.w.toFixed(0)}, "wdth" ${s.d.toFixed(1)}`;
    });
    raf = moving ? requestAnimationFrame(loop) : 0;
  };
  const kick = () => { if (!raf) raf = requestAnimationFrame(loop); };
  if (fineP) {
    hero.addEventListener('pointermove', e => { mx = e.clientX; my = e.clientY; kick(); });
    hero.addEventListener('pointerleave', () => { mx = my = null; kick(); });
  } else { // écran tactile : une vague traverse le nom de temps en temps
    const wave = () => {
      const r = $('.hero-name').getBoundingClientRect(), t0 = performance.now();
      const run = now => { const p = (now - t0) / 1600; if (p > 1) { mx = my = null; kick(); return; }
        mx = r.left - 200 + p * (r.width + 400); my = r.top + r.height / 2; kick(); requestAnimationFrame(run); };
      requestAnimationFrame(run);
    };
    setTimeout(wave, 2200); setInterval(() => { if (scrollY < innerHeight * .5) wave(); }, 9000);
  }
})();

/* 3. titres qui se décodent lettre par lettre à leur apparition */
(() => {
  if (reduce) return;
  const GLYPHS = 'abcdefghijklmnopqrstuvwxyz0123456789•';
  const scramble = el => {
    const final = el.textContent, n = final.length, t0 = performance.now(), dur = 650 + n * 45;
    const step = now => {
      const p = Math.min(1, (now - t0) / dur), done = Math.floor(p * n);
      el.innerHTML = [...final].map((ch, i) => i < done || ch === ' ' ? esc(ch)
        : `<span class="scr">${GLYPHS[(Math.random() * GLYPHS.length) | 0]}</span>`).join('');
      if (p < 1) requestAnimationFrame(step); else el.textContent = final;
    };
    requestAnimationFrame(step);
  };
  const sio = new IntersectionObserver(es => es.forEach(en => { if (en.isIntersecting) { scramble(en.target); sio.unobserve(en.target); } }), { threshold: .6 });
  const watch = () => $$('.sec-title:not([data-scr]), .hs-title:not([data-scr]), .gal-title:not([data-scr])').forEach(el => { el.dataset.scr = '1'; sio.observe(el); });
  watch(); scrWatch = watch; addEventListener('hashchange', () => setTimeout(watch, 50));
})();

/* 4. transition entre les pages : un rideau monte avec le nom de la destination */
(() => {
  const pt = $('#pt'), label = $('#pt-label'), root = document.documentElement;
  if (!pt || reduce) { root.classList.remove('pt-enter'); return; }
  try { const l = sessionStorage.getItem('yl:pt'); if (l) label.textContent = l; sessionStorage.removeItem('yl:pt'); } catch (e) {}
  const reveal = () => {
    if (!root.classList.contains('pt-enter') && !pt.classList.contains('cover')) return;
    pt.classList.add('cover'); root.classList.remove('pt-enter'); void pt.offsetWidth;
    setTimeout(() => { pt.classList.add('leave'); setTimeout(() => { pt.classList.remove('cover', 'leave'); }, 650); }, 120);
  };
  if (root.classList.contains('pt-enter')) requestAnimationFrame(reveal);
  addEventListener('pageshow', e => { if (e.persisted) { pt.classList.remove('cover', 'leave'); root.classList.remove('pt-enter'); } });
  const nameFor = url => {
    if (/galerie\.html$/.test(url.pathname)) { const g = galleries.find(x => x.id === decodeURIComponent(url.hash.slice(1))) || galleries[0]; return g ? g.title : ''; }
    return S.name;
  };
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href]');
    if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || a.target === '_blank') return;
    const url = new URL(a.href, location.href);
    if (url.origin !== location.origin || !/\.html$|\/$/.test(url.pathname)) return;
    const samePage = url.pathname === location.pathname || (/\/(index\.html)?$/.test(url.pathname) && /\/(index\.html)?$/.test(location.pathname));
    if (samePage && (HOME || url.hash === location.hash)) return; // simple ancre sur l'accueil : défilement normal
    e.preventDefault();
    label.textContent = nameFor(url);
    pt.classList.remove('leave'); pt.classList.add('cover');
    sound.swipe(1);
    setTimeout(() => {
      if (samePage) { location.hash = url.hash; setTimeout(reveal, 80); }
      else { try { sessionStorage.setItem('yl:pt', label.textContent); } catch (err) {} location.href = url.href; }
    }, 620);
  });
})();

/* 5. images en profondeur : la photo glisse à l'opposé du curseur, avec un reflet */
(() => {
  if (!fineP || reduce) return;
  document.addEventListener('pointermove', e => {
    const box = e.target.closest && e.target.closest('.serie-media, .grid .shot .frame');
    if (!box) return;
    const r = box.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    const img = box.querySelector('img'); if (!img) return;
    img.style.setProperty('--px', ((.5 - x) * 16).toFixed(1) + 'px'); img.style.setProperty('--py', ((.5 - y) * 16).toFixed(1) + 'px');
    box.style.setProperty('--gx', (x * 100).toFixed(1) + '%'); box.style.setProperty('--gy', (y * 100).toFixed(1) + '%');
  }, { passive: true });
  document.addEventListener('pointerout', e => {
    const box = e.target.closest && e.target.closest('.serie-media, .grid .shot .frame');
    if (box && !box.contains(e.relatedTarget)) { const img = box.querySelector('img'); if (img) { img.style.removeProperty('--px'); img.style.removeProperty('--py'); } }
  });
})();

/* ================= TEXTES EN MODE KARAOKÉ =================
   Les mots s'allument un par un au fil du scroll, comme les paroles dans Apple Music. */
let kWords = [];
function karaoke() {
  $$('.sec-desc, .gal-intro, .contact-sub').forEach(el => {
    if (el.dataset.k || el.querySelector('.aw')) return;
    el.dataset.k = '1';
    el.innerHTML = esc(el.textContent.trim()).split(/(\s+)/).map(w => /^\s+$/.test(w) || !w ? w : `<span class="aw">${w}</span>`).join('');
  });
  // l'intro d'une série est visible dès l'arrivée : ses mots s'allument en cascade
  $$('.gal-intro .aw').forEach((w, i) => { w.style.transitionDelay = (300 + i * 45) + 'ms'; });
  kWords = $$('.aw');
  setTimeout(queueScroll, 60);
}
scrollFx.push(() => {
  const lim = innerHeight * .8;
  kWords.forEach(w => w.classList.toggle('lit', w.getBoundingClientRect().top < lim));
});

/* ================= INIT ================= */
// Rafraîchir la page ramène toujours tout en haut (pas sur la dernière section visitée)
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
const navType = (performance.getEntriesByType && (performance.getEntriesByType('navigation')[0] || {}).type) || '';
if (navType === 'reload') {
  if (HOME && location.hash) history.replaceState(null, '', location.pathname + location.search);
  scrollTo({ top: 0, left: 0, behavior: 'instant' });
}
renderGallery();
renderSeries();
observe();
scrWatch();
karaoke();
// changement de série sur la page galerie (sur l'accueil, une ancre doit juste défiler jusqu'à la section)
if (!HOME) addEventListener('hashchange', () => { renderGallery(); renderSeries(); observe(); karaoke(); scrollTo(0, 0); });
runLoader();
queueScroll();

/* ================= TRANSITIONS VERTICALES =================
   Tout est lié au défilement (on remonte = ça se rejoue à l'envers).
   1. le point du i s'ouvre en plein écran, puis se lève comme un rideau sur la sélection (accueil)
   2. les sections sont des feuilles : chacune glisse sur la précédente, qui recule et s'assombrit
   3. les séries défilent en colonnes décalées · 4. les photos se dévoilent de bas en haut
   5. le pied de page se révèle sous le site, le point du wordmark tombe et rebondit */
(() => {
  if (reduce) return;
  const main = $('main'); if (!main) return;
  const root = document.documentElement;
  root.classList.add('sheets');
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
  const bounce = x => { // easeOutBounce
    const n = 7.5625, d = 2.75;
    if (x < 1 / d) return n * x * x;
    if (x < 2 / d) { const y = x - 1.5 / d; return n * y * y + .75; }
    if (x < 2.5 / d) { const y = x - 2.25 / d; return n * y * y + .9375; }
    const y = x - 2.625 / d; return n * y * y + .984375;
  };
  const sheets = $$('main > section, main > #gallery-sections');
  const foot = $('.foot');

  // une feuille plus haute que l'écran se fige quand son bas touche le bas de l'écran
  const stick = () => sheets.forEach((s, i) => {
    s.style.zIndex = i + 1;
    s.style.setProperty('--stick', Math.min(0, innerHeight - s.offsetHeight) + 'px');
  });
  stick(); addEventListener('resize', stick);
  if ('ResizeObserver' in window) { const ro = new ResizeObserver(() => { stick(); queueScroll(); }); sheets.forEach(s => ro.observe(s)); }

  const kids = s => [...s.children];
  scrollFx.push(() => {
    const ih = innerHeight;
    const mainBottom = main.getBoundingClientRect().bottom;
    const footP = foot ? clamp((ih - mainBottom) / foot.offsetHeight) : 0;
    const light = ['papier', 'aube'].includes(root.dataset.theme);
    sheets.forEach((s, i) => {
      const next = sheets[i + 1], top = s.getBoundingClientRect().top;
      // arrivée : coins arrondis qui se redressent + ombre portée vers le haut
      if (i > 0) {
        const e = clamp((ih - top) / ih);
        s.style.setProperty('--rad', ((1 - e) * 48).toFixed(1) + 'px');
        s.style.setProperty('--lift', (e < 1 ? .45 * (1 - e * .6) : 0).toFixed(3));
      }
      // recouvrement par la feuille suivante (ou par le pied de page pour la dernière)
      const c = next ? clamp((ih - next.getBoundingClientRect().top) / ih) : footP;
      s.style.setProperty('--shade', (c * (light ? .3 : .62)).toFixed(3));
      if (s.id === 'hero') return; // l'accueil a déjà sa propre parallaxe
      const stuck = -(parseFloat(s.style.getPropertyValue('--stick')) || 0);
      const sc = 1 - c * .07, ty = -c * ih * .06, ox = s.offsetWidth / 2, oy = Math.min(s.offsetHeight, stuck + ih * .5);
      kids(s).forEach(k => {
        if (c <= 0) { k.style.scale = ''; k.style.translate = ''; return; }
        k.style.transformOrigin = `${ox - k.offsetLeft}px ${oy - k.offsetTop}px`;
        k.style.scale = sc.toFixed(4); k.style.translate = `0 ${ty.toFixed(1)}px`;
      });
    });

    // 3. séries : chaque colonne a sa vitesse
    $$('.series').forEach(list => {
      const cards = $$('.serie', list), cols = getComputedStyle(list).gridTemplateColumns.split(' ').length || 1;
      const speed = [0, .16, .05, .22];
      cards.forEach((card, k) => {
        const r = card.getBoundingClientRect(); if (r.bottom < -200 || r.top > ih + 200) return;
        const off = (r.top + r.height / 2 - ih / 2) / ih;
        card.style.translate = `0 ${(off * speed[(k % cols) % 4] * ih).toFixed(1)}px`;
      });
    });

    // 4. photos dévoilées de bas en haut, l'image glisse en sens inverse
    $$('.about-photo, .contact-photo').forEach(el => {
      const r = el.getBoundingClientRect(), e = smooth(0, 1, (ih - r.top) / (ih * .85));
      el.style.clipPath = `inset(${((1 - e) * 100).toFixed(2)}% 0 0 0)`;
      const img = el.querySelector('img'); if (img) img.style.translate = `0 ${((1 - e) * -14).toFixed(2)}%`;
    });

    // 5. pied de page : le wordmark monte, le point tombe et rebondit
    const wm = $('.foot-wm');
    if (foot && wm) {
      const d = smooth(.35, 1, footP), b = bounce(d);
      wm.style.setProperty('--wm-y', ((1 - smooth(0, .7, footP)) * 40).toFixed(1) + '%');
      wm.style.setProperty('--drop', ((1 - b) * -ih * .7).toFixed(1) + 'px');
      const sq = d > .3 && d < .98 ? Math.max(0, 1 - Math.abs(b - 1) * 12) : 0; // écrasement au contact
      wm.style.setProperty('--squash-x', (1 + sq * .18).toFixed(3));
      wm.style.setProperty('--squash-y', (1 - sq * .18).toFixed(3));
    }
  });

  // 1. le point s'ouvre (accueil uniquement)
  const hero = $('#hero'), dotEl = $('.hero-name .wm-i');
  if (HOME && hero && dotEl) {
    const portal = document.createElement('div');
    portal.className = 'portal'; portal.setAttribute('aria-hidden', 'true');
    const n = ($('#hs-total') && $('#hs-total').textContent) || '';
    portal.innerHTML = `<div class="portal-in"><span class="portal-k">• Sélection</span><b class="portal-n">${n ? esc(String(+n)) + ' images' : 'la sélection'}</b></div>`;
    document.body.append(portal);
    scrollFx.push(() => {
      const H = (hero.offsetHeight || innerHeight) * 2, p = scrollY / H; // l'accueil reste figé une hauteur d'écran de plus
      if (p <= .03 || p >= 1) { portal.style.visibility = 'hidden'; return; }
      portal.style.visibility = 'visible';
      const r = dotEl.getBoundingClientRect(), fs = parseFloat(getComputedStyle(dotEl).fontSize);
      const x = r.left + r.width / 2, y = r.top + fs * .13, r0 = fs * .095;
      const far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) + 4;
      const g = smooth(.03, .42, p), lift = smooth(.58, 1, p);
      if (lift <= 0) portal.style.clipPath = `circle(${(r0 + (far - r0) * g * g).toFixed(1)}px at ${x.toFixed(1)}px ${y.toFixed(1)}px)`;
      else { const rr = (1 - lift) * 56; portal.style.clipPath = `inset(0 0 ${(lift * 100).toFixed(2)}% 0 round 0 0 ${rr.toFixed(1)}px ${rr.toFixed(1)}px)`; }
      portal.style.setProperty('--lbl', (smooth(.3, .44, p) * (1 - smooth(.64, .82, p))).toFixed(3));
    });
  }
  queueScroll();
})();

/* ================= THÈMES =================
   Nuit · Papier · Braise · Aube, tirés de la charte « yanıs. ». Le choix est gardé d'une visite à l'autre. */
(() => {
  const THEMES = [
    { id: 'nuit',   name: 'Nuit',   color: '#0a0909' },
    { id: 'papier', name: 'Papier', color: '#f3eeee' },
    { id: 'braise', name: 'Braise', color: '#0a0909' },
    { id: 'aube',   name: 'Aube',   color: '#ff4d5a' }
  ];
  const root = document.documentElement, hud = $('.hud');
  const meta = document.querySelector('meta[name="theme-color"]');
  const current = () => THEMES.find(t => t.id === root.dataset.theme) || THEMES[0];
  const apply = (id, save) => {
    const t = THEMES.find(x => x.id === id) || THEMES[0];
    if (t.id === 'nuit') delete root.dataset.theme; else root.dataset.theme = t.id;
    if (meta) meta.setAttribute('content', t.color);
    if (save) { try { localStorage.setItem('yl:theme', t.id); } catch (e) {} }
    $$('.th').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.theme === t.id)));
  };
  if (hud) {
    const box = document.createElement('div');
    box.className = 'themes'; box.setAttribute('role', 'group'); box.setAttribute('aria-label', 'Thème du site');
    box.innerHTML = THEMES.map(t => `<button class="th" data-theme="${t.id}" aria-pressed="false" title="Thème ${t.name}"><span class="th-label">Thème ${t.name}</span></button>`).join('');
    hud.prepend(box);
    box.addEventListener('click', e => { const b = e.target.closest('.th'); if (b) apply(b.dataset.theme, true); });
  }
  apply(current().id, false);
})();

window.YL = { sound };
})();
