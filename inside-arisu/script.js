/* Inside the Mind: card table.
   You shouldn't need to edit this file. All the words on the page come from
   SITE in the "EDIT YOUR TEXT HERE" box at the top of index.html. */

(function () {
  'use strict';

  /* ---------- 0. Check the settings in index.html ---------- */

  if (typeof SITE === 'undefined' || !SITE || !Array.isArray(SITE.cards) || SITE.cards.length === 0) {
    document.body.innerHTML =
      '<div class="setup-error" role="alert"><h1>The cards could not be dealt</h1>' +
      '<p>There is probably a typo in the “EDIT YOUR TEXT HERE” box at the top of index.html. ' +
      'Check that every line still has both of its quote marks and its comma, then reload the page.</p></div>';
    return;
  }

  const cfg = SITE;
  const cards = cfg.cards;
  const total = cards.length;
  const L = Object.assign({
    deckButton: 'Open the card box',
    deckButtonOpen: 'Take out the cards',
    dealHint: 'Click the box to open it',
    dealHintTouch: 'Tap the box to open it',
    pullHint: 'Click the deck to take out the cards',
    pullHintTouch: 'Tap the deck to take out the cards',
    pickHint: 'Click a card to read it',
    pickHintTouch: 'Tap a card to read it',
    gather: 'Gather the cards',
    readCounter: '{read} of {total} read',
    cardLabel: 'Card {n} of {total}',
    readMark: 'read',
    previous: 'Previous card',
    next: 'Next card',
    close: 'Close'
  }, cfg.labels || {});
  const backSrc = cfg.cardBack || 'cards/back.png';

  /* ---------- 1. Handy bits ---------- */

  const $ = (id) => document.getElementById(id);
  const root = document.documentElement;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const canHover = window.matchMedia('(hover: hover)');
  const touchFirst = window.matchMedia('(hover: none)');
  const reduced = () => reduceMotion.matches;

  const EASE_OUT = 'cubic-bezier(0.2, 0.8, 0.2, 1)';
  const EASE_IN_OUT = 'cubic-bezier(0.55, 0, 0.25, 1)';
  const FLIP_MS = 520;                    // matches .card-3d transition in style.css
  const TILTS = [-2.2, 1.4, -0.8, 2, -1.5, 0.9, 1.8, -1.2, 0.6, -1.9, 1.1, -0.6];
  const CHECK_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

  // tell the 3D room (scene.js) what is happening, if it is switched on
  const room = (method, arg) => { if (window.CardRoom && window.CardRoom[method]) window.CardRoom[method](arg); };
  // play a sound (ambience.js); does nothing while the sound is off
  const sfx = (name, options) => { if (window.Ambience) window.Ambience.play(name, options); };
  // the joker dealer reacts to any card whose rank or name says "Joker"
  const isJoker = (i) => i >= 0 && /joker/i.test((cards[i].rank || '') + ' ' + (cards[i].name || ''));
  const fill = (text, values) => String(text).replace(/\{(\w+)\}/g, (m, k) => (k in values ? values[k] : m));
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const tilt = (i) => TILTS[i % TILTS.length];
  // corner radius as a share of the card width (style.css: --corner for faces, --corner-back for the back)
  const corner = (name) => (root.classList.contains('square-corners') ? 0
    : parseFloat(getComputedStyle(root).getPropertyValue(name)) || 0);

  // Web Animations helper: resolves when done, even if cancelled. Skipped with reduce motion.
  function animate(el, keyframes, options) {
    if (reduced() || !el.animate) return Promise.resolve();
    return el.animate(keyframes, options).finished.catch(() => {});
  }

  // The transform that makes an element laid out at `box` appear at `from` instead.
  function moveTo(box, from, extra) {
    const dx = (from.left + from.width / 2) - (box.left + box.width / 2);
    const dy = (from.top + from.height / 2) - (box.top + box.height / 2);
    const s = from.width / box.width;
    return 'translate(' + dx + 'px, ' + dy + 'px) scale(' + s + ')' + (extra ? ' ' + extra : '');
  }

  function imagesReady(imgs, timeout) {
    const decoded = imgs.map((img) => (img.decode ? img.decode().catch(() => {}) : Promise.resolve()));
    return Promise.race([Promise.all(decoded), wait(timeout || 2500)]);
  }

  function watchImage(img, holder, src) {
    const missing = holder.querySelector('.missing');
    const check = () => {
      const broken = img.complete && img.naturalWidth === 0;
      holder.classList.toggle('is-missing', broken);
      if (broken && missing) missing.textContent = src + ' was not found';
    };
    img.addEventListener('error', check);
    img.addEventListener('load', check);
    if (img.complete) check();
  }

  /* ---------- 2. Page text ---------- */

  const els = {
    table: $('table'),
    deckZone: $('deck-zone'),
    deck: $('deck'),
    deckImg: $('deck-img'),
    dealHint: $('deal-hint'),
    spreadZone: $('spread-zone'),
    spread: $('spread'),
    counter: $('counter'),
    pips: $('pips'),
    pickHint: $('pick-hint'),
    gather: $('gather'),
    flyLayer: $('fly-layer'),
    viewer: $('viewer'),
    shade: document.querySelector('.viewer-shade'),
    stage: $('viewer-stage'),
    vCard: $('viewer-card'),
    vImg: $('viewer-img'),
    vRank: $('viewer-rank'),
    vName: $('viewer-name'),
    vCount: $('viewer-count'),
    vStatus: $('viewer-status'),
    prev: $('prev'),
    next: $('next'),
    close: $('viewer-close')
  };

  document.querySelectorAll('[data-text]').forEach((el) => {
    const value = cfg[el.dataset.text];
    el.textContent = value || '';
    el.hidden = !value;
  });

  if (cfg.roundCorners === false) root.classList.add('square-corners');

  $('gather-label').textContent = L.gather;
  els.prev.setAttribute('aria-label', L.previous);
  els.next.setAttribute('aria-label', L.next);
  els.close.setAttribute('aria-label', L.close);

  function updateHints() {
    const touch = touchFirst.matches;
    const open = els.deck.dataset.stage !== 'closed';
    els.dealHint.textContent = open ? (touch ? L.pullHintTouch : L.pullHint) : (touch ? L.dealHintTouch : L.dealHint);
    els.pickHint.textContent = touch ? L.pickHintTouch : L.pickHint;
    els.dealHint.style.visibility = els.deck.dataset.stage === 'out' ? 'hidden' : '';
  }

  // The card box turns toward the mouse. It rests at the angle set in style.css
  // (.deck --rx / --ry), sways slowly on touch screens, faces straight ahead while
  // the cards come out, and keeps still when "reduce motion" is on.
  const deckStyle = getComputedStyle(els.deck);
  const REST = {
    x: parseFloat(deckStyle.getPropertyValue('--rx')) || 9,
    y: parseFloat(deckStyle.getPropertyValue('--ry')) || -16
  };
  const TURN_X = 15;   // how far it tips up and down (degrees)
  const TURN_Y = 26;   // how far it turns left and right (degrees)
  const tiltNow = { x: REST.x, y: REST.y, vx: 0, vy: 0 };
  const tiltGoal = { x: REST.x, y: REST.y };
  let pointer = null;   // where the mouse is, once it has moved
  let tiltRaf = 0;
  let tiltTime = 0;

  const tiltLive = () => !reduced() && !els.deckZone.hidden && !document.hidden;
  const swaying = () => touchFirst.matches && !pointer && els.deck.dataset.stage !== 'out';

  function writeTilt() {
    els.deck.style.setProperty('--rx', tiltNow.x.toFixed(2));
    els.deck.style.setProperty('--ry', tiltNow.y.toFixed(2));
  }

  function aim() {
    if (els.deck.dataset.stage === 'out') { tiltGoal.x = 0; tiltGoal.y = 0; return; }
    if (!pointer || reduced()) { tiltGoal.x = REST.x; tiltGoal.y = REST.y; return; }
    const r = els.deck.getBoundingClientRect();
    const nx = (pointer.x - (r.left + r.width / 2)) / (r.width * 0.6);
    const ny = (pointer.y - (r.top + r.height / 2)) / (r.height * 0.6);
    tiltGoal.x = REST.x - TURN_X * Math.tanh(ny);
    tiltGoal.y = TURN_Y * Math.tanh(nx);
  }

  function tiltStep(now) {
    tiltRaf = 0;
    if (!tiltLive()) { tiltTime = 0; return; }
    const dt = tiltTime ? Math.min(0.05, (now - tiltTime) / 1000) : 1 / 60;
    tiltTime = now;
    if (swaying()) {
      tiltGoal.x = REST.x + 4 * Math.sin(now / 1900);
      tiltGoal.y = REST.y * Math.cos(now / 2600);
    }
    // a soft spring, so the box swings a little past and settles
    tiltNow.vx += ((tiltGoal.x - tiltNow.x) * 70 - tiltNow.vx * 11) * dt;
    tiltNow.vy += ((tiltGoal.y - tiltNow.y) * 70 - tiltNow.vy * 11) * dt;
    tiltNow.x += tiltNow.vx * dt;
    tiltNow.y += tiltNow.vy * dt;
    writeTilt();
    const settled = Math.abs(tiltGoal.x - tiltNow.x) + Math.abs(tiltGoal.y - tiltNow.y) < 0.03 &&
      Math.abs(tiltNow.vx) + Math.abs(tiltNow.vy) < 0.05;
    if (settled && !swaying()) { tiltTime = 0; return; }
    tiltRaf = requestAnimationFrame(tiltStep);
  }

  function kickTilt() {
    if (!tiltRaf && tiltLive()) tiltRaf = requestAnimationFrame(tiltStep);
  }

  function snapTilt() {
    aim();
    tiltNow.x = tiltGoal.x;
    tiltNow.y = tiltGoal.y;
    tiltNow.vx = tiltNow.vy = 0;
    writeTilt();
  }

  window.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    pointer = { x: e.clientX, y: e.clientY };
    if (!tiltLive()) return;
    aim();
    kickTilt();
  }, { passive: true });
  root.addEventListener('mouseleave', () => { pointer = null; aim(); kickTilt(); });
  document.addEventListener('visibilitychange', kickTilt);
  if (reduceMotion.addEventListener) reduceMotion.addEventListener('change', () => { snapTilt(); kickTilt(); });

  // The card box: 'closed' (lid shut), 'open' (deck peeking out), 'out' (deck pulled out, box gone)
  function setStage(stage, instant) {
    if (instant) els.deck.classList.add('no-anim');
    els.deck.dataset.stage = stage;
    els.deck.setAttribute('aria-label', stage === 'open' ? L.deckButtonOpen : L.deckButton);
    updateHints();
    if (instant || reduced()) snapTilt();
    else { aim(); kickTilt(); }
    if (instant) {
      void els.deck.offsetWidth;
      els.deck.classList.remove('no-anim');
    }
  }
  setStage('closed', true);
  kickTilt();
  if (touchFirst.addEventListener) touchFirst.addEventListener('change', updateHints);

  /* ---------- 3. Build the deck and the cards ---------- */

  let ratio = 1.4;   // height / width of the card images, read from the real files below

  function setRatio(img) {
    if (!img.naturalWidth) return;
    ratio = img.naturalHeight / img.naturalWidth;
    root.style.setProperty('--ratio', ratio.toFixed(4));
    layoutSpread();
  }

  els.deckImg.src = backSrc;
  watchImage(els.deckImg, els.deckImg.parentElement, backSrc);
  els.deckImg.addEventListener('load', () => setRatio(els.deckImg));
  if (els.deckImg.complete) setRatio(els.deckImg);

  // Web links on a card (the Sources card). On the small card they are printed text
  // (a link can't sit inside a button); on the enlarged card they are real links.
  function linkAddress(entry) {
    let url = String((entry && entry.url) || entry || '').trim();
    if (url && !/^[a-z][a-z0-9+.-]*:/i.test(url)) url = 'https://' + url.replace(/^\/+/, '');
    return url;
  }

  // long web addresses may wrap after a / ? = or &, or before a - or _
  // (so a hyphen at the end of a line is never mistaken for a word break)
  function wrappable(text) {
    const frag = document.createDocumentFragment();
    const after = '/?=&';
    const before = '-_';
    const from = text.indexOf('://') + 3;   // never right after "https://"
    let chunk = '';
    for (let k = 0; k < text.length; k++) {
      const ch = text[k];
      if (k > from && before.includes(ch) && chunk && !after.includes(text[k - 1])) {
        frag.append(chunk, document.createElement('wbr'));
        chunk = '';
      }
      chunk += ch;
      if (k > from && after.includes(ch) && k < text.length - 1 && !(after + before).includes(text[k + 1])) {
        frag.append(chunk, document.createElement('wbr'));
        chunk = '';
      }
    }
    frag.append(chunk);
    return frag;
  }

  function buildLinks(card, live) {
    const list = document.createElement(live ? 'ul' : 'span');
    list.className = 'card-links';
    if (live) {
      list.setAttribute('role', 'list');   // keeps it a list for screen readers without the default bullets
      list.setAttribute('aria-label', card.name || '');
    }
    else list.setAttribute('aria-hidden', 'true');
    card.links.forEach((entry) => {
      const url = linkAddress(entry);
      if (!url) return;
      const text = (entry && entry.text) || String(entry.url || entry).trim();
      const item = document.createElement(live ? 'li' : 'span');
      item.className = 'card-link';
      if (live) {
        const a = document.createElement('a');
        a.href = url;
        a.target = '_blank';
        a.rel = 'noopener';
        a.draggable = false;
        a.appendChild(wrappable(text));
        item.appendChild(a);
      } else {
        item.appendChild(wrappable(text));
      }
      list.appendChild(item);
    });
    return list;
  }

  const hasLinks = (card) => Array.isArray(card.links) && card.links.length > 0;

  // shrink the text a little if a long list doesn't fit on the card
  function fitLinks(list) {
    if (!list || !list.clientHeight) return;
    let k = 1;
    list.style.setProperty('--fit', '1');
    for (let n = 0; n < 14 && list.scrollHeight > list.clientHeight + 1; n++) {
      k *= 0.95;
      list.style.setProperty('--fit', k.toFixed(3));
    }
  }

  const read = new Set();
  const pips = [];

  const slots = cards.map((card, i) => {
    const li = document.createElement('li');
    li.className = 'slot is-waiting';
    li.style.setProperty('--tilt', tilt(i) + 'deg');

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'card';
    btn.innerHTML =
      '<span class="card-3d">' +
        '<span class="face face-back"><img alt="" draggable="false"><span class="missing" aria-hidden="true"></span></span>' +
        '<span class="face face-front"><img draggable="false"><span class="missing" aria-hidden="true"></span></span>' +
      '</span>' +
      '<span class="read-badge" aria-hidden="true">' + CHECK_SVG + '</span>';

    const [back, front] = btn.querySelectorAll('img');
    back.src = backSrc;
    front.src = card.image;
    front.alt = card.alt || card.name || '';
    watchImage(back, back.parentElement, backSrc);
    watchImage(front, front.parentElement, card.image);
    front.addEventListener('load', () => { if (i === 0 && !els.deckImg.naturalWidth) setRatio(front); });
    if (hasLinks(card)) front.parentElement.appendChild(buildLinks(card, false));

    btn.addEventListener('click', () => openCard(i));
    if (isJoker(i)) {
      const notice = (on) => { if (!viewing && state === 'dealt') room('setJoker', on ? 'hover' : 'off'); };
      btn.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') notice(true); });
      btn.addEventListener('pointerleave', () => notice(false));
      btn.addEventListener('focus', () => { if (btn.matches(':focus-visible')) notice(true); });
      btn.addEventListener('blur', () => notice(false));
    }
    li.appendChild(btn);
    els.spread.appendChild(li);

    const pip = document.createElement('span');
    pip.className = 'pip';
    els.pips.appendChild(pip);
    pips.push(pip);

    const slot = { el: li, btn, front };
    labelCard(slot, i);
    return slot;
  });

  function cardTitle(i) {
    const c = cards[i];
    return [c.rank, c.name].filter(Boolean).join(', ');
  }

  function labelCard(slot, i) {
    let label = fill(L.cardLabel, { n: i + 1, total }) + ': ' + cardTitle(i);
    if (read.has(i)) label += ' (' + L.readMark + ')';
    slot.btn.setAttribute('aria-label', label);
  }

  function updateCounter() {
    els.counter.textContent = fill(L.readCounter, { read: read.size, total });
  }
  updateCounter();

  function markRead(i) {
    if (read.has(i)) return;
    read.add(i);
    slots[i].el.classList.add('is-read');
    pips[i].classList.add('on');
    labelCard(slots[i], i);
    updateCounter();
  }

  /* ---------- 4. Lay the cards out so they fit the table ---------- */

  const COLUMN_CHOICES = [3, 4, 6, 12];   // 12 cards: 4 rows of 3, 3 of 4, 2 of 6 or 1 of 12

  function layoutSpread() {
    if (els.spreadZone.hidden) return;
    // twice: the toolbar can wrap onto two lines once the width changes, which moves the cards down
    layoutPass();
    layoutPass();
    els.spread.querySelectorAll('.card-links').forEach(fitLinks);
  }

  function layoutPass() {
    const zone = els.spreadZone;
    const availW = zone.clientWidth;
    const gap = availW < 560 ? 12 : availW < 900 ? 16 : 22;
    const top = els.spread.getBoundingClientRect().top + window.scrollY;
    // room left under the toolbar (minus the page's bottom padding)
    const availH = window.innerHeight - top - 46;

    const byWidth = (c) => (availW - gap * (c - 1)) / c;
    const byHeight = (c) => {
      const rows = Math.ceil(total / c);
      return (availH - gap * (rows - 1)) / rows / ratio;
    };
    const MAX_W = 230;     // biggest a card gets on the table
    const MIN_FIT = 120;   // below this, let the page scroll rather than shrink the cards more
    const MIN_W = 96;

    const choices = COLUMN_CHOICES.filter((c) => c <= total);
    if (!choices.length) choices.push(total);

    let best = null;
    choices.forEach((c) => {
      const w = Math.min(byWidth(c), byHeight(c), MAX_W);
      if (!best || w > best.w) best = { c, w };
    });

    if (best.w < MIN_FIT) {
      const wide = choices.filter((c) => byWidth(c) >= MIN_FIT);
      if (wide.length) {
        const c = Math.max(...wide);
        best = { c, w: MIN_FIT };
      } else {
        const ok = choices.filter((c) => byWidth(c) >= MIN_W);
        const c = ok.length ? Math.max(...ok) : Math.min(...choices);
        best = { c, w: Math.min(byWidth(c), MAX_W) };
      }
    }

    const w = Math.floor(best.w);
    const cols = best.c;
    zone.style.setProperty('--cw', w + 'px');
    zone.style.setProperty('--gap', gap + 'px');
    zone.style.setProperty('--spread-w', (cols * w + (cols - 1) * gap) + 'px');
  }

  /* ---------- 5. Dealing and gathering ---------- */

  let state = 'closed';
  let busy = false;

  function makeFlyer(rect, i) {
    const f = document.createElement('div');
    f.className = 'flyer';
    f.style.left = rect.left + 'px';
    f.style.top = rect.top + 'px';
    f.style.width = rect.width + 'px';
    f.style.height = rect.height + 'px';
    f.style.zIndex = String(100 - i);
    f.style.borderRadius = (rect.width * corner('--corner-back')) + 'px';
    const img = document.createElement('img');
    img.src = backSrc;
    img.alt = '';
    f.appendChild(img);
    els.flyLayer.appendChild(f);
    return f;
  }

  function flipAll(faceUp) {
    const order = faceUp ? slots : slots.slice().reverse();
    if (reduced()) {
      sfx('flip', { count: 1, gap: 0 });
      slots.forEach((s) => s.el.classList.toggle('is-up', faceUp));
      return Promise.resolve();
    }
    const stagger = faceUp ? 60 : 26;
    sfx('flip', { count: order.length, gap: stagger / 1000 });
    order.forEach((s, k) => setTimeout(() => s.el.classList.toggle('is-up', faceUp), k * stagger));
    return wait((order.length - 1) * stagger + FLIP_MS + 40);
  }

  // first click opens the box, second click pulls the deck out and deals it
  async function onDeck() {
    if (busy || state !== 'closed') return;
    busy = true;
    if (els.deck.dataset.stage !== 'open') {
      setStage('open');
      sfx('lid');
      room('setMood', 'open');
      await wait(reduced() ? 0 : 850);
      busy = false;
      return;
    }
    const keyboard = document.activeElement === els.deck && els.deck.matches(':focus-visible');
    setStage('out');
    sfx('slide');
    await wait(reduced() ? 0 : 680);
    room('setMood', 'calm');
    await deal(keyboard);
  }

  async function deal(keyboard) {
    const from = els.deckImg.parentElement.getBoundingClientRect();

    state = 'dealt';
    els.table.dataset.state = 'dealt';
    slots.forEach((s) => s.el.classList.remove('is-up'));
    slots.forEach((s) => s.el.classList.add('is-waiting'));
    els.deckZone.hidden = true;
    els.spreadZone.hidden = false;
    layoutSpread();
    room('setState', 'dealt');

    if (!reduced()) {
      sfx('deal', { count: total, gap: 0.075, land: 0.5 });
      const rects = slots.map((s) => s.el.getBoundingClientRect());
      await Promise.all(rects.map((r, i) => {
        const f = makeFlyer(r, i);
        // the top of the pile sits a few pixels higher, like a real deck
        const start = { left: from.left, top: from.top - (total - i) * 0.6, width: from.width, height: from.height };
        return animate(f, [
          { transform: moveTo(r, start) },
          { transform: 'rotate(' + tilt(i) + 'deg)' }
        ], { duration: 560, delay: i * 75, easing: EASE_OUT, fill: 'backwards' }).then(() => {
          slots[i].el.classList.remove('is-waiting');
          f.remove();
        });
      }));
    }
    slots.forEach((s) => s.el.classList.remove('is-waiting'));
    els.flyLayer.replaceChildren();

    await imagesReady(slots.map((s) => s.front));
    await flipAll(true);
    busy = false;
    if (keyboard) slots[0].btn.focus();
  }

  async function gather() {
    if (busy || state !== 'dealt') return;
    busy = true;
    await flipAll(false);

    const rects = slots.map((s) => s.el.getBoundingClientRect());
    state = 'closed';
    els.table.dataset.state = 'closed';
    els.spreadZone.hidden = true;
    els.deckZone.hidden = false;
    window.scrollTo(0, 0);
    room('setState', 'closed');
    setStage('out', true);

    if (!reduced()) {
      els.deck.classList.add('is-filling');
      sfx('gather', { count: total, gap: 0.045 });
      const to = els.deckImg.parentElement.getBoundingClientRect();
      await Promise.all(rects.map((r, i) => {
        const f = makeFlyer(r, i);
        const end = { left: to.left, top: to.top - (total - i) * 0.6, width: to.width, height: to.height };
        return animate(f, [
          { transform: 'rotate(' + tilt(i) + 'deg)' },
          { transform: moveTo(r, end) }
        ], { duration: 480, delay: (total - 1 - i) * 45, easing: EASE_IN_OUT, fill: 'both' });
      }));
      els.deck.classList.remove('is-filling');
      els.flyLayer.replaceChildren();
    }
    // the deck slides back into the box and the lid closes
    setStage('closed', reduced());
    sfx('shut', { delay: reduced() ? 0 : 0.85 });
    await wait(reduced() ? 0 : 950);
    busy = false;
    els.deck.focus({ preventScroll: true });
  }

  els.deck.addEventListener('click', onDeck);
  els.gather.addEventListener('click', gather);

  /* ---------- 6. The enlarged view ---------- */

  let current = -1;
  let viewing = false;
  let closing = false;
  let box = null;          // where the enlarged card sits on screen
  let navToken = 0;

  function cardRatio(i) {
    const img = slots[i].front;
    return img.naturalWidth ? img.naturalHeight / img.naturalWidth : ratio;
  }

  function fitViewerCard() {
    const r = els.stage.getBoundingClientRect();
    const pad = window.innerWidth < 700 ? 4 : 8;
    const aw = Math.max(40, r.width - pad * 2);
    const ah = Math.max(40, r.height - pad * 2);
    const k = cardRatio(current);
    let w = aw;
    let h = aw * k;
    if (h > ah) { h = ah; w = ah / k; }
    w = Math.floor(w);
    h = Math.floor(h);
    box = { left: Math.round(r.left + (r.width - w) / 2), top: Math.round(r.top + (r.height - h) / 2), width: w, height: h };
    const s = els.vCard.style;
    s.left = box.left + 'px';
    s.top = box.top + 'px';
    s.width = w + 'px';
    s.height = h + 'px';
    s.setProperty('--vr', (w * corner('--corner')) + 'px');
    els.viewer.style.setProperty('--side', box.left + 'px');
    fitLinks(els.vCard.querySelector('.card-links'));
    return box;
  }

  function fillViewer(i) {
    const c = cards[i];
    els.vImg.src = c.image;
    els.vImg.alt = c.alt || c.name || '';
    watchViewerImage(c.image);
    els.vRank.textContent = c.rank || '';
    els.vRank.hidden = !c.rank;
    els.vName.textContent = c.name || '';
    const oldLinks = els.vCard.querySelector('.card-links');
    if (oldLinks) oldLinks.remove();
    if (hasLinks(c)) els.vCard.appendChild(buildLinks(c, true));
    els.vCount.textContent = (i + 1) + ' / ' + total;
    els.prev.setAttribute('aria-disabled', String(i === 0));
    els.next.setAttribute('aria-disabled', String(i === total - 1));
  }

  function watchViewerImage(src) {
    const holder = els.vCard;
    const img = els.vImg;
    const missing = holder.querySelector('.missing');
    const check = () => {
      if (img.getAttribute('src') !== src) return;
      const broken = img.complete && img.naturalWidth === 0;
      holder.classList.toggle('is-missing', broken);
      if (broken) missing.textContent = src + ' was not found';
    };
    holder.classList.remove('is-missing');
    img.onerror = check;
    img.onload = check;
    if (img.complete) check();
  }

  function restingRect(i) {
    return slots[i].el.getBoundingClientRect();
  }

  // the Joker card: the lamp flickers, a low sound swells and the dealer grins
  function jokerSeen() {
    room('setJoker', 'open');
    room('flicker');
    sfx('joker');
  }

  async function openCard(i) {
    if (busy || state !== 'dealt' || viewing) return;
    busy = true;
    viewing = true;
    closing = false;
    current = i;
    const s = slots[i];

    // start from where the card is right now (lifted if hovered or focused)
    const lifted = (canHover.matches && s.btn.matches(':hover')) || s.btn.matches(':focus-visible');
    const from = lifted ? s.btn.getBoundingClientRect() : restingRect(i);
    const turn = lifted ? 0 : tilt(i);

    fillViewer(i);
    els.vStatus.textContent = '';
    sfx('open');
    if (isJoker(i)) jokerSeen();
    root.classList.add('is-viewing', 'is-reading');
    els.viewer.showModal();
    room('setViewing', true);
    els.viewer.classList.toggle('is-zoomed', isZoomed());
    fitViewerCard();
    s.el.classList.add('is-lifted');
    markRead(i);

    if (!reduced()) {
      const controls = els.viewer.querySelectorAll('.viewer-top, .icon-btn, .viewer-count');
      animate(els.shade, [{ opacity: 0 }, { opacity: 1 }], { duration: 320, easing: 'ease-out' });
      controls.forEach((el) => animate(el, [{ opacity: 0 }, { opacity: 1 }], { duration: 260, delay: 180, easing: 'ease-out', fill: 'backwards' }));
      await animate(els.vCard, [
        { transform: moveTo(box, from, 'rotate(' + turn + 'deg)') },
        { transform: 'none' }
      ], { duration: 520, easing: EASE_OUT });
    }
    if (viewing && !closing) busy = false;
  }

  async function closeViewer() {
    if (!viewing || closing) return;
    closing = true;
    busy = true;
    navToken++;
    root.classList.remove('is-reading');
    const i = current;
    sfx('close');
    if (isJoker(i)) room('setJoker', 'off');

    els.vCard.getAnimations().forEach((a) => a.cancel());
    els.vCard.style.transform = '';

    if (!reduced() && box) {
      slots[i].el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      const to = restingRect(i);
      const controls = els.viewer.querySelectorAll('.viewer-top, .icon-btn, .viewer-count');
      animate(els.shade, [{ opacity: 1 }, { opacity: 0 }], { duration: 380, easing: 'ease-in', fill: 'forwards' });
      controls.forEach((el) => animate(el, [{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: 'forwards' }));
      await animate(els.vCard, [
        { transform: 'none' },
        { transform: moveTo(box, to, 'rotate(' + tilt(i) + 'deg)') }
      ], { duration: 440, easing: EASE_IN_OUT, fill: 'forwards' });
    }
    finishClose();
  }

  // Runs once the view has closed, however it was closed.
  function finishClose() {
    if (!viewing) return;
    viewing = false;
    if (els.viewer.getAnimations) els.viewer.getAnimations({ subtree: true }).forEach((a) => a.cancel());
    if (els.viewer.open) els.viewer.close();
    root.classList.remove('is-viewing', 'is-reading');
    room('setViewing', false);
    slots.forEach((s) => s.el.classList.remove('is-lifted'));
    closing = false;
    busy = false;
    drag = null;
    if (current >= 0) slots[current].btn.focus({ preventScroll: true });
  }

  async function go(delta, fromDx) {
    if (!viewing || closing) return;
    const j = current + delta;
    const dx = fromDx || 0;
    if (j < 0 || j >= total) {
      if (dx) snapBack(dx);
      else bump(delta);
      return;
    }
    if (busy) return;
    busy = true;
    const token = ++navToken;
    const dist = Math.min(160, box.width * 0.4);
    const swing = (x) => 'translateX(' + x + 'px) rotate(' + (x * 0.015) + 'deg)';
    sfx('turn');

    await animate(els.vCard, [
      { transform: swing(dx), opacity: 1 },
      { transform: swing(-delta * dist), opacity: 0 }
    ], { duration: 170, easing: 'cubic-bezier(0.4, 0, 1, 1)', fill: 'forwards' });
    els.vCard.style.transform = '';
    if (token !== navToken || !viewing) return;

    slots[current].el.classList.remove('is-lifted');
    if (isJoker(current) && !isJoker(j)) room('setJoker', 'off');
    current = j;
    if (isJoker(j)) jokerSeen();
    slots[j].el.classList.add('is-lifted');
    fillViewer(j);
    markRead(j);
    fitViewerCard();
    els.vStatus.textContent = fill(L.cardLabel, { n: j + 1, total }) + ': ' + (cards[j].alt || cardTitle(j));
    await imagesReady([els.vImg], 800);
    if (token !== navToken || !viewing) return;

    els.vCard.getAnimations().forEach((a) => a.cancel());
    await animate(els.vCard, [
      { transform: swing(delta * dist), opacity: 0 },
      { transform: 'none', opacity: 1 }
    ], { duration: 260, easing: EASE_OUT });
    if (token === navToken && viewing && !closing) busy = false;
  }

  // a little nudge when you try to go past the first or last card
  function bump(delta) {
    if (busy) return;
    animate(els.vCard, [
      { transform: 'none' },
      { transform: 'translateX(' + (delta * 14) + 'px)' },
      { transform: 'none' }
    ], { duration: 260, easing: 'ease-out' });
  }

  function snapBack(dx) {
    els.vCard.style.transform = '';
    animate(els.vCard, [
      { transform: 'translateX(' + dx + 'px) rotate(' + (dx * 0.015) + 'deg)' },
      { transform: 'none' }
    ], { duration: 220, easing: EASE_OUT });
  }

  els.prev.addEventListener('click', () => go(-1));
  els.next.addEventListener('click', () => go(1));
  els.close.addEventListener('click', closeViewer);

  els.viewer.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); go(1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); }
    else if (e.key === 'Escape') { e.preventDefault(); closeViewer(); }
  });

  // Esc through the browser's own dialog handling
  els.viewer.addEventListener('cancel', (e) => { e.preventDefault(); closeViewer(); });
  els.viewer.addEventListener('close', finishClose);

  /* ---------- 7. Click outside to close, swipe to change cards ---------- */

  let drag = null;
  let swallowClick = false;

  function isZoomed() {
    return !!(window.visualViewport && window.visualViewport.scale > 1.02);
  }

  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', () => {
      els.viewer.classList.toggle('is-zoomed', isZoomed());
    });
  }

  els.viewer.addEventListener('click', (e) => {
    if (swallowClick) { swallowClick = false; e.preventDefault(); return; }
    if (e.target.closest('.viewer-card, button')) return;
    closeViewer();
  });

  els.viewer.addEventListener('pointerdown', (e) => {
    swallowClick = false;
    if (e.pointerType === 'mouse' || !e.isPrimary || busy || closing || isZoomed()) return;
    if (e.target.closest('button')) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, active: false };
  });

  els.viewer.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (!drag.active) {
      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.2) drag.active = true;
      else if (Math.abs(dy) > 16) { drag = null; return; }
      else return;
    }
    const atEnd = (dx > 0 && current === 0) || (dx < 0 && current === total - 1);
    drag.dx = atEnd ? dx * 0.3 : dx;
    els.vCard.style.transform = 'translateX(' + drag.dx + 'px) rotate(' + (drag.dx * 0.015) + 'deg)';
  });

  function endDrag(e, cancelled) {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    drag = null;
    if (!d.active) return;
    swallowClick = true;
    const dx = e.clientX - d.x;
    const dir = dx < 0 ? 1 : -1;
    const target = current + dir;
    if (!cancelled && Math.abs(dx) > 56 && target >= 0 && target < total) go(dir, d.dx);
    else snapBack(d.dx);
  }

  els.viewer.addEventListener('pointerup', (e) => endDrag(e, false));
  els.viewer.addEventListener('pointercancel', (e) => endDrag(e, true));

  /* ---------- 8. Keep everything sized to the window ---------- */

  let frame = 0;
  window.addEventListener('resize', () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      layoutSpread();
      if (viewing && !closing) fitViewerCard();
    });
  });

  // fonts change the header height, which changes how much room the cards get
  if (document.fonts) {
    if (document.fonts.ready) document.fonts.ready.then(layoutSpread);
    if (document.fonts.addEventListener) {
      document.fonts.addEventListener('loadingdone', () => {
        layoutSpread();
        if (viewing && !closing) fitViewerCard();
        room('refresh');
      });
    }
  }
})();
