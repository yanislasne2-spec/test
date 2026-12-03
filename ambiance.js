/* Playlist : lecteur officiel (Spotify, Deezer ou Apple Music) à partir du lien mis dans config.js (music). */
(() => {
'use strict';
const $ = s => document.querySelector(s);

function embedUrl(link) {
  if (!link) return '';
  let m = /open\.spotify\.com\/(?:intl-[a-z]+\/)?(playlist|album|track|artist)\/([A-Za-z0-9]+)/.exec(link);
  if (m) return `https://open.spotify.com/embed/${m[1]}/${m[2]}?theme=0`;
  m = /deezer\.com\/(?:[a-z]{2}\/)?(playlist|album|track)\/(\d+)/.exec(link);
  if (m) return `https://widget.deezer.com/widget/dark/${m[1]}/${m[2]}`;
  m = /music\.apple\.com\/(.+)$/.exec(link);
  if (m) return `https://embed.music.apple.com/${m[1]}`;
  return '';
}
const src = embedUrl((window.SITE || {}).music);
const hud = $('.hud'), soundBtn = $('#hud-sound');
if (!src || !hud) return;

const btn = document.createElement('button');
btn.className = 'hud-btn music-btn'; btn.id = 'hud-music';
btn.setAttribute('aria-label', 'Playlist'); btn.setAttribute('aria-expanded', 'false');
btn.innerHTML = '<span class="eq" aria-hidden="true"><i></i><i></i><i></i><i></i></span>';
hud.insertBefore(btn, soundBtn || null);

const panel = document.createElement('div');
panel.className = 'mp'; panel.id = 'music-panel'; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Playlist');
panel.innerHTML = `
  <div class="mp-head"><small>Playlist</small><button class="mp-x" aria-label="Fermer">✕</button></div>
  <div class="mp-stream"></div>`;
document.body.appendChild(panel);

const openPanel = open => {
  if (open !== panel.classList.contains('open') && window.YL && window.YL.sound) window.YL.sound[open ? 'open' : 'close']();
  if (open) {
    const box = panel.querySelector('.mp-stream');
    // chargé au premier clic ; le lecteur reste en place quand on ferme, la musique continue
    if (!box.firstChild) box.innerHTML = `<iframe src="${src}" title="Playlist" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"></iframe>`;
  }
  panel.classList.toggle('open', open); btn.setAttribute('aria-expanded', String(open));
};
btn.addEventListener('click', e => { e.stopPropagation(); openPanel(!panel.classList.contains('open')); });
$('.mp-x').addEventListener('click', () => openPanel(false));
document.addEventListener('click', e => { if (panel.classList.contains('open') && !panel.contains(e.target) && e.target !== btn) openPanel(false); });
addEventListener('keydown', e => { if (e.key === 'Escape') openPanel(false); });

// un clic dans le lecteur fait passer le focus dans l'iframe : on anime les barres du bouton
addEventListener('blur', () => setTimeout(() => {
  if (document.activeElement && document.activeElement.tagName === 'IFRAME' && panel.contains(document.activeElement)) document.body.classList.add('music-on');
}, 0));
})();
