/* Ambience for "Inside the Mind of Ryohei Arisu"

   1. Sound, made in code with the browser's Web Audio API (no sound files).
      It is ON when the page opens (soundStartsOn in index.html), but browsers
      only allow sound after the visitor clicks, taps or presses a key, so it
      starts at that first click. The speaker button in the top corner turns it
      on and off, and the page remembers that choice on that computer.
   2. Floating dust and embers, drawn on their own layer BEHIND the box and the
      cards, so they never sit on top of your card designs.

   Either one can be switched off in the edit box at the top of index.html
   (sound: false, floatingDust: false). You shouldn't need to edit this file. */

(function () {
  'use strict';

  const site = (typeof SITE !== 'undefined' && SITE) ? SITE : {};
  const labels = Object.assign({ sound: 'Sound' }, site.labels || {});
  const root = document.documentElement;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const rand = (a, b) => a + Math.random() * (b - a);

  /* ================================================================ 1. Sound */

  const button = document.getElementById('sound');
  const AC = window.AudioContext || window.webkitAudioContext;
  let ac = null, master = null, fx = null, bed = null, buzzGain = null;
  let whiteBuf = null, brownBuf = null, tickTimer = 0;
  let wanted = false;        // sound should be on (by default, or the visitor turned it on)
  let tryingSince = 0;       // when the sound last tried to start
  const remember = (v) => { try { localStorage.setItem('arisu-sound', v ? 'on' : 'off'); } catch (e) { /* private window */ } };
  // 'on', 'off', or null if this visitor never pressed the button
  const recalled = () => { try { const v = localStorage.getItem('arisu-sound'); return v === 'on' || v === 'off' ? v : null; } catch (e) { return null; } };

  if (button && (site.sound === false || !AC)) button.hidden = true;
  const soundAllowed = button && !button.hidden;

  function noiseBuffer(seconds, brown) {
    const len = Math.floor(ac.sampleRate * seconds);
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (brown) { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w;
    }
    return buf;
  }

  // a burst of filtered noise: clicks, flicks, whooshes, cardboard
  function noise(at, o) {
    const src = ac.createBufferSource();
    src.buffer = o.brown ? brownBuf : whiteBuf;
    const f = ac.createBiquadFilter();
    f.type = o.type || 'bandpass';
    f.frequency.setValueAtTime(o.freq, at);
    if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, at + (o.attack || 0.002) + o.decay);
    f.Q.value = o.q || 1;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(o.gain, at + (o.attack || 0.002));
    g.gain.exponentialRampToValueAtTime(0.0001, at + (o.attack || 0.002) + o.decay);
    src.connect(f).connect(g).connect(o.out || fx);
    src.start(at, Math.random() * 1.5);
    src.stop(at + (o.attack || 0.002) + o.decay + 0.05);
  }

  // a short pitched sound: knocks and thumps
  function tone(at, o) {
    const osc = ac.createOscillator();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.freq, at);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, at + o.decay);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(o.gain, at + (o.attack || 0.003));
    g.gain.exponentialRampToValueAtTime(0.0001, at + (o.attack || 0.003) + o.decay);
    osc.connect(g).connect(o.out || fx);
    osc.start(at);
    osc.stop(at + (o.attack || 0.003) + o.decay + 0.05);
  }

  // the background: a low room rumble, a dark drone, the lamp's buzz and a slow clock
  function buildBed() {
    bed = ac.createGain();
    bed.gain.value = 0.0001;   // fades in when the sound starts
    bed.connect(master);

    const rumble = ac.createBufferSource();
    rumble.buffer = brownBuf;
    rumble.loop = true;
    const lp = ac.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 200;
    const rg = ac.createGain();
    rg.gain.value = 0.32;
    rumble.connect(lp).connect(rg).connect(bed);
    rumble.start();
    const lfo = ac.createOscillator();
    lfo.frequency.value = 0.06;
    const lfoDepth = ac.createGain();
    lfoDepth.gain.value = 80;
    lfo.connect(lfoDepth).connect(lp.frequency);
    lfo.start();

    // two notes a hair apart (they slowly beat against each other) and a tritone above
    [[55, 0.05, 'triangle'], [55.6, 0.05, 'triangle'], [77.8, 0.016, 'sine']].forEach(([f, v, type]) => {
      const o = ac.createOscillator();
      o.type = type;
      o.frequency.value = f;
      const g = ac.createGain();
      g.gain.value = v;
      o.connect(g).connect(bed);
      o.start();
    });

    // the hanging lamp hums at 120 Hz, like a cheap light on Canadian 60 Hz power
    const buzz = ac.createOscillator();
    buzz.type = 'sawtooth';
    buzz.frequency.value = 120;
    const bp = ac.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 360;
    bp.Q.value = 3;
    buzzGain = ac.createGain();
    buzzGain.gain.value = 0.03;
    buzz.connect(bp).connect(buzzGain).connect(bed);
    buzz.start();

    // tick... tock...
    let next = ac.currentTime + 0.6, tock = false;
    tickTimer = setInterval(() => {
      if (!ac || ac.state !== 'running') return;
      if (next < ac.currentTime) next = ac.currentTime + 0.05;
      while (next < ac.currentTime + 0.5) {
        noise(next, { freq: tock ? 2300 : 2900, q: 7, decay: 0.025, gain: 0.12, out: bed });
        tone(next, { freq: tock ? 950 : 1150, decay: 0.02, gain: 0.025, out: bed });
        tock = !tock;
        next += 1;
      }
    }, 200);
  }

  function startAudio() {
    if (ac) return true;
    try { ac = new AC(); } catch (e) { return false; }
    const limiter = ac.createDynamicsCompressor();
    limiter.threshold.value = -12;
    limiter.ratio.value = 6;
    master = ac.createGain();
    master.gain.value = 0.0001;
    master.connect(limiter).connect(ac.destination);
    fx = ac.createGain();
    fx.gain.value = 1;
    fx.connect(master);
    whiteBuf = noiseBuffer(2, false);
    brownBuf = noiseBuffer(4, true);
    buildBed();
    return true;
  }

  function fadeTo(level, seconds) {
    const now = ac.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setValueAtTime(Math.max(0.0001, master.gain.value), now);
    master.gain.exponentialRampToValueAtTime(Math.max(0.0001, level), now + seconds);
  }

  // card sounds come in right away; the background hum fades in under them
  function fadeIn() {
    const now = ac.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setValueAtTime(Math.max(0.0001, master.gain.value), now);
    master.gain.linearRampToValueAtTime(0.8, now + 0.06);
    bed.gain.cancelScheduledValues(now);
    bed.gain.setValueAtTime(Math.max(0.0001, bed.gain.value), now);
    bed.gain.exponentialRampToValueAtTime(0.35, now + 1.8);
  }

  // byVisitor: the speaker button was pressed, so remember the choice
  function setSound(on, byVisitor) {
    wanted = on;
    if (button) button.setAttribute('aria-pressed', on ? 'true' : 'false');
    if (byVisitor) remember(on);
    if (on) {
      if (!startAudio()) return;
      if (document.hidden) return;
      if (ac.state !== 'running') {
        tryingSince = performance.now();
        ac.resume().catch(() => {});
      }
      fadeIn();
    } else if (ac) {
      fadeTo(0.0001, 0.25);
      bed.gain.setTargetAtTime(0.0001, ac.currentTime + 0.25, 0.02);
      setTimeout(() => { if (!wanted && ac) ac.suspend(); }, 300);
    }
  }

  const playing = () => wanted && ac && ac.state === 'running';
  // also true for a moment while the sound is starting, so the very first card sound isn't lost
  const ready = () => wanted && ac && !document.hidden &&
    (ac.state === 'running' || (ac.state === 'suspended' && performance.now() - tryingSince < 600));

  // the sounds the page asks for (script.js calls window.Ambience.play)
  const SOUNDS = {
    // the lid opens: a cardboard creak, a scrape, a soft thump
    lid(at) {
      const creak = ac.createOscillator();
      creak.type = 'sawtooth';
      creak.frequency.setValueAtTime(14, at);
      creak.frequency.linearRampToValueAtTime(34, at + 0.32);
      const hp = ac.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.value = 1100;
      hp.Q.value = 2.5;
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(0.16, at + 0.06);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.38);
      creak.connect(hp).connect(g).connect(fx);
      creak.start(at);
      creak.stop(at + 0.42);
      noise(at + 0.05, { freq: 1600, q: 1.2, attack: 0.03, decay: 0.2, gain: 0.08 });
      noise(at + 0.36, { freq: 600, q: 0.8, decay: 0.12, gain: 0.18 });
      tone(at + 0.36, { freq: 130, to: 70, decay: 0.12, gain: 0.16 });
    },
    // the deck slides out of the box
    slide(at) {
      noise(at, { freq: 1300, to: 3400, q: 1.4, attack: 0.05, decay: 0.32, gain: 0.16 });
    },
    // cards leave the deck one after another, and land on the felt
    deal(at, o) {
      for (let i = 0; i < o.count; i++) {
        const t = at + i * o.gap;
        noise(t, { type: 'highpass', freq: rand(2400, 3200), decay: 0.035, gain: 0.2 });
        noise(t + o.land, { freq: rand(700, 900), q: 0.9, decay: 0.05, gain: 0.07 });
      }
    },
    flip(at, o) {
      for (let i = 0; i < o.count; i++) noise(at + i * o.gap + 0.12, { type: 'highpass', freq: rand(3000, 4200), decay: 0.03, gain: 0.09 });
    },
    gather(at, o) {
      for (let i = 0; i < o.count; i++) noise(at + i * o.gap + 0.3, { freq: rand(1800, 2600), q: 1.2, decay: 0.04, gain: 0.13 });
    },
    // the lid shuts
    shut(at) {
      noise(at, { freq: 500, q: 0.8, decay: 0.1, gain: 0.2 });
      tone(at, { freq: 120, to: 60, decay: 0.12, gain: 0.2 });
    },
    // a card comes up to read, goes back, or the next one slides in
    open(at) { noise(at, { freq: 450, to: 1900, q: 0.9, attack: 0.07, decay: 0.28, gain: 0.09 }); },
    close(at) { noise(at, { freq: 1700, to: 420, q: 0.9, attack: 0.04, decay: 0.3, gain: 0.08 }); },
    turn(at) { noise(at, { type: 'highpass', freq: 2200, to: 3600, decay: 0.09, gain: 0.12 }); },
    // the Joker card: a low, sour swell
    joker(at) {
      const lp = ac.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(160, at);
      lp.frequency.exponentialRampToValueAtTime(1300, at + 0.9);
      lp.frequency.exponentialRampToValueAtTime(180, at + 4);
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(0.13, at + 0.9);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 4.2);
      lp.connect(g).connect(fx);
      [41.2, 43.65, 58.27, 61.74].forEach((f) => {
        const o = ac.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = f;
        o.detune.value = rand(-8, 8);
        o.connect(lp);
        o.start(at);
        o.stop(at + 4.3);
      });
      [1318.5, 1396.9].forEach((f) => tone(at + 0.3, { freq: f, attack: 0.8, decay: 2.4, gain: 0.012 }));
      noise(at, { brown: true, type: 'lowpass', freq: 300, to: 2500, attack: 0.85, decay: 0.25, gain: 0.25 });
    }
  };

  function play(name, options) {
    if (!ready() || !SOUNDS[name]) return;
    const o = options || {};
    SOUNDS[name](ac.currentTime + 0.01 + (o.delay || 0), o);
  }

  // the joker's claws on the table
  document.addEventListener('room:tap', (e) => {
    if (!playing()) return;
    const at = ac.currentTime + 0.005, loud = e.detail && e.detail.impatient ? 1.4 : 1;
    noise(at, { freq: rand(3600, 4600), q: 3, attack: 0.001, decay: 0.018, gain: 0.12 * loud });
    tone(at, { freq: 230 + (e.detail ? e.detail.finger : 0) * 14, to: 170, decay: 0.05, gain: 0.07 * loud });
  });

  // the lamp's buzz cuts out and crackles when it flickers
  document.addEventListener('room:lamp', (e) => {
    if (!playing()) return;
    const level = e.detail ? e.detail.level : 1, now = ac.currentTime;
    buzzGain.gain.setTargetAtTime(0.03 * level, now, 0.015);
    for (let i = 0; i < 3; i++) noise(now + i * rand(0.01, 0.04), { type: 'highpass', freq: 2800, decay: rand(0.01, 0.04), gain: 0.06 });
  });

  if (soundAllowed) {
    button.setAttribute('aria-label', labels.sound);
    // the button shows what the visitor will get: on, unless they turned it off before
    const choice = recalled();
    wanted = choice ? choice === 'on' : site.soundStartsOn !== false;
    button.setAttribute('aria-pressed', wanted ? 'true' : 'false');
    button.addEventListener('click', () => setSound(!wanted, true));

    // Browsers block sound until the visitor clicks, taps or presses a key, so the
    // sound starts at the first one. (Phones only count the END of a tap, hence the
    // list of events, and it keeps listening until the sound is really running.)
    const STARTERS = ['pointerdown', 'pointerup', 'touchend', 'keydown', 'click'];
    const stopListening = () => STARTERS.forEach((n) => window.removeEventListener(n, kick, true));
    function kick(e) {
      if (button.contains(e.target)) return;   // the button handles its own clicks
      if (!wanted) { stopListening(); return; }
      if (ac && ac.state === 'running') { stopListening(); return; }
      setSound(true, false);
      if (ac && ac.state === 'running') stopListening();
      else if (ac) ac.resume().then(() => { if (ac.state === 'running') stopListening(); }).catch(() => {});
    }
    if (wanted) STARTERS.forEach((n) => window.addEventListener(n, kick, true));
    document.addEventListener('visibilitychange', () => {
      if (!ac) return;
      if (document.hidden) ac.suspend();
      else if (wanted) ac.resume().then(() => fadeTo(0.8, 0.6)).catch(() => {});
    });
  }

  window.Ambience = { play };

  /* ================================================================ 2. Floating dust */

  const canvas = document.getElementById('dust');
  const ctx = canvas && canvas.getContext ? canvas.getContext('2d') : null;
  if (!ctx || site.floatingDust === false) {
    if (canvas) canvas.hidden = true;
    return;
  }

  const PIXEL = 3;                // CSS pixels per dust pixel, to match the room's chunky pixels
  let W = 0, H = 0, specks = [], lampLevel = 1, lampShown = 1, mx = 0, my = 0, last = 0;

  function makeSpeck(anywhere) {
    const ember = Math.random() < 0.2;
    const z = Math.random();     // 0 = far away, 1 = close to you
    return {
      x: Math.random() * W,
      y: anywhere ? Math.random() * H : (ember ? H + 4 : Math.random() * H),
      z,
      ember,
      size: z > 0.72 ? 2 : 1,
      vx: rand(-0.6, 0.6) * (0.4 + z),
      vy: ember ? -rand(1.2, 2.6) * (0.5 + z) : rand(-0.35, 0.45) * (0.4 + z),
      phase: Math.random() * 6.28,
      alpha: ember ? rand(0.6, 1) : rand(0.32, 0.75)
    };
  }

  function resize() {
    const w = Math.ceil(window.innerWidth / PIXEL), h = Math.ceil(window.innerHeight / PIXEL);
    if (w === W && h === H) return;
    const sx = W ? w / W : 1, sy = H ? h / H : 1;
    W = w; H = h;
    canvas.width = W;
    canvas.height = H;
    const want = Math.round(Math.min(90, Math.max(30, window.innerWidth * window.innerHeight / 16000)));
    specks.forEach((s) => { s.x *= sx; s.y *= sy; });
    while (specks.length < want) specks.push(makeSpeck(true));
    specks.length = want;
  }

  window.addEventListener('pointermove', (e) => {
    mx = e.clientX / window.innerWidth - 0.5;
    my = e.clientY / window.innerHeight - 0.5;
  }, { passive: true });
  document.addEventListener('room:lamp', (e) => { lampLevel = e.detail ? e.detail.level : 1; });

  function draw(now) {
    requestAnimationFrame(draw);
    if (document.hidden || reduceMotion.matches) return;
    const gap = root.classList.contains('is-reading') ? 1000 / 15 : 1000 / 30;
    if (now - last < gap) return;
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    lampShown += (lampLevel - lampShown) * 0.6;
    const t = now / 1000;
    ctx.clearRect(0, 0, W, H);
    for (let i = 0; i < specks.length; i++) {
      const s = specks[i];
      s.x += (s.vx + Math.sin(t * 0.6 + s.phase) * 0.5) * dt * 3;
      s.y += (s.vy + Math.cos(t * 0.45 + s.phase) * 0.3) * dt * 3;
      if (s.x < -4) s.x += W + 8;
      if (s.x > W + 4) s.x -= W + 8;
      if (s.y < -4) { if (s.ember) Object.assign(s, makeSpeck(false)); else s.y += H + 8; }
      if (s.y > H + 4) s.y -= H + 8;
      // the closer ones shift more as the mouse moves, which gives a sense of depth
      const px = Math.round(s.x - mx * s.z * 10), py = Math.round(s.y - my * s.z * 6);
      if (s.ember) {
        const a = s.alpha * (0.6 + 0.4 * Math.sin(t * 5 + s.phase * 3));
        ctx.fillStyle = 'rgba(255, 60, 52, ' + (a * 0.3).toFixed(3) + ')';
        ctx.fillRect(px - 1, py - 1, s.size + 2, s.size + 2);
        ctx.fillStyle = 'rgba(255, 92, 70, ' + a.toFixed(3) + ')';
        ctx.fillRect(px, py, s.size, s.size);
      } else {
        // dust is lit by the lamp, so it fades when the lamp flickers
        const a = s.alpha * (0.25 + 0.75 * lampShown) * (0.75 + 0.25 * Math.sin(t * 1.3 + s.phase));
        if (s.size > 1) {
          // close ones are a little out of focus
          ctx.fillStyle = 'rgba(236, 220, 196, ' + (a * 0.22).toFixed(3) + ')';
          ctx.fillRect(px - 1, py - 1, s.size + 2, s.size + 2);
        }
        ctx.fillStyle = 'rgba(236, 220, 196, ' + a.toFixed(3) + ')';
        ctx.fillRect(px, py, s.size, s.size);
      }
    }
    canvas.classList.add('is-ready');
  }

  window.addEventListener('resize', resize);
  reduceMotion.addEventListener && reduceMotion.addEventListener('change', () => {
    canvas.classList.toggle('is-off', reduceMotion.matches);
  });
  canvas.classList.toggle('is-off', reduceMotion.matches);
  resize();
  requestAnimationFrame(draw);
})();
