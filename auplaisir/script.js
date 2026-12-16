// Au Plaisir — petites interactions : nav, menu mobile, apparitions, statut « ouvert maintenant ».
(function () {
  var nav = document.querySelector('.nav');
  var burger = document.querySelector('.burger');

  function onScroll() { nav.classList.toggle('scrolled', window.scrollY > 30); }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  burger.addEventListener('click', function () {
    var open = nav.classList.toggle('open');
    burger.setAttribute('aria-expanded', open);
  });
  document.querySelectorAll('.nav-links a').forEach(function (a) {
    a.addEventListener('click', function () {
      nav.classList.remove('open');
      burger.setAttribute('aria-expanded', 'false');
    });
  });

  // Apparitions au défilement
  var items = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
    items.forEach(function (el) { io.observe(el); });
  } else {
    items.forEach(function (el) { el.classList.add('in'); });
  }

  // Horaires (heure de Paris) : jour 0 = dimanche. Créneaux en minutes depuis minuit.
  var H = {
    0: [], 1: [],
    2: [[480, 840]], 3: [[480, 840]], 4: [[480, 840]],
    5: [[480, 840], [1050, 1260]],
    6: [[480, 840], [1080, 1260]]
  };
  var DAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];

  function fmt(m) {
    var h = Math.floor(m / 60), mn = m % 60;
    return h + ' h' + (mn ? ' ' + (mn < 10 ? '0' : '') + mn : '');
  }

  function parisNow() {
    try {
      var p = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date());
      var o = {}; p.forEach(function (x) { o[x.type] = x.value; });
      var day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(o.weekday);
      return { day: day, min: parseInt(o.hour, 10) * 60 + parseInt(o.minute, 10) };
    } catch (e) {
      var d = new Date();
      return { day: d.getDay(), min: d.getHours() * 60 + d.getMinutes() };
    }
  }

  function status() {
    var n = parisNow();
    var row = document.querySelector('.hours-table tr[data-day="' + n.day + '"]');
    document.querySelectorAll('.hours-table tr.today').forEach(function (r) { r.classList.remove('today'); });
    if (row) row.classList.add('today');

    var el = document.querySelector('[data-status]');
    var txt = document.querySelector('[data-status-text]');
    var today = H[n.day];
    for (var i = 0; i < today.length; i++) {
      if (n.min >= today[i][0] && n.min < today[i][1]) {
        el.className = 'status open';
        txt.textContent = 'Ouvert maintenant · jusqu’à ' + fmt(today[i][1]);
        return;
      }
      if (n.min < today[i][0]) {
        el.className = 'status closed';
        txt.textContent = 'Fermé · ouvre à ' + fmt(today[i][0]);
        return;
      }
    }
    for (var k = 1; k <= 7; k++) {
      var d = (n.day + k) % 7;
      if (H[d].length) {
        el.className = 'status closed';
        txt.textContent = 'Fermé · réouverture ' + (k === 1 ? 'demain' : DAYS[d]) + ' à ' + fmt(H[d][0][0]);
        return;
      }
    }
  }
  status();
  setInterval(status, 60000);

  var y = document.querySelector('[data-year]');
  if (y) y.textContent = new Date().getFullYear();
})();
