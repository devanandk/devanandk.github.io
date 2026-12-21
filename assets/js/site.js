// Page controller: lighting, plain/room mode, and the link between scroll position and the 3D room.
const root = document.documentElement;
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } } };
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const wide = matchMedia('(min-width: 60rem) and (min-aspect-ratio: 5/4)');
const params = new URLSearchParams(location.search);

/* ---------- lighting (day / night): the buttons are wired by the inline script; the room follows ---------- */
let room = null;
const setTheme = (t) => window.siteTheme(t);
document.addEventListener('themechange', (ev) => room?.setTheme(ev.detail));

// the inline watchdog drops to the plain view if this module is slow to arrive; undo that if the room was wanted
window.__site = true;
if (window.__late && root.dataset.want === 'room') root.dataset.mode = 'room';

/* ---------- chapters ---------- */
const sections = $$('[data-chapter]');
if (sections.length) chapters();

function chapters() {
  const keys = sections.map((s) => s.dataset.chapter);
  const links = $$('.timeline a');
  const pins = $$('.pin');
  const mark = $('.timeline__mark');
  const loading = $('.loading');
  const modeBtn = $('[data-mode-toggle]');
  const stage = $('.stage');
  let tops = [], ends = [], pos = 0, active = -1, ticking = false;
  // stops inside a chapter: the list items the room can show one at a time
  const stops = { systems: $$('#systems .works > li'), path: [...$$('#path .roles > li'), ...$$('#path .tiers--stack > div')], records: $$('#records .ch__text > p') };
  let stopKey = null, stopIdx = -1;
  // Where the page may rest inside chapter i: from its start (s) until the end of its text has risen to just short of
  // the middle of the screen (e). Between e and the next chapter's start (next) the page does not rest.
  // A chapter with stops gets a little extra room on wide screens, so every item has its turn even when the text is short.
  function rest(i) {
    const off = wide.matches ? 0 : stage.offsetHeight, start = (n) => Math.max(0, tops[n] - off), last = i === tops.length - 1;
    const s = start(i), next = last ? Infinity : start(i + 1), mid = off + (innerHeight - off) * 0.55;
    let e = last ? Infinity : clamp(ends[i] - mid, s, next);
    const list = stops[keys[i]];
    if (list && wide.matches && !last) e = clamp(Math.max(e, s + list.length * 0.1 * innerHeight), s, Math.max(s, next - innerHeight));
    if (e - s < 24) e = s; // nothing worth scrolling: rest at the start only
    return { s, e, next };
  }
  function stopNow(key, settled) {
    const list = stops[key];
    let idx = -1;
    if (list && settled && isRoom() && tops.length) {
      // the reading line moves down the screen as the chapter is read, so the last item gets its turn before the text runs out
      const { s, e } = rest(keys.indexOf(key)), p = e > s ? clamp((scrollY - s) / (e - s)) : 0;
      const top = wide.matches ? 0 : stage.offsetHeight, line = top + (innerHeight - top) * (0.36 + 0.16 * p);
      for (let n = 0; n < list.length; n++) if (list[n].getBoundingClientRect().top <= line) idx = n;
    }
    if (key !== stopKey || idx !== stopIdx) {
      Object.values(stops).flat().forEach((li) => li.classList.remove('is-current'));
      Object.values(stops).flat().forEach((li) => li.parentElement.classList.remove('has-current'));
      if (idx >= 0) list[idx].parentElement.classList.add('has-current');
      if (idx >= 0) list[idx].classList.add('is-current');
      stopKey = key; stopIdx = idx;
    }
    room?.setFocus(list ? key : null, idx);
  }

  const isRoom = () => root.dataset.mode === 'room';
  const roomy = () => isRoom() && tops.length > 0;
  const topOf = (n) => Math.max(0, tops[n] - (wide.matches ? 0 : stage.offsetHeight));
  const maxY = () => document.documentElement.scrollHeight - innerHeight;
  const jumpTo = (y) => scrollTo({ top: y, behavior: 'instant' });
  const at = (y) => { let i = 0; while (i < tops.length - 1 && y >= topOf(i + 1) - 2) i++; return i; };

  function measure() {
    const y = scrollY;
    tops = sections.map((s) => s.getBoundingClientRect().top + y);
    ends = sections.map((s) => $('.ch__text', s).getBoundingClientRect().bottom + y);
    if (roomy() && !locked) chap = at(y);
    update();
  }

  // plain view: the chapter a third of the way down the screen
  function position() {
    const ref = scrollY + innerHeight * 0.3;
    let i = 0;
    while (i < tops.length - 1 && ref >= tops[i + 1]) i++;
    return i;
  }

  /* ----- one chapter at a time -----
     The room shows one chapter (chap) and the camera flies straight to it, whatever the scroll position is doing.
     The page may rest at the start of a chapter or inside its text, up to SLACK past the point where the end of the text
     has risen to just short of mid-screen. Scrolling past that is a decision to leave: the page and the camera move to
     the next chapter together, in one go. Jumps (the strip, number keys, a click in the room) never pass through the
     chapters in between: the text fades, the page jumps and the camera flies direct. */
  const SLACK = 40;
  let chap = 0, locked = false, cutting = false, raf = 0, cut = 0, dir = 1, lastY = scrollY, rested = 0;
  let touching = false, idle = 0, lastInput = -1e4, lastWheel = -1e4, absorbUntil = 0;

  function update() {
    ticking = false;
    const now = roomy() ? chap : position();
    pos = now;
    mark.style.setProperty('--pos', now);
    if (now !== active) {
      active = now;
      links.forEach((a, n) => (n === now ? a.setAttribute('aria-current', 'step') : a.removeAttribute('aria-current')));
    }
    // legibility wash sits behind whichever half holds the words, and swaps sides with the camera
    const right = sections[now].dataset.side === 'right';
    root.style.setProperty('--sl', right ? 0 : now === 0 ? 0.6 : 1);
    root.style.setProperty('--sr', right ? 1 : 0);
    sections[now].classList.add('is-in');
    stopNow(keys[now], !cutting);
    if (room) (reduced.matches ? room.jump : room.setChapter)(now);
  }
  const queue = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
  const show = (i) => { if (i !== chap) { chap = i; queue(); } };
  const release = () => { locked = cutting = false; lastY = scrollY; absorbUntil = performance.now() + 600; queue(); };

  // glide the page to y while the camera flies to chapter j
  function fly(j, y) {
    cancelAnimationFrame(raf); clearTimeout(cut); root.classList.remove('is-cut'); cutting = false;
    y = clamp(y, 0, maxY()); show(j); rested = j;
    const from = scrollY, d = y - from;
    if (Math.abs(d) < 2) { if (d) jumpTo(y); locked = false; lastY = y; return; }
    locked = true;
    // reduced motion: no glide, but the position is held for a moment so the browser's own key or wheel scroll cannot carry on from it
    const still = reduced.matches, ms = still ? 260 : 620 + 380 * clamp(Math.abs(d) / innerHeight), t0 = performance.now();
    const step = (t) => {
      const p = clamp((t - t0) / ms), k = still ? 1 : 1 - (1 - p) ** 3;
      jumpTo(from + d * k);
      if (p < 1) raf = requestAnimationFrame(step); else release();
    };
    raf = requestAnimationFrame(step);
  }

  // go straight to the start of chapter i
  function go(i) {
    if (!sections[i]) return;
    if (!roomy()) { sections[i].scrollIntoView({ behavior: reduced.matches ? 'auto' : 'smooth', block: 'start' }); return; }
    const y = clamp(topOf(i), 0, maxY());
    if (reduced.matches || Math.abs(y - scrollY) < innerHeight * 0.3) { fly(i, y); return; }
    cancelAnimationFrame(raf); clearTimeout(cut);
    locked = cutting = true; show(i); rested = i;   // the camera leaves at once
    root.classList.add('is-cut');                   // the text fades out, the page jumps, the text fades back in
    cut = setTimeout(() => { jumpTo(y); requestAnimationFrame(() => { root.classList.remove('is-cut'); release(); }); }, 220);
  }

  // where the page is after a scroll that we did not make
  function track(now) {
    if (!roomy() || locked) return;
    const y = scrollY, i = at(y), { s, e, next } = rest(i);
    if (y <= e + SLACK) { show(i); if (now) rested = i; return; }                       // inside chapter i
    const live = !touching && performance.now() - lastInput < 250;                      // wheel or keys: move now
    if (live || now) { if (dir > 0) fly(i + 1, next); else fly(i, e); }                 // between two chapters: carry on in the direction of travel
    else show(dir > 0 ? i + 1 : i);                                                     // a finger is still down: the camera goes ahead, the page follows when it lets go
  }
  function settle() {
    if (!roomy() || locked || touching) return;
    const y = scrollY, i = at(y);
    if (dir > 0 && i > rested && y > topOf(i) + SLACK && y <= rest(i).e + SLACK) fly(i, topOf(i)); // a long fling that overshot a chapter's start
    else track(true);
  }

  addEventListener('scroll', () => {
    const y = scrollY;
    if (!locked && y !== lastY) dir = y > lastY ? 1 : -1;
    lastY = y;
    track(false); queue();
    if (!('onscrollend' in window)) { clearTimeout(idle); idle = setTimeout(settle, 160); } // browsers without scrollend
  }, { passive: true });
  addEventListener('scrollend', settle);
  // while the page is moving to a chapter, further wheel and key scrolling is swallowed, and so is the tail of a trackpad swipe
  addEventListener('wheel', (ev) => {
    const t = performance.now();
    if (roomy() && !ev.ctrlKey && (locked || (t < absorbUntil && t - lastWheel < 80))) { ev.preventDefault(); lastWheel = t; return; }
    lastWheel = lastInput = t;
  }, { passive: false });
  addEventListener('keydown', (ev) => {
    if (ev.metaKey || ev.ctrlKey || ev.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(ev.target.tagName)) return;
    const n = parseInt(ev.key, 10);
    if (n >= 1 && n <= sections.length) { ev.preventDefault(); go(n - 1); return; }   // number keys jump between chapters
    if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') {                          // left and right step one chapter
      const to = (roomy() ? chap : Math.max(0, active)) + (ev.key === 'ArrowRight' ? 1 : -1);
      if (sections[to] && !ev.shiftKey) { ev.preventDefault(); go(to); }
      return;
    }
    if (!/^( |Spacebar|PageDown|PageUp|ArrowDown|ArrowUp|Home|End)$/.test(ev.key)) return;
    if (locked && roomy() && !(/^ /.test(ev.key) && ev.target.closest('a, button'))) ev.preventDefault(); else lastInput = performance.now();
  });
  addEventListener('touchstart', () => { touching = true; if (locked && !cutting) { cancelAnimationFrame(raf); locked = false; } }, { passive: true });
  const lift = () => { touching = false; if (!('onscrollend' in window)) { clearTimeout(idle); idle = setTimeout(settle, 160); } };
  addEventListener('touchend', lift, { passive: true });
  addEventListener('touchcancel', lift, { passive: true });
  addEventListener('resize', measure);
  new ResizeObserver(measure).observe($('main'));
  wide.addEventListener('change', measure);
  // the strip at the bottom
  links.forEach((a, n) => a.addEventListener('click', (ev) => {
    if (!roomy() || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.button) return;
    ev.preventDefault(); go(n);
    if (location.hash !== a.hash) history.pushState(null, '', a.hash);
  }));

  /* ----- plain page / room ----- */
  function setMode(m, save = true) {
    const keep = Math.max(0, active);
    root.dataset.mode = m;
    if (save) store.set('mode', m);
    modeBtn.textContent = m === 'room' ? 'Plain view' : 'Room view';
    if (m === 'room') { if (room) room.resume(); else start(); } else room?.pause();
    requestAnimationFrame(() => {
      measure(); if (!save) return;
      if (roomy()) { jumpTo(clamp(topOf(keep), 0, maxY())); chap = rested = keep; update(); } else sections[keep].scrollIntoView({ block: 'start', behavior: 'instant' });
    });
  }
  if ('WebGL2RenderingContext' in window) { modeBtn.hidden = false; modeBtn.addEventListener('click', () => setMode(isRoom() ? 'lite' : 'room')); }
  modeBtn.textContent = isRoom() ? 'Plain view' : 'Room view';

  /* ----- the 3D room ----- */
  let starting = false;
  async function start() {
    if (starting) return; starting = true;
    loading.hidden = false; loading.textContent = 'Setting up the room';
    try {
      const [{ createRoom }, data] = await Promise.all([import('./room.js'), fetch(new URL('../../content/profile.json', import.meta.url)).then((r) => { if (!r.ok) throw new Error(`profile.json ${r.status}`); return r.json(); })]);
      const small = !wide.matches || (navigator.hardwareConcurrency || 8) <= 4;
      room = await createRoom({
        canvas: $('#room'), data, theme: root.dataset.theme, tier: small ? 'low' : 'high', motion: !reduced.matches,
        onProgress: (p) => { loading.textContent = `Setting up the room, ${Math.round(p * 100)}%`; },
      });
    } catch (err) {
      console.error(err);
      loading.hidden = true; starting = false; modeBtn.hidden = true;
      setMode('lite', false);
      return;
    }
    loading.hidden = true;
    room.jump(chap);
    root.classList.add('room-ready');

    // the name tag follows the object under the pointer
    let hot = null;
    const place = () => {
      const at = hot && room.project(hot.dataset.pin);
      if (at) { hot.style.setProperty('--x', `${at.x.toFixed(1)}px`); hot.style.setProperty('--y', `${at.y.toFixed(1)}px`); }
    };
    room.onFrame(place);
    room.onHover((id) => { hot = pins.find((p) => p.dataset.pin === id) || null; pins.forEach((p) => p.classList.toggle('is-hot', p === hot)); place(); });
    room.onSelect((id) => { if (id === 'lamp') setTheme(root.dataset.theme === 'dark' ? 'light' : 'dark'); else go(keys.indexOf(id)); });
    document.addEventListener('visibilitychange', () => { if (!isRoom()) return; if (document.hidden) room.pause(); else room.resume(); });
    update();

    // ?still freezes the current frame into the poster layer, for static captures of a chapter.
    if (params.has('still')) {
      const shot = () => { $('.poster').style.backgroundImage = `url(${room.snapshot()})`; root.classList.remove('room-ready'); root.classList.add('is-still'); room.pause(); };
      setTimeout(() => { room.jump(chap); requestAnimationFrame(() => requestAnimationFrame(shot)); }, 400);
    }
  }

  root.classList.add('js-reveal');
  sections[0].classList.add('is-in');
  measure();
  document.fonts?.ready.then(measure);
  if (isRoom()) start();
}
