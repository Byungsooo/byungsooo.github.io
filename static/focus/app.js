/* Quiet Hour: timer logic. Works fully offline (see sw.js). */
(function () {
  "use strict";

  var KEY = "quietHour.v1";
  var DEFAULT_SEC = 30 * 60;
  var MAX_SEC = 23 * 3600 + 59 * 60 + 59;
  var APP_TITLE = "Quiet Hour";

  var $ = function (id) { return document.getElementById(id); };
  var app = $("app"), panel = $("panel");
  var inH = $("inH"), inM = $("inM"), inS = $("inS");
  var primaryBtn = $("primaryBtn"), secondaryBtn = $("secondaryBtn");
  var confirmBox = $("confirm"), confirmYes = $("confirmYes"), confirmNo = $("confirmNo");
  var say = $("say"), live = $("live"), progressFill = $("progressFill");
  var soundBtn = $("soundBtn"), soundLabel = $("soundLabel"), fsBtn = $("fsBtn");
  var doneLine = $("doneLine"), doneAway = $("doneAway");
  var chips = Array.prototype.slice.call(document.querySelectorAll(".chip"));

  var START_LINES = [
    "Okay. Quiet mode.",
    "I'll keep watch.",
    "Clock duty. Very serious.",
    "See you on the other side."
  ];
  var PAUSE_LINES = ["Taking five. I'll hold your spot.", "Stretch. We'll wait."];
  var LASTMIN_LINE = "One more minute. Finish the sentence.";

  /* ---------------- state ---------------- */
  var S = {
    state: "setup",        // setup | running | paused | done
    setSec: DEFAULT_SEC,   // the time chosen in setup
    durationMs: DEFAULT_SEC * 1000,
    endAt: 0,              // wall-clock ms, while running
    remainingMs: 0,        // while paused
    muted: false,
    away: false
  };

  function load() {
    try {
      var d = JSON.parse(localStorage.getItem(KEY) || "{}");
      if (typeof d.setSec === "number" && d.setSec > 0 && d.setSec <= MAX_SEC) S.setSec = d.setSec;
      if (typeof d.muted === "boolean") S.muted = d.muted;
      if (d.state === "running" && d.endAt) {
        S.durationMs = d.durationMs; S.endAt = d.endAt; S.state = "running";
        if (Date.now() >= S.endAt) { S.state = "done"; S.away = true; }
      } else if (d.state === "paused" && d.remainingMs > 0) {
        S.durationMs = d.durationMs; S.remainingMs = d.remainingMs; S.state = "paused";
      } else if (d.state === "done") {
        S.durationMs = d.durationMs || S.setSec * 1000; S.state = "done"; S.away = !!d.away;
      }
    } catch (e) { /* private mode etc.: just use defaults */ }
  }
  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify({
        state: S.state, setSec: S.setSec, durationMs: S.durationMs,
        endAt: S.endAt, remainingMs: S.remainingMs, muted: S.muted, away: S.away
      }));
    } catch (e) {}
  }

  /* ---------------- helpers ---------------- */
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function split(sec) { return { h: Math.floor(sec / 3600), m: Math.floor(sec % 3600 / 60), s: sec % 60 }; }
  function fmt(sec) {
    var t = split(sec);
    return (t.h ? t.h + ":" + pad(t.m) : pad(t.m)) + ":" + pad(t.s);
  }
  function words(sec) {
    var t = split(sec), out = [];
    if (t.h) out.push(t.h + (t.h === 1 ? " hour" : " hours"));
    if (t.m) out.push(t.m + (t.m === 1 ? " minute" : " minutes"));
    if (t.s || !out.length) out.push(t.s + (t.s === 1 ? " second" : " seconds"));
    return out.join(" ");
  }
  function pick(list) { return list[Math.floor(Math.random() * list.length)]; }
  function remainingMs() {
    if (S.state === "running") return Math.max(0, S.endAt - Date.now());
    if (S.state === "paused") return S.remainingMs;
    return 0;
  }
  function announce(text) { live.textContent = ""; setTimeout(function () { live.textContent = text; }, 30); }

  var sayTimer = 0;
  function speak(text, fadeAfterMs) {
    clearTimeout(sayTimer);
    say.textContent = text;
    say.classList.remove("faded");
    if (fadeAfterMs) sayTimer = setTimeout(function () { say.classList.add("faded"); }, fadeAfterMs);
  }

  /* ---------------- drawing the clock ---------------- */
  var lastShown = -1;
  function showDigits(sec, hideZeroHours) {
    var t = split(sec);
    inH.value = pad(t.h); inM.value = pad(t.m); inS.value = pad(t.s);
    app.classList.toggle("hide-hours", !!hideZeroHours && t.h === 0);
  }

  function renderSetup() {
    showDigits(S.setSec, false);
    chips.forEach(function (c) {
      c.setAttribute("aria-pressed", String(Number(c.dataset.min) * 60 === S.setSec));
    });
    primaryBtn.disabled = S.setSec <= 0;
    document.title = APP_TITLE;
  }

  function renderRunning() {
    var ms = remainingMs();
    var sec = Math.ceil(ms / 1000);
    if (sec !== lastShown) {
      lastShown = sec;
      showDigits(sec, true);
      var pct = S.durationMs ? Math.max(0, Math.min(100, ms / S.durationMs * 100)) : 0;
      progressFill.style.strokeDasharray = pct.toFixed(2) + " 100";
      document.title = (S.state === "paused" ? "Paused " : "") + fmt(sec) + " · " + APP_TITLE;

      var lastMin = sec <= 60;
      if (lastMin && !app.classList.contains("lastmin") && S.state === "running") {
        if (S.durationMs > 90 * 1000) speak(LASTMIN_LINE, 6000);
        announce("One minute left.");
      } else if (sec === 300 && S.state === "running" && S.durationMs > 6 * 60 * 1000) {
        announce("Five minutes left.");
      }
      app.classList.toggle("lastmin", lastMin);
    }
  }

  function setButtons() {
    hideConfirm();
    secondaryBtn.hidden = false;
    switch (S.state) {
      case "setup":   primaryBtn.textContent = "Start";         secondaryBtn.textContent = "Reset"; break;
      case "running": primaryBtn.textContent = "Pause";         secondaryBtn.textContent = "Reset"; break;
      case "paused":  primaryBtn.textContent = "Keep going";    secondaryBtn.textContent = "Reset"; break;
      case "done":    primaryBtn.textContent = "Another round"; secondaryBtn.textContent = "Done for now"; break;
    }
    primaryBtn.disabled = S.state === "setup" && S.setSec <= 0;
  }

  function setState(next) {
    S.state = next;
    app.dataset.state = next;
    lastShown = -1;
    setButtons();
    var editable = next === "setup";
    [inH, inM, inS].forEach(function (el) {
      el.readOnly = !editable;
      el.tabIndex = editable ? 0 : -1;
    });
    if (next !== "running") app.classList.remove("calm");
    if (next === "setup") {
      app.classList.remove("lastmin", "hide-hours");
      renderSetup();
      speak("How long?");
    } else if (next === "running" || next === "paused") {
      renderRunning();
    } else if (next === "done") {
      app.classList.remove("lastmin");
      showDigits(0, true);
      doneLine.textContent = words(Math.round(S.durationMs / 1000)) + " of quiet, done.";
      doneAway.hidden = !S.away;
      document.title = "Done · " + APP_TITLE;
    }
    save();
  }

  /* ---------------- actions ---------------- */
  var tickId = 0, endTimer = 0;

  function startTicking() {
    stopTicking();
    tickId = setInterval(tick, 250);
    var ms = remainingMs();
    endTimer = setTimeout(tick, ms + 20);
  }
  function stopTicking() { clearInterval(tickId); clearTimeout(endTimer); tickId = endTimer = 0; }
  function tick() {
    if (S.state !== "running") return;
    if (Date.now() >= S.endAt) finish(false);
    else { renderRunning(); acornTick(); }
  }

  function start() {
    commitInputs();
    if (S.setSec <= 0) return;
    unlockAudio();
    S.durationMs = S.setSec * 1000;
    S.endAt = Date.now() + S.durationMs;
    S.away = false;
    var a = document.activeElement;
    if (a && a.classList && a.classList.contains("digit")) primaryBtn.focus();
    acornSegmentStart();
    setState("running");
    speak(pick(START_LINES), 4000);
    musicOnStart();
    announce("Started. " + words(S.setSec) + ".");
    startTicking();
    scheduleChime(S.durationMs);
    wakeLock(true);
    armCalm();
  }
  function pause() {
    S.remainingMs = Math.max(0, S.endAt - Date.now());
    creditFocus(Math.min(Date.now(), S.endAt));
    stopTicking(); cancelChime();
    setState("paused");
    speak(pick(PAUSE_LINES));
    announce("Paused.");
    wakeLock(false);
  }
  function resume() {
    unlockAudio();
    S.endAt = Date.now() + S.remainingMs;
    acornSegmentStart();
    setState("running");
    speak("Back to it.", 3000);
    announce("Resumed.");
    startTicking();
    scheduleChime(S.remainingMs);
    wakeLock(true);
    armCalm();
  }
  function reset() {
    if (S.state === "running") creditFocus(Math.min(Date.now(), S.endAt));
    stopTicking(); cancelChime(); wakeLock(false);
    S.away = false;
    setState("setup");
    announce("Reset.");
  }
  function finish(silent) {
    creditFocus(S.endAt);
    stopTicking();
    wakeLock(false);
    setState("done");
    if (typeof musicOnDone === "function") musicOnDone();
    if (!silent) {
      if (!chimeScheduled) playChime(0);
      chimeScheduled = false;
      cheer();
    }
    announce("Done. " + words(Math.round(S.durationMs / 1000)) + " of quiet.");
  }
  function again() {
    S.setSec = Math.round(S.durationMs / 1000) || S.setSec;
    start();
  }

  function cheer() {
    var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) return;
    app.classList.remove("cheer");
    void app.offsetWidth;
    app.classList.add("cheer");
    setTimeout(function () { app.classList.remove("cheer"); }, 3200);
  }

  function onPrimary() {
    if (S.state === "setup") start();
    else if (S.state === "running") pause();
    else if (S.state === "paused") resume();
    else if (S.state === "done") again();
  }
  function onSecondary() {
    if (S.state === "done") { S.away = false; setState("setup"); return; }
    if (S.state === "running" || S.state === "paused") {
      var elapsed = S.durationMs - remainingMs();
      if (elapsed > 60 * 1000) showConfirm(); else reset();
    }
  }
  function showConfirm() {
    secondaryBtn.hidden = true;
    confirmBox.hidden = false;
    confirmNo.focus();
  }
  function hideConfirm() {
    confirmBox.hidden = true;
    secondaryBtn.hidden = false;
  }

  primaryBtn.addEventListener("click", onPrimary);
  secondaryBtn.addEventListener("click", onSecondary);
  confirmYes.addEventListener("click", reset);
  confirmNo.addEventListener("click", function () { hideConfirm(); secondaryBtn.focus(); });

  /* ---------------- setting the time ---------------- */
  function clampSec(n) { return Math.max(0, Math.min(MAX_SEC, n)); }
  function setSetSec(n) {
    S.setSec = clampSec(n);
    renderSetup();
    save();
  }
  function readInputs() {
    var h = Math.min(23, parseInt(inH.value, 10) || 0);
    var m = Math.min(59, parseInt(inM.value, 10) || 0);
    var s = Math.min(59, parseInt(inS.value, 10) || 0);
    return h * 3600 + m * 60 + s;
  }
  function commitInputs() { if (S.state === "setup") setSetSec(readInputs()); }

  var UNIT = { h: 3600, m: 60, s: 1 };
  function step(unit, dir, big) {
    commitInputs();
    var amt = UNIT[unit] * (big ? 5 : 1) * dir;
    setSetSec(S.setSec + amt);
  }

  document.querySelectorAll(".step").forEach(function (b) {
    var hold = 0, rep = 0;
    function once() { step(b.dataset.unit, Number(b.dataset.dir), false); }
    function stop() { clearTimeout(hold); clearInterval(rep); }
    b.addEventListener("click", function (e) { if (e.detail === 0) once(); }); // keyboard activation
    b.addEventListener("pointerdown", function (e) {
      if (e.button !== 0) return;
      once();
      hold = setTimeout(function () { rep = setInterval(once, 90); }, 450);
    });
    ["pointerup", "pointerleave", "pointercancel"].forEach(function (ev) { b.addEventListener(ev, stop); });
  });

  [inH, inM, inS].forEach(function (el) {
    var unit = el === inH ? "h" : el === inM ? "m" : "s";
    el.addEventListener("focus", function () { if (S.state === "setup") setTimeout(function () { el.select(); }, 0); });
    el.addEventListener("input", function () {
      el.value = el.value.replace(/\D/g, "").slice(0, 2);
      chips.forEach(function (c) { c.setAttribute("aria-pressed", "false"); });
      primaryBtn.disabled = readInputs() <= 0;
    });
    el.addEventListener("blur", commitInputs);
    el.addEventListener("change", commitInputs);
    el.addEventListener("keydown", function (e) {
      if (S.state !== "setup") return;
      if (e.key === "ArrowUp" || e.key === "ArrowDown") {
        e.preventDefault();
        step(unit, e.key === "ArrowUp" ? 1 : -1, e.shiftKey);
        el.select();
      } else if (e.key === "Enter") {
        e.preventDefault();
        start();
      }
    });
  });

  chips.forEach(function (c) {
    c.addEventListener("click", function () { setSetSec(Number(c.dataset.min) * 60); });
  });

  /* ---------------- keyboard ---------------- */
  document.addEventListener("keydown", function (e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    var t = e.target, tag = t && t.tagName;
    var inField = tag === "INPUT" && !t.readOnly;
    if (inField) return;
    if (e.key === " " && tag !== "BUTTON") { e.preventDefault(); onPrimary(); }
    else if ((e.key === "r" || e.key === "R") && (S.state === "running" || S.state === "paused")) { onSecondary(); }
    else if (e.key === "f" || e.key === "F") { toggleFullscreen(); }
  });

  /* ---------------- calm controls while running ---------------- */
  var calmTimer = 0;
  function armCalm() {
    app.classList.remove("calm");
    clearTimeout(calmTimer);
    if (S.state === "running") calmTimer = setTimeout(function () { app.classList.add("calm"); }, 5000);
  }
  ["pointermove", "pointerdown", "keydown", "focusin"].forEach(function (ev) {
    document.addEventListener(ev, armCalm, { passive: true });
  });

  /* ---------------- sound: a soft bell made in the browser ---------------- */
  var AC = window.AudioContext || window.webkitAudioContext;
  var ctx = null, chimeNodes = [], chimeScheduled = false;

  function unlockAudio() {
    if (!AC) return;
    try {
      if (!ctx) ctx = new AC();
      if (ctx.state === "suspended") ctx.resume();
    } catch (e) { ctx = null; }
  }
  function bell(at, freq, vol) {
    var o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain();
    o1.type = "sine"; o1.frequency.value = freq;
    o2.type = "sine"; o2.frequency.value = freq * 2.01;
    var g2 = ctx.createGain(); g2.gain.value = 0.25;
    o1.connect(g); o2.connect(g2); g2.connect(g); g.connect(ctx.destination);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol, at + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 1.8);
    o1.start(at); o2.start(at); o1.stop(at + 1.9); o2.stop(at + 1.9);
    chimeNodes.push(o1, o2);
  }
  function playChime(delaySec) {
    if (S.muted || !ctx) return false;
    var t = ctx.currentTime + Math.max(0, delaySec) + 0.05;
    var notes = [784, 988, 1175];
    for (var r = 0; r < 2; r++) {
      notes.forEach(function (f, i) { bell(t + r * 1.9 + i * 0.28, f, 0.2); });
    }
    return true;
  }
  function scheduleChime(ms) {
    cancelChime();
    // Scheduling on the audio clock keeps the chime on time even if the tab is in the background.
    chimeScheduled = playChime(ms / 1000);
  }
  function cancelChime() {
    chimeNodes.forEach(function (n) { try { n.stop(0); } catch (e) {} try { n.disconnect(); } catch (e) {} });
    chimeNodes = []; chimeScheduled = false;
  }

  function renderSound() {
    soundBtn.setAttribute("aria-pressed", String(!S.muted));
    soundLabel.textContent = S.muted ? "Sound off" : "Sound on";
    soundBtn.title = S.muted ? "Sound is off" : "Sound is on (soft chime at the end)";
  }
  soundBtn.addEventListener("click", function () {
    S.muted = !S.muted;
    renderSound(); save();
    unlockAudio();
    if (S.state === "running") {
      if (S.muted) cancelChime(); else scheduleChime(remainingMs());
    }
  });

  /* ---------------- focus music ---------------- */
  var MUSIC_KEY = "quietHour.music.v1";
  var TRACKS = {
    lofi:   { file: "music/lofi.mp3",   name: "Rainy Cocoa" },
    piano:  { file: "music/piano.mp3",  name: "Meadow Piano" },
    guitar: { file: "music/guitar.mp3", name: "Picnic Guitar" },
    harp: { file: "music/harp.mp3", name: "Starlit Harp" },
    strings: { file: "music/strings.mp3", name: "Library Strings" },
    jazz: { file: "music/jazz.mp3", name: "Café Jazz" },
    ambient: { file: "music/ambient.mp3", name: "Cloud Drift" },
    flute: { file: "music/flute.mp3", name: "Forest Flute" },
    kalimba: { file: "music/kalimba.mp3", name: "Kalimba Garden" },
    celesta: { file: "music/celesta.mp3", name: "Snow Globe" },
    synth: { file: "music/synth.mp3", name: "Night Drive" },
    bamboo: { file: "music/bamboo.mp3", name: "Tea Garden" }
  };
  var musicBtn = $("musicBtn"), musicPop = $("musicPop"), musicClose = $("musicClose");
  var musicVol = $("musicVol"), musicNote = $("musicNote"), musicLabel = $("musicLabel");
  var trackBtns = Array.prototype.slice.call(document.querySelectorAll(".track"));
  var M = { track: "", vol: 60 };
  try { var md = JSON.parse(localStorage.getItem(MUSIC_KEY) || "{}"); if (md.track in TRACKS) M.track = md.track; if (typeof md.vol === "number") M.vol = md.vol; } catch (e) {}
  function saveMusic() { try { localStorage.setItem(MUSIC_KEY, JSON.stringify(M)); } catch (e) {} }

  var blobs = {};            // track -> object URL (fetched once, served offline by the service worker)
  var deck = [], cur = 0;   // two players that cross-fade into each other for a seamless loop
  var master = null, playing = false, fadingOut = 0, loopTimer = 0;
  var XFADE = 4;             // seconds

  function fetchTrack(id) {
    if (blobs[id]) return Promise.resolve(blobs[id]);
    return fetch(TRACKS[id].file).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.blob();
    }).then(function (b) { return (blobs[id] = URL.createObjectURL(b)); });
  }
  function setupDecks() {
    unlockAudio();
    if (deck.length || !ctx) return !!deck.length;
    master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination);
    for (var i = 0; i < 2; i++) {
      var a = new Audio(); a.preload = "auto"; a.crossOrigin = "anonymous";
      var g = ctx.createGain(); g.gain.value = 0;
      ctx.createMediaElementSource(a).connect(g); g.connect(master);
      deck.push({ el: a, gain: g });
    }
    return true;
  }
  function volTarget() { var v = M.vol / 100; return v * v * 0.9; }
  function ramp(param, to, sec) {
    var t = ctx.currentTime;
    param.cancelScheduledValues(t);
    param.setValueAtTime(param.value, t);
    param.linearRampToValueAtTime(to, t + Math.max(0.02, sec));
  }
  function scheduleLoop() {
    clearTimeout(loopTimer);
    var d = deck[cur], dur = d.el.duration;
    if (!playing || !isFinite(dur)) return;
    var wait = Math.max(0.5, dur - d.el.currentTime - XFADE);
    loopTimer = setTimeout(crossfade, wait * 1000);
  }
  function crossfade() {
    if (!playing) return;
    var now = deck[cur], nxt = deck[1 - cur];
    nxt.el.src = now.el.src; nxt.el.currentTime = 0;
    nxt.gain.gain.value = 0;
    var p = nxt.el.play(); if (p && p.catch) p.catch(function () {});
    ramp(nxt.gain.gain, 1, XFADE); ramp(now.gain.gain, 0, XFADE);
    setTimeout(function () { now.el.pause(); }, XFADE * 1000 + 200);
    cur = 1 - cur;
    scheduleLoop();
  }
  function startMusic(id) {
    if (!id || !setupDecks()) return;
    clearTimeout(fadingOut);
    var btn = trackBtns.filter(function (b) { return b.dataset.track === id; })[0];
    if (btn) btn.classList.add("loading");
    musicNote.textContent = blobs[id] ? "" : "Loading the music…";
    fetchTrack(id).then(function (url) {
      if (M.track !== id) return;
      deck.forEach(function (d) { d.el.pause(); d.gain.gain.value = 0; });
      var d = deck[cur];
      d.el.src = url; d.el.currentTime = 0;
      d.gain.gain.value = 1;
      var p = d.el.play();
      playing = true;
      ramp(master.gain, volTarget(), 1.5);
      if (p && p.catch) p.catch(function () { musicNote.textContent = "Tap the music box again to start the music."; playing = false; renderMusic(); });
      d.el.onloadedmetadata = scheduleLoop;
      if (d.el.readyState >= 1) scheduleLoop();
      musicNote.textContent = "";
      renderMusic();
    }).catch(function () {
      musicNote.textContent = "Couldn't load this one. It needs internet the first time.";
      if (M.track === id) { M.track = ""; saveMusic(); }
      renderMusic();
    }).then(function () { if (btn) btn.classList.remove("loading"); });
  }
  function stopMusic(fadeSec) {
    clearTimeout(loopTimer);
    if (!master || !playing) { playing = false; renderMusic(); return; }
    playing = false;
    ramp(master.gain, 0, fadeSec || 0.6);
    clearTimeout(fadingOut);
    fadingOut = setTimeout(function () { deck.forEach(function (d) { d.el.pause(); }); }, (fadeSec || 0.6) * 1000 + 100);
    renderMusic();
  }
  function chooseTrack(id) {
    M.track = id; saveMusic();
    if (id) startMusic(id); else stopMusic(0.8);
    renderMusic();
  }
  function renderMusic() {
    trackBtns.forEach(function (b) { b.setAttribute("aria-checked", String(b.dataset.track === M.track)); });
    musicBtn.classList.toggle("playing", playing);
    musicLabel.textContent = "Focus music: " + (M.track ? TRACKS[M.track].name + (playing ? ", playing" : "") : "off");
    musicVol.value = M.vol;
  }
  function openMusic() {
    musicPop.hidden = false; musicBtn.setAttribute("aria-expanded", "true");
    var sel = trackBtns.filter(function (b) { return b.getAttribute("aria-checked") === "true"; })[0] || trackBtns[0];
    sel.focus();
    // a paused choice from last time starts again on this tap
    if (M.track && !playing) startMusic(M.track);
  }
  function closeMusic(returnFocus) {
    musicPop.hidden = true; musicBtn.setAttribute("aria-expanded", "false");
    if (returnFocus) musicBtn.focus();
  }
  musicBtn.addEventListener("click", function (e) {
    e.stopPropagation();
    if (musicPop.hidden) openMusic(); else closeMusic(false);
  });
  musicClose.addEventListener("click", function () { closeMusic(true); });
  trackBtns.forEach(function (b, i) {
    b.addEventListener("click", function () { chooseTrack(b.dataset.track); });
    b.addEventListener("keydown", function (e) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        var n = trackBtns[(i + (e.key === "ArrowDown" ? 1 : trackBtns.length - 1)) % trackBtns.length];
        n.focus();
      }
    });
  });
  musicVol.addEventListener("input", function () {
    M.vol = Number(musicVol.value); saveMusic();
    if (master && playing) ramp(master.gain, volTarget(), 0.15);
  });
  musicPop.addEventListener("click", function (e) { e.stopPropagation(); });
  musicPop.addEventListener("keydown", function (e) { if (e.key === "Escape") { e.stopPropagation(); closeMusic(true); } });
  document.addEventListener("click", function () { if (!musicPop.hidden) closeMusic(false); });
  renderMusic();

  // Hooks used by the timer: start the chosen music with a round, fade it when the round ends.
  function musicOnStart() { if (M.track && !playing) startMusic(M.track); }
  function musicOnDone() { if (playing) stopMusic(3); }

  // Fetch every track once in the background, so the music works offline later.
  function warmMusicCache() {
    Object.keys(TRACKS).forEach(function (id, i) {
      setTimeout(function () { fetch(TRACKS[id].file).catch(function () {}); }, 4000 + i * 5000);
    });
  }
  if (navigator.onLine !== false) window.addEventListener("load", function () { setTimeout(warmMusicCache, 6000); });

  /* ---------------- fullscreen ---------------- */
  var fsOK = !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);
  if (!fsOK) app.classList.add("no-fs");
  function toggleFullscreen() {
    if (!fsOK) return;
    var el = document.documentElement;
    if (document.fullscreenElement || document.webkitFullscreenElement) {
      (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    } else {
      var p = (el.requestFullscreen || el.webkitRequestFullscreen).call(el);
      if (p && p.catch) p.catch(function () {});
    }
  }
  fsBtn.addEventListener("click", toggleFullscreen);

  /* ---------------- keep the screen awake while running ---------------- */
  var lock = null;
  function wakeLock(on) {
    if (!("wakeLock" in navigator)) return;
    if (on && !lock && document.visibilityState === "visible") {
      navigator.wakeLock.request("screen").then(function (l) {
        lock = l; l.addEventListener("release", function () { lock = null; });
      }).catch(function () {});
    } else if (!on && lock) {
      lock.release().catch(function () {}); lock = null;
    }
  }

  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible") {
      tick();
      if (S.state === "running") wakeLock(true);
    }
  });

  /* ---------------- tap a friend for a word of encouragement ---------------- */
  var LINES = window.QH_LINES || {};
  var palSay = $("palSay"), palSayText = $("palSayText");
  var BAG_KEY = "quietHour.lines.v1";
  var bags = {};
  try { bags = JSON.parse(localStorage.getItem(BAG_KEY) || "{}"); } catch (e) {}

  // Each friend works through all of its lines in a shuffled order before any repeat.
  function nextLine(who) {
    var list = LINES[who];
    if (!list || !list.length) return "";
    var bag = bags[who];
    if (!bag || !bag.order || bag.order.length !== list.length || bag.i >= bag.order.length) {
      var order = list.map(function (_, i) { return i; });
      for (var k = order.length - 1; k > 0; k--) {
        var r = Math.floor(Math.random() * (k + 1)), t = order[k]; order[k] = order[r]; order[r] = t;
      }
      if (bag && bag.last === order[0] && order.length > 1) { order.push(order.shift()); }
      bag = bags[who] = { order: order, i: 0 };
    }
    var idx = bag.order[bag.i++];
    bag.last = idx;
    try { localStorage.setItem(BAG_KEY, JSON.stringify(bags)); } catch (e) {}
    return list[idx];
  }

  var palTimer = 0;
  function showPalSay(img, text) {
    palSayText.textContent = text;
    palSay.classList.remove("show");
    var pr = panel.getBoundingClientRect(), ir = img.getBoundingClientRect();
    var bw = palSay.offsetWidth, bh = palSay.offsetHeight;
    var cx = ir.left + ir.width / 2 - pr.left;
    var left = Math.max(8, Math.min(pr.width - bw - 8, cx - bw / 2));
    var top = Math.max(8, ir.top - pr.top - bh - 14);
    palSay.style.left = left + "px";
    palSay.style.top = top + "px";
    palSay.style.setProperty("--tail", Math.max(18, Math.min(bw - 18, cx - left)) + "px");
    void palSay.offsetWidth;
    palSay.classList.add("show");
    clearTimeout(palTimer);
    palTimer = setTimeout(function () { palSay.classList.remove("show"); }, Math.max(4000, text.length * 75));
  }

  document.querySelectorAll(".pal").forEach(function (img) {
    img.addEventListener("click", function (e) {
      e.stopPropagation();
      var who = img.dataset.pal, text = nextLine(who);
      if (!text) return;
      img.classList.remove("tapped"); void img.offsetWidth; img.classList.add("tapped");
      setTimeout(function () { img.classList.remove("tapped"); }, 600);
      showPalSay(img, text);
      announce(img.getAttribute("aria-label").split(":")[0] + " says: " + text);
    });
  });
  panel.addEventListener("click", function (e) {
    if (!e.target.closest(".pal")) palSay.classList.remove("show");
  });

  /* ---------------- acorns: earned by focusing, spent in the shop ----------------
     Offline first. Every change is an event with its own id and the time it happened,
     saved on this device right away. When sync is on, events this device made are
     uploaded whenever there is internet (even weeks later) and events from the other
     devices are pulled down. The balance and coupons are always recomputed from the
     events, so merging two devices never loses or double-counts anything. */
  var OLD_KEY = "quietHour.acorns.v1";   // the wallet before sync; kept untouched as a backup
  var ACORN_KEY = "quietHour.wallet.v2";
  var SYNC_URL = (function () { try { return localStorage.getItem("quietHour.syncUrl") || ""; } catch (e) { return ""; } })() || "https://quiet-hour-sync.root-matter-worker.workers.dev";
  var ACORN_MS = 15 * 60 * 1000;          // one acorn for every 15 minutes of running timer
  var ITEMS = [
    { id: "lunch",   name: "Lunchbox Pick", desc: "You choose what goes in your lunchbox.", cost: 8,  img: "img/s-lunch.webp" },
    { id: "kitchen", name: "Kitchen Hour",  desc: "One free hour in the kitchen to cook or bake.", cost: 32, img: "img/s-kitchen.webp" },
    { id: "cash",    name: "$5 Cash",       desc: "Five real dollars, paid by a parent.", cost: 64, img: "img/s-cash.webp" }
  ];
  function itemById(id) { return ITEMS.filter(function (i) { return i.id === id; })[0] || { id: id, name: id, img: "img/acorn.webp", cost: 0 }; }
  var EARN_LINES = ["An acorn! Keep going.", "Fifteen minutes. One acorn.", "Acorn earned. Quietly proud.", "Another acorn for the pouch."];

  function newId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 9); }
  function blankStore() {
    return { v: 2, dev: newId(), events: [], pending: [], fam: "", cursor: 0, lastSync: 0, lastErr: "", bankMs: 0, totalMs: 0, creditedTo: 0 };
  }

  // One-time move from the first version: every acorn, coupon and the PIN become events.
  function migrateV1(st) {
    var d;
    try { d = JSON.parse(localStorage.getItem(OLD_KEY) || "null"); } catch (e) { d = null; }
    if (!d || typeof d !== "object") return st;
    var now = Date.now(), ev = [], seen = {};
    function add(e) { if (!seen[e.id]) { seen[e.id] = 1; e.d = st.dev; ev.push(e); } }
    (Array.isArray(d.log) ? d.log : []).forEach(function (e, i) {
      if (!e || typeof e.t !== "number") return;
      if (e.k === "earn") add({ id: "m1e" + e.t.toString(36) + "x" + i, t: e.t, k: "earn", n: e.n || 1 });
      else if (e.k === "buy" && e.c) add({ id: "m1b" + e.c, t: e.t, k: "buy", n: e.n, item: e.item, c: e.c });
      else if (e.k === "use" && e.c) add({ id: "m1u" + e.c, t: e.t, k: "use", item: e.item, c: e.c });
      else if (e.k === "refund" && e.c) add({ id: "m1r" + e.c, t: e.t, k: "refund", n: e.n, item: e.item, c: e.c });
    });
    (Array.isArray(d.coupons) ? d.coupons : []).forEach(function (c) {   // coupons whose log lines were trimmed
      if (!c || !c.id) return;
      add({ id: "m1b" + c.id, t: c.at || now, k: "buy", n: -(c.cost || 0), item: c.item, c: c.id });
      if (c.usedAt) add({ id: "m1u" + c.id, t: c.usedAt, k: "use", item: c.item, c: c.id });
    });
    if (d.pin && d.salt) add({ id: "m1p" + d.salt, t: now, k: "pin", pin: d.pin, salt: d.salt });
    st.events = ev;
    var bal = derive(st).bal, want = typeof d.bal === "number" ? d.bal : bal;
    var first = ev.reduce(function (m, e) { return Math.min(m, e.t); }, now);
    if (want !== bal) add({ id: "m1a" + now.toString(36), t: first - 1, k: "adjust", n: want - bal });   // keep the balance exactly
    st.pending = ev.map(function (e) { return e.id; });
    if (typeof d.bankMs === "number") st.bankMs = d.bankMs;
    if (typeof d.totalMs === "number") st.totalMs = d.totalMs;
    if (typeof d.creditedTo === "number") st.creditedTo = d.creditedTo;
    return st;
  }

  function readStore() {
    var st = null;
    try { st = JSON.parse(localStorage.getItem(ACORN_KEY) || "null"); } catch (e) { st = null; }
    if (!st || st.v !== 2 || !Array.isArray(st.events)) {
      st = migrateV1(blankStore());
      writeStore(st);
    }
    var b = blankStore();
    Object.keys(b).forEach(function (k) { if (st[k] === undefined || typeof st[k] !== typeof b[k]) st[k] = b[k]; });
    return st;
  }
  function writeStore(st) { try { localStorage.setItem(ACORN_KEY, JSON.stringify(st)); } catch (e) {} }

  // The whole wallet, computed from the events.
  function derive(st) {
    var evs = st.events.slice().sort(function (a, b) { return a.t - b.t || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0); });
    var w = { bal: 0, earned: 0, coupons: [], log: [], pin: "", salt: "", pinT: 0 };
    var cp = {}, gifts = {}, gone = {}, earns = [], paid = [];
    evs.forEach(function (e) {
      var n = e.n || 0, c = e.c && cp[e.c];
      if (e.k === "earn") { w.bal += n; w.earned += n; w.log.push(e); earns.push(e); }
      else if (e.k === "adjust") { w.bal += n; if (n) w.log.push(e); if (e.item === "gift" && e.c) paid.push(e); }
      else if (e.k === "gift" && e.c) {
        if (e.item === "cancel") { gone[e.c] = 1; if (gifts[e.c]) gifts[e.c].cancelled = true; }
        else if (!gifts[e.c]) gifts[e.c] = { id: e.c, kind: e.item === "now" ? "now" : "challenge", t: e.t, from: e.from || 0, until: e.until || 0,
          tiers: (e.tiers || []).slice().sort(function (a, b) { return a[0] - b[0]; }), n: n, msg: e.msg || "", cancelled: !!gone[e.c], paid: {}, got: 0, reached: [] };
      }
      else if (e.k === "buy") {
        if (cp[e.c]) return;
        cp[e.c] = { id: e.c, item: e.item, cost: -n, at: e.t, usedAt: 0, refunded: false };
        w.bal += n; w.log.push(e);
      } else if (e.k === "use") {
        if (!c || c.usedAt) return;
        if (c.refunded) { c.refunded = false; w.bal -= c.cost; w.log = w.log.filter(function (x) { return !(x.k === "refund" && x.c === e.c); }); }
        c.usedAt = e.t; w.log.push(e);   // a coupon used on one device beats a give-back on another
      } else if (e.k === "refund") {
        if (!c || c.usedAt || c.refunded) return;
        c.refunded = true; w.bal += c.cost; w.log.push(e);
      } else if (e.k === "pin") {
        if (e.t >= w.pinT) { w.pin = e.pin; w.salt = e.salt; w.pinT = e.t; }
      }
    });
    Object.keys(cp).forEach(function (k) { if (!cp[k].refunded) w.coupons.push(cp[k]); });
    // gifts: what's been paid, and how many acorns were earned inside each challenge's window
    paid.forEach(function (e) { var g = gifts[e.c], m = /-(\d+)$/.exec(e.id); if (g && m) g.paid[m[1]] = e.t; });
    w.gifts = gifts; w.giftList = Object.keys(gifts).map(function (k) { return gifts[k]; }).sort(function (a, b) { return a.t - b.t; });
    w.giftList.forEach(function (g) {
      if (g.kind !== "challenge") return;
      earns.forEach(function (e) {
        if (e.t < g.from || e.t > g.until) return;
        g.got += e.n || 0;
        g.tiers.forEach(function (tr, i) { if (!g.reached[i] && g.got >= tr[0]) g.reached[i] = e.t; });
      });
    });
    w.coupons.sort(function (a, b) { return a.at - b.at; });
    w.bankMs = st.bankMs; w.totalMs = st.totalMs; w.creditedTo = st.creditedTo;
    w.fam = st.fam; w.pending = st.pending.length; w.lastSync = st.lastSync; w.lastErr = st.lastErr;
    return w;
  }

  var ST = readStore();
  var W = derive(ST);
  function readWallet() { ST = readStore(); W = derive(ST); return W; }

  // Every change re-reads storage first, so two open tabs can't count the same minutes twice.
  function updateStore(fn) {
    ST = readStore();
    var r = fn(ST);
    writeStore(ST);
    W = derive(ST);
    renderAcorns();
    return r;
  }
  function addEvents(st, list) {
    list.forEach(function (e) { e.id = e.id || newId(); e.d = st.dev; st.events.push(e); st.pending.push(e.id); });
    syncSoon(1500);
  }
  if (navigator.storage && navigator.storage.persist) { try { navigator.storage.persist().catch(function () {}); } catch (e) {} }

  // The timer calls these. Only time while the timer is actually running counts.
  function acornSegmentStart() { updateStore(function (st) { st.creditedTo = Date.now(); }); }
  function creditFocus(upTo) {
    var got = updateStore(function (st) {
      if (!st.creditedTo) { st.creditedTo = upTo; return 0; }
      var d = Math.min(upTo - st.creditedTo, S.durationMs || 0);
      if (!(d > 0)) { if (upTo > st.creditedTo) st.creditedTo = upTo; return 0; }
      var from = st.creditedTo, n = 0, ev = [];
      st.creditedTo = upTo;
      st.totalMs += d;
      var need = ACORN_MS - st.bankMs;
      st.bankMs += d;
      while (st.bankMs >= ACORN_MS) {
        st.bankMs -= ACORN_MS; n++;
        ev.push({ t: Math.round(from + need), k: "earn", n: 1 });
        need += ACORN_MS;
      }
      if (ev.length) addEvents(st, ev);
      return n;
    });
    if (got) { acornEarned(got); payGifts(); }
  }
  function acornEarned(n, label) {
    if (label) { speak(label, 7000); announce(label + " " + W.bal + " acorns in all."); }
    else {
      if (S.state === "running") speak(pick(EARN_LINES), 4000);
      announce(n === 1 ? "You earned an acorn. " + W.bal + " in all." : "You earned " + n + " acorns. " + W.bal + " in all.");
    }
    var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
    acornBtn.classList.remove("bump"); void acornBtn.offsetWidth; acornBtn.classList.add("bump");
    if (!reduce) {
      var pr = panel.getBoundingClientRect(), br = acornBtn.getBoundingClientRect();
      acornFly.style.left = (br.left - pr.left + br.width / 2) + "px";
      acornFly.style.top = (br.bottom - pr.top + 6) + "px";
      acornFly.lastChild.textContent = "+" + n;
      acornFly.classList.remove("go"); void acornFly.offsetWidth; acornFly.classList.add("go");
    }
  }
  var lastCredit = 0;
  function acornTick() {
    var now = Date.now();
    if (now - lastCredit < 1000) return;
    lastCredit = now;
    creditFocus(Math.min(now, S.endAt));
  }

  /* ---- sync with the family's other devices ---- */
  var syncing = false, syncTimer = 0, retryMs = 0;
  var CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  function makeCode() {
    var a = new Uint8Array(20), s = "";
    crypto.getRandomValues(a);
    for (var i = 0; i < 20; i++) { s += CODE_CHARS[a[i] % 32]; if (i % 4 === 3 && i < 19) s += "-"; }
    return "QH-" + s;
  }
  function normCode(v) {
    var s = String(v || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (s.length === 22 && s.slice(0, 2) === "QH") s = s.slice(2);
    if (s.length !== 20 || /[^A-Z2-9]/.test(s)) return "";
    return "QH-" + s.match(/.{4}/g).join("-");
  }
  function api(path, code, body) {
    var ctl = window.AbortController ? new AbortController() : null;
    var to = setTimeout(function () { if (ctl) ctl.abort(); }, 20000);
    return fetch(SYNC_URL + path, {
      method: "POST", mode: "cors", cache: "no-store",
      headers: { "Authorization": "Bearer " + code, "Content-Type": "application/json" },
      body: JSON.stringify(body || {}), signal: ctl ? ctl.signal : undefined
    }).then(function (r) {
      clearTimeout(to);
      return r.json().catch(function () { return {}; }).then(function (j) { j._status = r.status; return j; });
    }, function (e) { clearTimeout(to); throw e; });
  }
  function syncSoon(ms) {
    clearTimeout(syncTimer);
    syncTimer = setTimeout(syncNow, ms || 0);
  }
  // Push what this device made, pull what it missed; repeat until both are caught up.
  function syncNow() {
    clearTimeout(syncTimer);
    var st = readStore();
    if (!st.fam || syncing) return Promise.resolve();
    syncing = true;
    var have = {};
    st.events.forEach(function (e) { have[e.id] = e; });
    var batch = st.pending.slice(0, 500).map(function (id) { return have[id]; }).filter(Boolean);
    var fam = st.fam;
    return api("/sync", fam, { events: batch, after: st.cursor }).then(function (r) {
      syncing = false;
      if (r._status === 404 || r._status === 401) {
        updateStore(function (s) { s.lastErr = "This family code isn't known to the sync server."; });
        return;
      }
      if (r._status !== 200) throw new Error("HTTP " + r._status);
      var again = false;
      updateStore(function (s) {
        if (s.fam !== fam) return;
        var sent = {};
        batch.forEach(function (e) { sent[e.id] = 1; });
        s.pending = s.pending.filter(function (id) { return !sent[id]; });
        var mine = {};
        s.events.forEach(function (e) { mine[e.id] = 1; });
        (r.events || []).forEach(function (e) { if (e && e.id && !mine[e.id]) { s.events.push(e); mine[e.id] = 1; } });
        if (typeof r.seq === "number") s.cursor = r.seq;
        s.lastSync = Date.now(); s.lastErr = "";
        again = r.more || s.pending.length > 0;
      });
      retryMs = 0;
      payGifts();
      if (again) syncSoon(50);
    }).catch(function () {
      syncing = false;
      // offline or the server is unreachable: keep everything, try again later
      updateStore(function (s) { s.lastErr = "offline"; });
      retryMs = Math.min(retryMs ? retryMs * 2 : 30000, 10 * 60000);
      syncSoon(retryMs);
    });
  }
  window.addEventListener("online", function () { retryMs = 0; syncSoon(500); });
  document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible") syncSoon(800); });
  setInterval(function () { if (document.visibilityState === "visible" && !syncing) syncNow(); }, 2 * 60000);

  function startFamily(done) {
    var code = makeCode();
    return api("/create", code, {}).then(function (r) {
      if (r._status !== 200) throw new Error("HTTP " + r._status);
      updateStore(function (s) { s.fam = code; s.cursor = 0; s.pending = s.events.map(function (e) { return e.id; }); s.lastErr = ""; });
      return syncNow().then(function () { done(null, code); });
    }).catch(function () { done("Couldn't reach the sync server. Connect to the internet and try again."); });
  }
  function joinFamily(code, keepMine, done) {
    // check the code first, without sending anything
    return api("/sync", code, { events: [], after: 0 }).then(function (r) {
      if (r._status === 404 || r._status === 401) return done("That code wasn't found. Check it and try again.");
      if (r._status !== 200) throw new Error("HTTP " + r._status);
      updateStore(function (s) {
        try { localStorage.setItem(ACORN_KEY + ".before-join", JSON.stringify(s)); } catch (e) {}
        if (!keepMine) { s.events = []; s.pending = []; }
        else s.pending = s.events.map(function (e) { return e.id; });
        s.fam = code; s.cursor = 0; s.lastErr = "";
      });
      return syncNow().then(function () { done(null); });
    }).catch(function () { done("Couldn't reach the sync server. Connect to the internet and try again."); });
  }
  function leaveFamily() { updateStore(function (s) { s.fam = ""; s.cursor = 0; s.lastErr = ""; }); }

  /* ---- shop UI ---- */
  var acornBtn = $("acornBtn"), acornCount = $("acornCount"), acornLabel = $("acornLabel"), acornFly = $("acornFly");
  var shopPop = $("shopPop"), shopClose = $("shopClose"), shopBal = $("shopBal"), shopBalWord = $("shopBalWord");
  var shopNext = $("shopNext"), naFill = $("naFill"), couponN = $("couponN");
  var pnShop = $("pnShop"), pnCoupons = $("pnCoupons"), pnHistory = $("pnHistory");
  var tabs = [$("tabShop"), $("tabCoupons"), $("tabHistory")], panels = [pnShop, pnCoupons, pnHistory];
  var tabIdx = 0, askBuy = "", useOpen = "", kidOk = {}, parentOk = {};

  function hrs(acorns) { var m = acorns * 15; return m % 60 ? (m / 60).toFixed(1).replace(/\.0$/, "") + " hr" : (m / 60) + " hr"; }
  function focusWords(ms) { var m = Math.floor(ms / 60000); return Math.floor(m / 60) + " hr " + (m % 60) + " min"; }
  function when(t) {
    var d = new Date(t), now = new Date();
    var time = d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    if (d.toDateString() === now.toDateString()) return "Today " + time;
    var y = new Date(now); y.setDate(now.getDate() - 1);
    if (d.toDateString() === y.toDateString()) return "Yesterday " + time;
    return d.toLocaleDateString([], { month: "short", day: "numeric" }) + ", " + time;
  }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function icon(src, cls) { var i = el("img", cls || "s-icon"); i.src = src; i.alt = ""; return i; }

  function renderAcorns() {
    var w = W, minsLeft = Math.ceil((ACORN_MS - w.bankMs) / 60000);
    acornCount.textContent = w.bal;
    acornLabel.textContent = "Acorns: " + w.bal + ". Open the shop.";
    acornBtn.style.setProperty("--p", (w.bankMs / ACORN_MS).toFixed(3));
    shopBal.textContent = w.bal;
    shopBalWord.textContent = w.bal === 1 ? "acorn" : "acorns";
    naFill.style.width = (w.bankMs / ACORN_MS * 100).toFixed(1) + "%";
    shopNext.textContent = "Next acorn in " + minsLeft + " min of focus. (1 acorn = 15 min)";
    var unused = w.coupons.filter(function (c) { return !c.usedAt; }).length;
    couponN.textContent = unused ? "(" + unused + ")" : "";
    if (!shopPop.hidden) renderPanel();
    renderGiftAir();
  }

  function renderPanel() {
    var p = panels[tabIdx];
    p.textContent = "";
    if (tabIdx === 0) renderShop(p); else if (tabIdx === 1) renderCoupons(p); else renderHistory(p);
    if (tabIdx === 2 && (syncUi || syncMsg)) { var sb = p.querySelector(".sync-box"); if (sb && sb.scrollIntoView) sb.scrollIntoView({ block: "nearest" }); }
  }

  function renderShop(p) {
    var ul = el("ul", "shop-list");
    ITEMS.forEach(function (it) {
      var li = el("li", "item");
      li.appendChild(icon(it.img));
      var tx = el("div", "s-text");
      tx.appendChild(el("span", "s-name", it.name));
      tx.appendChild(el("span", "s-desc", it.desc));
      var cost = el("span", "s-cost");
      cost.appendChild(icon("img/acorn.webp", "mini"));
      cost.appendChild(document.createTextNode(it.cost + " acorns · " + hrs(it.cost) + " of focus"));
      tx.appendChild(cost);
      var bar = el("span", "s-bar"); var fill = el("i"); fill.style.width = Math.min(100, W.bal / it.cost * 100) + "%"; bar.appendChild(fill);
      tx.appendChild(bar);
      li.appendChild(tx);
      var act = el("div", "s-act");
      if (askBuy === it.id) {
        act.appendChild(el("span", "s-ask", "Spend " + it.cost + "?"));
        var yes = el("button", "s-btn go", "Yes"); yes.type = "button";
        yes.addEventListener("click", function () { buy(it); });
        var no = el("button", "s-btn", "No"); no.type = "button";
        no.addEventListener("click", function () { askBuy = ""; renderPanel(); });
        act.appendChild(yes); act.appendChild(no);
      } else {
        var b = el("button", "s-btn go", W.bal >= it.cost ? "Get it" : (it.cost - W.bal) + " more");
        b.type = "button"; b.disabled = W.bal < it.cost;
        b.setAttribute("aria-label", W.bal >= it.cost ? "Get " + it.name + " for " + it.cost + " acorns" : it.name + ": " + (it.cost - W.bal) + " more acorns needed");
        b.addEventListener("click", function () { askBuy = it.id; renderPanel(); focusIn(".s-btn.go"); });
        act.appendChild(b);
      }
      li.appendChild(act);
      ul.appendChild(li);
    });
    p.appendChild(ul);
    p.appendChild(el("p", "s-foot", "A coupon goes to My coupons. To use it, you and a parent both tick it off."));
  }

  function buy(it) {
    var ok = updateStore(function (st) {
      if (derive(st).bal < it.cost) return false;
      addEvents(st, [{ t: Date.now(), k: "buy", n: -it.cost, item: it.id, c: newId() }]);
      return true;
    });
    askBuy = "";
    if (ok) { announce(it.name + " coupon added to My coupons."); selectTab(1); }
    else renderPanel();
  }

  function renderCoupons(p) {
    var list = W.coupons.slice().reverse();
    var open = list.filter(function (c) { return !c.usedAt; }), used = list.filter(function (c) { return c.usedAt; });
    if (!list.length) { p.appendChild(el("p", "empty", "No coupons yet. Pick one from the Shop when you have enough acorns.")); return; }
    var ul = el("ul", "shop-list");
    open.forEach(function (c) { ul.appendChild(couponCard(c)); });
    p.appendChild(ul);
    if (!open.length) p.appendChild(el("p", "empty", "No coupons waiting."));
    if (used.length) {
      p.appendChild(el("p", "sub-h", "Used"));
      var ul2 = el("ul", "shop-list used");
      used.slice(0, 30).forEach(function (c) {
        var it = itemById(c.item), li = el("li", "item done");
        li.appendChild(icon(it.img));
        var tx = el("div", "s-text");
        tx.appendChild(el("span", "s-name", it.name));
        tx.appendChild(el("span", "s-desc", "Used " + when(c.usedAt) + " · checked by you and a parent"));
        li.appendChild(tx);
        li.appendChild(el("span", "stamp", "USED"));
        ul2.appendChild(li);
      });
      p.appendChild(ul2);
    }
  }

  function couponCard(c) {
    var it = itemById(c.item), li = el("li", "item coupon");
    li.appendChild(icon(it.img));
    var tx = el("div", "s-text");
    tx.appendChild(el("span", "s-name", it.name));
    tx.appendChild(el("span", "s-desc", "Got it " + when(c.at)));
    li.appendChild(tx);
    var act = el("div", "s-act");
    if (useOpen !== c.id) {
      var u = el("button", "s-btn go", "Use it"); u.type = "button";
      u.addEventListener("click", function () { useOpen = c.id; kidOk[c.id] = false; parentOk[c.id] = false; renderPanel(); focusIn(".checks input"); });
      act.appendChild(u);
      li.appendChild(act);
      return li;
    }
    li.classList.add("open");
    var box = el("div", "checks");
    var k = checkRow("kid-" + c.id, "Me: I'm using this now.", kidOk[c.id]);
    k.input.addEventListener("change", function () { kidOk[c.id] = k.input.checked; renderPanel(); focusIn("#kid-" + c.id); });
    var pa = checkRow("par-" + c.id, "Parent: OK (PIN)", parentOk[c.id]);
    pa.input.addEventListener("click", function (e) {
      if (parentOk[c.id]) { parentOk[c.id] = false; renderPanel(); focusIn("#par-" + c.id); return; }
      e.preventDefault();
      askPin(function () { parentOk[c.id] = true; renderPanel(); focusIn("#par-" + c.id); }, function () { focusIn("#par-" + c.id); });
    });
    box.appendChild(k.row); box.appendChild(pa.row);
    var row = el("div", "check-act");
    var go = el("button", "s-btn go", "Use coupon"); go.type = "button";
    go.disabled = !(kidOk[c.id] && parentOk[c.id]);
    go.addEventListener("click", function () { useCoupon(c.id); });
    var back = el("button", "s-btn", "Give back"); back.type = "button";
    back.title = "Return it and get the acorns back";
    back.addEventListener("click", function () { if (back.dataset.sure) refund(c.id); else { back.dataset.sure = "1"; back.textContent = "Get " + c.cost + " back?"; } });
    var cancel = el("button", "s-btn", "Not now"); cancel.type = "button";
    cancel.addEventListener("click", function () { useOpen = ""; renderPanel(); });
    row.appendChild(go); row.appendChild(cancel); row.appendChild(back);
    box.appendChild(row);
    li.appendChild(box);
    return li;
  }
  function checkRow(id, label, on) {
    var row = el("label", "check"); row.htmlFor = id;
    var input = el("input"); input.type = "checkbox"; input.id = id; input.checked = !!on;
    row.appendChild(input); row.appendChild(el("span", "box")); row.appendChild(el("span", "", label));
    return { row: row, input: input };
  }
  function useCoupon(id) {
    if (!(kidOk[id] && parentOk[id])) return;
    var name = "";
    updateStore(function (st) {
      var c = derive(st).coupons.filter(function (x) { return x.id === id; })[0];
      if (!c || c.usedAt) return;
      name = itemById(c.item).name;
      addEvents(st, [{ t: Date.now(), k: "use", item: c.item, c: c.id }]);
    });
    useOpen = ""; delete kidOk[id]; delete parentOk[id];
    renderPanel();
    if (name) { announce(name + " used. Enjoy!"); speak("Enjoy your " + name + "!", 5000); }
  }
  function refund(id) {
    updateStore(function (st) {
      var c = derive(st).coupons.filter(function (x) { return x.id === id; })[0];
      if (!c || c.usedAt) return;
      addEvents(st, [{ t: Date.now(), k: "refund", n: c.cost, item: c.item, c: c.id }]);
    });
    useOpen = ""; renderPanel();
    announce("Coupon given back. Acorns returned.");
  }

  function renderHistory(p) {
    var sum = el("div", "h-sum");
    sum.appendChild(el("span", "", "All-time: " + W.earned + " acorns earned"));
    sum.appendChild(el("span", "", focusWords(W.totalMs) + " of focus"));
    p.appendChild(sum);
    if (!W.log.length) { p.appendChild(el("p", "empty", "Nothing yet. Start the timer: every 15 minutes grows an acorn.")); }
    var ul = el("ul", "h-list");
    var rows = W.log.slice().reverse(), shown = 0;
    for (var i = 0; i < rows.length && shown < 300; i++) {
      var e = rows[i], li = el("li", "h-row " + e.k), it = e.item ? itemById(e.item) : { img: "img/acorn.webp" };
      // Earnings close together are shown as one line ("+3 acorns").
      if (e.k === "earn") {
        var n = 1, first = e;
        while (i + 1 < rows.length && rows[i + 1].k === "earn" && first.t - rows[i + 1].t <= ACORN_MS + 120000 && new Date(rows[i + 1].t).toDateString() === new Date(e.t).toDateString()) { first = rows[++i]; n++; }
        li.appendChild(icon("img/acorn.webp", "mini"));
        li.appendChild(el("span", "h-what", "Earned by focusing" + (n > 1 ? " (" + focusWords(n * ACORN_MS).replace(/^0 hr /, "") + ")" : "")));
        li.appendChild(el("span", "h-n plus", "+" + n));
        li.appendChild(el("span", "h-t", n > 1 ? when(first.t).replace(/^(Today|Yesterday) /, "$1 ") + " – " + new Date(e.t).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : when(e.t)));
      } else {
        if (e.item === "gift") it = { img: "img/g-box.webp" };
        li.appendChild(icon(it.img, "mini"));
        var what = e.item === "gift" ? giftWhat(e) : e.k === "adjust" ? "Carried over" : e.k === "buy" ? "Got a " + it.name + " coupon" : e.k === "use" ? "Used " + it.name + " (you + parent)" : "Gave back " + it.name;
        li.appendChild(el("span", "h-what", what));
        li.appendChild(el("span", "h-n " + (e.n > 0 ? "plus" : e.n < 0 ? "minus" : "zero"), e.n > 0 ? "+" + e.n : e.n < 0 ? String(e.n).replace("-", "−") : "✓"));
        li.appendChild(el("span", "h-t", when(e.t)));
      }
      ul.appendChild(li); shown++;
    }
    p.appendChild(ul);
    var foot = el("div", "h-foot");
    var chg = el("button", "s-btn small", W.pin ? "Change parent PIN" : "Set parent PIN"); chg.type = "button";
    chg.addEventListener("click", changePin);
    foot.appendChild(chg);
    var gb = el("button", "s-btn small", "Gifts (parent)"); gb.type = "button";
    gb.addEventListener("click", function () { parentGifts(); });
    foot.appendChild(gb);
    p.appendChild(foot);
    p.appendChild(syncBox());
  }

  /* ---- the Sync box at the bottom of History ---- */
  var syncUi = "", syncMsg = "", shownCode = "", joinDraft = "", joinKeep = true;
  function ago(t) {
    var s = Math.round((Date.now() - t) / 1000);
    if (s < 60) return "just now";
    if (s < 3600) return Math.round(s / 60) + " min ago";
    if (s < 86400) return Math.round(s / 3600) + " hr ago";
    return when(t);
  }
  function syncStatus() {
    if (!W.fam) return "Off. Acorns are saved on this device only.";
    if (W.lastErr && W.lastErr !== "offline") return W.lastErr;
    if (W.pending) return (W.lastErr === "offline" ? "Offline: " : "Syncing: ") + W.pending + (W.pending === 1 ? " change" : " changes") + " waiting to upload.";
    if (!W.lastSync) return "Connecting…";
    return "On. Synced " + ago(W.lastSync) + (W.lastErr === "offline" ? " (offline now)" : "") + ".";
  }
  function sBtn(label, cls, fn) { var b = el("button", "s-btn small" + (cls ? " " + cls : ""), label); b.type = "button"; b.addEventListener("click", fn); return b; }
  function syncBox() {
    var box = el("div", "sync-box");
    var head = el("p", "sync-head");
    head.appendChild(el("b", "", "Sync between devices"));
    head.appendChild(el("span", "sync-status" + (W.fam && !W.pending && !W.lastErr ? " ok" : ""), syncStatus()));
    box.appendChild(head);
    var row = el("div", "sync-row");
    if (syncUi === "busy") {
      row.appendChild(el("span", "s-foot", "One moment…"));
    } else if (syncUi === "code") {
      box.appendChild(el("p", "s-foot", "Family code. Type it on the other device under Join with a code, or open the join link there. Keep it private: anyone with it can change the acorns."));
      var code = el("p", "sync-code", shownCode); box.appendChild(code);
      var link = location.origin + location.pathname + "#join=" + shownCode;
      row.appendChild(sBtn("Copy code", "go", function (e) { copyText(shownCode, e.target); }));
      row.appendChild(sBtn("Copy join link", "", function (e) { copyText(link, e.target); }));
      row.appendChild(sBtn("Done", "", function () { syncUi = ""; shownCode = ""; renderPanel(); }));
    } else if (syncUi === "join") {
      var lab = el("label", "sync-label", "Family code from the other device");
      var inp = el("input", "sync-input"); inp.type = "text"; inp.id = "joinCode"; inp.autocomplete = "off"; inp.spellcheck = false;
      inp.placeholder = "QH-XXXX-XXXX-XXXX-XXXX-XXXX"; inp.value = joinDraft;
      inp.addEventListener("input", function () { joinDraft = inp.value; });
      lab.htmlFor = "joinCode";
      box.appendChild(lab); box.appendChild(inp);
      var o1 = radioRow("keepMine", "Add this device's acorns to the shared wallet", joinKeep, function () { joinKeep = true; });
      var o2 = radioRow("keepMine", "Use the shared wallet only (drop this device's acorns)", !joinKeep, function () { joinKeep = false; });
      box.appendChild(o1); box.appendChild(o2);
      row.appendChild(sBtn("Join", "go", function () {
        var c = normCode(joinDraft);
        if (!c) { syncMsg = "That doesn't look like a family code (QH- and 20 letters or digits)."; renderPanel(); return; }
        syncUi = "busy"; syncMsg = ""; renderPanel();
        joinFamily(c, joinKeep, function (err) {
          syncUi = err ? "join" : ""; syncMsg = err || "Joined. This device now shares the family wallet.";
          if (!err) joinDraft = "";
          renderPanel();
        });
      }));
      row.appendChild(sBtn("Cancel", "", function () { syncUi = ""; syncMsg = ""; renderPanel(); }));
    } else if (!W.fam) {
      row.appendChild(sBtn("Turn on sync", "go", function () {
        askPin(function () {
          syncUi = "busy"; syncMsg = ""; renderPanel();
          startFamily(function (err, code) {
            if (err) { syncUi = ""; syncMsg = err; } else { syncUi = "code"; shownCode = code; syncMsg = ""; }
            renderPanel();
          });
        }, function () { focusIn(".sync-row .s-btn"); }, "A parent types the PIN to turn on sync.");
      }));
      row.appendChild(sBtn("Join with a code", "", function () { syncUi = "join"; syncMsg = ""; renderPanel(); focusIn("#joinCode"); }));
    } else {
      row.appendChild(sBtn("Sync now", "go", function () { retryMs = 0; syncNow().then(renderPanel); }));
      row.appendChild(sBtn("Show family code", "", function () {
        askPin(function () { syncUi = "code"; shownCode = readStore().fam; renderPanel(); }, function () {}, "A parent types the PIN to see the family code.");
      }));
      row.appendChild(sBtn("Stop syncing", "", function () {
        askPin(function () { leaveFamily(); syncMsg = "Sync is off on this device. Its acorns stay here."; renderPanel(); }, function () {}, "A parent types the PIN to stop syncing.");
      }));
    }
    box.appendChild(row);
    if (syncMsg) box.appendChild(el("p", "sync-msg", syncMsg));
    var hl = el("button", "s-btn small help-link", W.fam ? "How sync works" : "How to set up sync"); hl.type = "button";
    hl.addEventListener("click", function (e) { e.stopPropagation(); openHelp(W.fam ? "offline" : "sync"); });
    box.appendChild(hl);
    return box;
  }
  function radioRow(name, label, on, fn) {
    var row = el("label", "check radio");
    var input = el("input"); input.type = "radio"; input.name = name; input.checked = !!on;
    input.addEventListener("change", fn);
    row.appendChild(input); row.appendChild(el("span", "box")); row.appendChild(el("span", "", label));
    return row;
  }
  function copyText(text, btn) {
    var ok = function () { var t = btn.textContent; btn.textContent = "Copied!"; setTimeout(function () { btn.textContent = t; }, 1500); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(ok, function () {});
    else { var ta = el("textarea"); ta.value = text; document.body.appendChild(ta); ta.select(); try { document.execCommand("copy"); ok(); } catch (e) {} ta.remove(); }
  }
  // A join link (…/focus/#join=QH-…) opens the shop at History with the code filled in.
  function checkJoinLink() {
    var m = /[#&]join=([A-Za-z0-9-]+)/.exec(location.hash);
    if (!m) return;
    history.replaceState(null, "", location.pathname + location.search);
    joinDraft = m[1]; syncUi = readStore().fam ? "" : "join";
    if (readStore().fam) syncMsg = "This device already syncs. Stop syncing first to join another family.";
    tabIdx = 2; openShop();
  }

  function focusIn(sel) { setTimeout(function () { var x = shopPop.querySelector(sel); if (x) x.focus(); }, 0); }

  function selectTab(i, focus) {
    tabIdx = i; askBuy = ""; useOpen = "";
    tabs.forEach(function (t, j) {
      t.setAttribute("aria-selected", String(i === j)); t.tabIndex = i === j ? 0 : -1;
      panels[j].hidden = i !== j;
    });
    renderPanel();
    if (focus) tabs[i].focus();
  }
  tabs.forEach(function (t, i) {
    t.addEventListener("click", function () { selectTab(i); });
    t.addEventListener("keydown", function (e) {
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); selectTab((i + (e.key === "ArrowRight" ? 1 : 2)) % 3, true); }
    });
  });

  function openShop() {
    if (!musicPop.hidden) closeMusic(false);
    closeGift(false);
    W = readWallet();
    shopPop.hidden = false; acornBtn.setAttribute("aria-expanded", "true");
    selectTab(tabIdx);
    tabs[tabIdx].focus();
  }
  function closeShop(returnFocus) {
    hidePin(true);
    shopPop.hidden = true; acornBtn.setAttribute("aria-expanded", "false");
    askBuy = ""; useOpen = "";
    if (returnFocus) acornBtn.focus();
  }
  acornBtn.addEventListener("click", function (e) {
    e.stopPropagation();
    if (shopPop.hidden) openShop(); else closeShop(false);
  });
  musicBtn.addEventListener("click", function () { if (!shopPop.hidden) closeShop(false); });
  shopClose.addEventListener("click", function () { closeShop(true); });
  shopPop.addEventListener("click", function (e) { e.stopPropagation(); });
  shopPop.addEventListener("keydown", function (e) {
    if (e.key === "Escape") { e.stopPropagation(); if (!pinBox.hidden) hidePin(true); else closeShop(true); }
    e.stopPropagation(); // keep Space/R/F from driving the timer while the shop is open
  });
  document.addEventListener("click", function () { if (!shopPop.hidden) closeShop(false); });
  window.addEventListener("storage", function (e) { if (e.key === ACORN_KEY) { readWallet(); renderAcorns(); celebrateGifts(); } });

  /* ---- parent PIN (4 digits, stored hashed on this device) ---- */
  var pinBox = $("pinBox"), pinTitle = $("pinTitle"), pinSub = $("pinSub"), pinErr = $("pinErr");
  var pinDots = Array.prototype.slice.call(document.querySelectorAll("#pinDots i"));
  var pinBuf = "", pinFlow = null, pinFails = 0, pinLockUntil = 0;

  function hashPin(pin, salt) {
    var s = "quiet-hour|" + salt + "|" + pin;
    if (window.crypto && crypto.subtle && window.TextEncoder) {
      return crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)).then(function (b) {
        return Array.prototype.map.call(new Uint8Array(b), function (x) { return (x < 16 ? "0" : "") + x.toString(16); }).join("");
      });
    }
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return Promise.resolve("f" + h.toString(16));
  }
  function showPin(title, sub, onFour, onCancel) {
    pinFlow = { onFour: onFour, onCancel: onCancel };
    pinTitle.textContent = title; pinSub.textContent = sub || ""; pinErr.textContent = "";
    pinBuf = ""; drawDots();
    pinBox.hidden = false;
    setTimeout(function () { var b = pinBox.querySelector('[data-k="1"]'); if (b) b.focus(); }, 0);
  }
  function hidePin(cancelled) {
    if (pinBox.hidden) return;
    pinBox.hidden = true;
    var f = pinFlow; pinFlow = null;
    if (cancelled && f && f.onCancel) f.onCancel();
  }
  function drawDots() { pinDots.forEach(function (d, i) { d.classList.toggle("on", i < pinBuf.length); }); }
  function pinKey(k) {
    if (!pinFlow) return;
    if (k === "cancel") { hidePin(true); return; }
    if (k === "back") { pinBuf = pinBuf.slice(0, -1); drawDots(); return; }
    if (!/^\d$/.test(k) || pinBuf.length >= 4) return;
    pinBuf += k; drawDots();
    if (pinBuf.length === 4) { var v = pinBuf, f = pinFlow; setTimeout(function () { if (pinFlow === f) f.onFour(v); }, 120); }
  }
  function pinWrong(msg) {
    pinBuf = ""; drawDots(); pinErr.textContent = msg;
    pinBox.classList.remove("shake"); void pinBox.offsetWidth; pinBox.classList.add("shake");
  }
  pinBox.querySelectorAll("[data-k]").forEach(function (b) { b.addEventListener("click", function () { pinKey(b.dataset.k); }); });
  pinBox.addEventListener("keydown", function (e) {
    if (/^\d$/.test(e.key)) { e.preventDefault(); pinKey(e.key); }
    else if (e.key === "Backspace") { e.preventDefault(); pinKey("back"); }
  });

  function newPin(title, done, onCancel) {
    showPin(title, "Choose 4 digits your child doesn't know.", function (first) {
      showPin(title, "Type the same 4 digits again.", function (second) {
        if (second !== first) { pinWrong("Those didn't match. Start again."); setTimeout(function () { newPin(title, done, onCancel); }, 900); return; }
        var salt = newId();
        hashPin(first, salt).then(function (h) {
          updateStore(function (st) { addEvents(st, [{ t: Date.now(), k: "pin", pin: h, salt: salt }]); });
          hidePin(false);
          announce("Parent PIN saved.");
          done();
        });
      }, onCancel);
    }, onCancel);
  }
  function checkPin(title, sub, ok, onCancel) {
    showPin(title, sub, function (v) {
      if (Date.now() < pinLockUntil) { pinWrong("Too many tries. Wait a minute."); return; }
      var w = readWallet();
      hashPin(v, w.salt).then(function (h) {
        if (h === w.pin) { pinFails = 0; hidePin(false); ok(); }
        else {
          pinFails++;
          if (pinFails >= 5) { pinFails = 0; pinLockUntil = Date.now() + 60000; pinWrong("Too many tries. Wait a minute."); }
          else pinWrong("That's not it. Try again.");
        }
      });
    }, onCancel);
  }
  function askPin(ok, onCancel, sub) {
    if (!readWallet().pin) newPin("Set a parent PIN", ok, onCancel);
    else checkPin("Parent PIN", sub || "A parent types the PIN to OK this coupon.", ok, onCancel);
  }
  function changePin() {
    var back = function () { focusIn(".h-foot .s-btn"); };
    var after = function () { renderPanel(); back(); };
    if (!readWallet().pin) { newPin("Set a parent PIN", after, back); return; }
    checkPin("Change parent PIN", "First, the current PIN.", function () { newPin("New parent PIN", after, back); }, back);
  }

  /* ---------------- help guide ---------------- */
  var HELP = window.QH_HELP || [], HMARKS = window.QH_HELP_MARKS || {};
  var helpBtn = $("helpBtn"), helpPop = $("helpPop"), helpBody = $("helpBody"), helpTitle = $("helpTitle");
  var helpBack = $("helpBack"), helpClose = $("helpClose");
  var helpTopics = [];
  HELP.forEach(function (g) { g.topics.forEach(function (t) { t.group = g.group; helpTopics.push(t); }); });

  function renderHelpIndex() {
    helpTitle.textContent = "How it works"; helpBack.hidden = true;
    helpBody.textContent = "";
    HELP.forEach(function (g) {
      helpBody.appendChild(el("p", "help-group", g.group));
      var ul = el("ul", "help-topics");
      g.topics.forEach(function (t) {
        var li = el("li"), b = el("button", "help-topic"); b.type = "button";
        b.appendChild(icon(t.icon, "")); b.appendChild(el("span", "", t.title));
        b.addEventListener("click", function () { showHelpTopic(t.id); });
        li.appendChild(b); ul.appendChild(li);
      });
      helpBody.appendChild(ul);
    });
    helpBody.scrollTop = 0;
  }
  function showHelpTopic(id) {
    var i = helpTopics.map(function (t) { return t.id; }).indexOf(id);
    if (i < 0) { renderHelpIndex(); return; }
    var t = helpTopics[i];
    helpTitle.textContent = t.title; helpBack.hidden = false;
    helpBody.textContent = "";
    t.steps.forEach(function (st, si) {
      var sec = el("section", "help-step");
      if (t.steps.length > 1) sec.appendChild(el("h3", "", "Step " + (si + 1)));
      var info = HMARKS[st.shot] || { r: 1.6, m: [] };
      var fig = el("figure", "h-fig");
      var img = icon("img/help/" + st.shot + ".webp", "");
      img.width = 900; img.height = Math.round(900 / info.r); img.loading = "lazy";
      img.alt = st.marks.join(" ");
      fig.appendChild(img);
      info.m.forEach(function (m, k) {
        var mk = el("span", "h-mark");
        mk.style.left = m[0] + "%"; mk.style.top = m[1] + "%"; mk.style.width = m[2] + "%"; mk.style.height = m[3] + "%";
        mk.appendChild(el("span", "h-badge", String(k + 1)));
        fig.appendChild(mk);
      });
      sec.appendChild(fig);
      var ol = el("ol", "h-steps");
      st.marks.forEach(function (txt, k) {
        var li = el("li"); li.appendChild(el("span", "h-num", String(k + 1))); li.appendChild(el("span", "", txt)); ol.appendChild(li);
      });
      sec.appendChild(ol);
      if (st.text) sec.appendChild(el("p", "h-note", st.text));
      helpBody.appendChild(sec);
    });
    var nav = el("div", "help-nav");
    var prev = helpTopics[i - 1], next = helpTopics[i + 1];
    var pb = el("button", "s-btn small", prev ? "‹ " + prev.title : "‹ Topics"); pb.type = "button";
    pb.addEventListener("click", function () { if (prev) showHelpTopic(prev.id); else renderHelpIndex(); });
    nav.appendChild(pb);
    if (next) { var nb = el("button", "s-btn small go", next.title + " ›"); nb.type = "button"; nb.addEventListener("click", function () { showHelpTopic(next.id); }); nav.appendChild(nb); }
    helpBody.appendChild(nav);
    helpPop.scrollTop = 0;
    helpBack.focus();
  }
  function openHelp(topic) {
    if (!shopPop.hidden) closeShop(false);
    closeGift(false);
    if (!musicPop.hidden) closeMusic(false);
    helpPop.hidden = false; helpBtn.setAttribute("aria-expanded", "true");
    if (topic) showHelpTopic(topic); else { renderHelpIndex(); helpClose.focus(); }
  }
  function closeHelp(returnFocus) {
    helpPop.hidden = true; helpBtn.setAttribute("aria-expanded", "false");
    if (returnFocus) helpBtn.focus();
  }
  helpBtn.addEventListener("click", function (e) { e.stopPropagation(); if (helpPop.hidden) openHelp(); else closeHelp(false); });
  helpClose.addEventListener("click", function () { closeHelp(true); });
  helpBack.addEventListener("click", function () { renderHelpIndex(); helpClose.focus(); });
  helpPop.addEventListener("click", function (e) { e.stopPropagation(); });
  helpPop.addEventListener("keydown", function (e) { if (e.key === "Escape") closeHelp(true); e.stopPropagation(); });
  document.addEventListener("click", function () { if (!helpPop.hidden) closeHelp(false); });
  [acornBtn, musicBtn].forEach(function (b) { b.addEventListener("click", function () { if (!helpPop.hidden) closeHelp(false); }); });
  $("shopHelp").addEventListener("click", function (e) { e.stopPropagation(); openHelp(["shop", "use", W.fam ? "offline" : "sync"][tabIdx]); });
  $("musicHelp").addEventListener("click", function (e) { e.stopPropagation(); openHelp("music"); });

  /* ---------------- gift balloon ----------------
     A parent can set a challenge ("focus 5 hours by 11:59 PM tonight, get +4 acorns") or give
     acorns right away. Both are events like everything else, so they sync and work offline.
     A payout has a fixed id per gift and step, so two devices can never pay it twice. */
  var giftAir = $("giftAir"), giftTag = $("giftTag"), giftLabel = $("giftLabel");
  var giftPop = $("giftPop"), giftBody = $("giftBody"), giftClose = $("giftClose"), giftTitle = $("giftTitleText");
  var giftMode = "", GIFT_SEEN = "quietHour.giftSeen";

  function payId(g, i) { return "gp-" + g.id + "-" + i; }
  function liveGifts(now) {
    now = now || Date.now();
    return (W.giftList || []).filter(function (g) {
      if (g.cancelled) return false;
      if (g.kind === "now") return !g.paid[0];
      return now >= g.from && now <= g.until;
    });
  }
  function prizeTiers(g) { return g.tiers.map(function (tr, i) { return { need: tr[0], give: tr[1], i: i }; }); }
  function nextPrize(g) { return prizeTiers(g).filter(function (t) { return t.give > 0 && !g.reached[t.i]; })[0]; }

  // Pay every step that was reached before its deadline (also ones reached while offline or on another device).
  function payGifts() {
    updateStore(function (st) {
      var w = derive(st), have = {}, ev = [];
      st.events.forEach(function (e) { have[e.id] = 1; });
      (w.giftList || []).forEach(function (g) {
        if (g.cancelled || g.kind !== "challenge") return;
        g.tiers.forEach(function (tr, i) {
          if (tr[1] > 0 && g.reached[i] && !g.paid[i] && !have[payId(g, i)])
            ev.push({ id: payId(g, i), t: g.reached[i] + 1, k: "adjust", n: tr[1], item: "gift", c: g.id });
        });
      });
      if (ev.length) addEvents(st, ev);
    });
    celebrateGifts();
  }
  function openNowGift(g) {
    updateStore(function (st) {
      var w = derive(st), x = w.gifts[g.id];
      if (!x || x.cancelled || x.paid[0]) return;
      addEvents(st, [{ id: payId(g, 0), t: Date.now(), k: "adjust", n: g.n, item: "gift", c: g.id }]);
    });
    celebrateGifts();
  }
  // Each payout gets its little party once per device, when it first shows up here.
  function celebrateGifts() {
    var seen;
    try { seen = JSON.parse(localStorage.getItem(GIFT_SEEN) || "[]"); } catch (e) { seen = []; }
    if (!Array.isArray(seen)) seen = [];
    var fresh = W.log.filter(function (e) { return e.item === "gift" && seen.indexOf(e.id) < 0; });
    if (!fresh.length) return;
    fresh.forEach(function (e) { seen.push(e.id); });
    try { localStorage.setItem(GIFT_SEEN, JSON.stringify(seen.slice(-200))); } catch (e) {}
    var recent = fresh.filter(function (e) { return Date.now() - e.t < 36 * 3600000; });
    if (!recent.length) return;
    var n = recent.reduce(function (a, e) { return a + (e.n || 0); }, 0);
    acornEarned(n, "A gift! +" + n + " acorns. Wonderful work!");
    giftAir.classList.remove("hooray"); void giftAir.offsetWidth; giftAir.classList.add("hooray");
    if (!giftPop.hidden && giftMode === "") renderGiftCard();
  }

  function giftWhat(e) {
    var g = W.gifts && W.gifts[e.c];
    if (!g) return "Gift";
    if (g.kind === "now") return "Gift" + (g.msg ? ": " + g.msg : " from home");
    var m = /-(\d+)$/.exec(e.id), tr = m && g.tiers[+m[1]];
    return tr ? "Gift: reached " + hrs(tr[0]) + " of focus" : "Gift challenge";
  }
  function hm(t) { return new Date(t).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }); }
  function deadlineWords(t) {
    var d = new Date(t), now = new Date();
    if (d.toDateString() === now.toDateString()) return hm(t) + (d.getHours() >= 18 ? " tonight" : " today");
    var tm = new Date(now); tm.setDate(now.getDate() + 1);
    if (d.toDateString() === tm.toDateString()) return hm(t) + " tomorrow";
    return d.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" }) + ", " + hm(t);
  }
  function leftWords(ms) {
    var m = Math.max(0, Math.floor(ms / 60000)), h = Math.floor(m / 60);
    return (h ? h + " hr " : "") + (m % 60) + " min left";
  }
  function giftCheer(g) {
    var nx = nextPrize(g), goal = prizeTiers(g).filter(function (t) { return t.give === 0; })[0];
    if (!nx) return "You did it! Every gift earned. 🎉";
    var r = nx.need - g.got;
    var hitGoal = goal && g.reached[goal.i] && nx.need > goal.need;
    if (g.got === 0) return "Start the timer: every 15 minutes counts.";
    if (r === 1) return "One more acorn to the gift!";
    if (r < 4) return "So close! " + r + " more acorns.";
    if (hitGoal) return "You reached your goal! " + r + " more acorns to the next gift.";
    if (r <= 8) return "Only " + focusWords(r * ACORN_MS).replace(/^0 hr /, "").replace(/ 0 min$/, "") + " of focus to go. You've got this!";
    if (g.got * 2 >= nx.need) return "Past halfway. " + r + " more acorns to the next gift.";
    return r + " more acorns to the next gift. Nice and steady.";
  }

  function renderGiftAir() {
    if (!giftAir) return;
    var list = liveGifts();
    giftAir.hidden = !list.length;
    if (!list.length) { if (!giftPop.hidden && giftMode === "") closeGift(false); return; }
    var g = list[0], top, sub = "", lab;
    if (g.kind === "now") { top = "A gift for you!"; sub = "Tap to open"; lab = "A gift balloon arrived. Tap to open it."; }
    else {
      var nx = nextPrize(g);
      if (nx) {
        top = "+" + nx.give + " acorns at " + hrs(nx.need);
        sub = g.got + " of " + nx.need + " acorns";
        lab = "Gift challenge: +" + nx.give + " acorns when you reach " + hrs(nx.need) + " of focus. You have " + g.got + " of " + nx.need + " acorns. Tap for details.";
      } else { top = "🎉 All gifts earned!"; lab = "Gift challenge: all gifts earned."; }
    }
    giftTag.textContent = "";
    var tb = el("b");
    if (!/^🎉/.test(top)) tb.appendChild(icon("img/g-box.webp", "g-ico"));
    tb.appendChild(document.createTextNode(top));
    giftTag.appendChild(tb);
    if (sub) giftTag.appendChild(el("span", "", sub));
    giftLabel.textContent = lab;
    if (!giftPop.hidden && giftMode === "") renderGiftCard();
  }

  function renderGiftCard() {
    giftMode = ""; giftTitle.textContent = "Gift balloon";
    giftBody.textContent = "";
    var list = liveGifts();
    if (!list.length) giftBody.appendChild(el("p", "empty", "No gift right now. Keep focusing: acorns still grow every 15 minutes."));
    list.forEach(function (g) {
      var sec = el("section", "gift-card");
      if (g.kind === "now") {
        sec.appendChild(icon("img/g-box.webp", "gift-box"));
        sec.appendChild(el("p", "gift-big", "A gift for you: +" + g.n + " acorns"));
        if (g.msg) sec.appendChild(el("p", "gift-msg", "“" + g.msg + "”"));
        var ob = el("button", "s-btn go", "Open it"); ob.type = "button";
        ob.addEventListener("click", function () { openNowGift(g); });
        sec.appendChild(ob);
        giftBody.appendChild(sec);
        return;
      }
      sec.appendChild(el("p", "gift-big", "Gift challenge"));
      if (g.msg) sec.appendChild(el("p", "gift-msg", "“" + g.msg + "”"));
      sec.appendChild(el("p", "gift-now", "Focused so far: " + focusWords(g.got * ACORN_MS).replace(/^0 hr /, "") + " (" + g.got + (g.got === 1 ? " acorn)" : " acorns)")));
      var tiers = prizeTiers(g), max = tiers.length ? tiers[tiers.length - 1].need : 1;
      var bar = el("div", "gift-bar"), fill = el("i");
      fill.style.width = Math.min(100, g.got / max * 100) + "%";
      bar.appendChild(fill);
      tiers.forEach(function (t) {
        var tk = el("span", "gift-tick" + (g.reached[t.i] ? " on" : ""), hrs(t.need).replace(" hr", "h"));
        tk.style.left = (t.need / max * 100) + "%";
        bar.appendChild(tk);
      });
      sec.appendChild(bar);
      var ul = el("ul", "gift-steps");
      tiers.forEach(function (t) {
        var done = !!g.reached[t.i], li = el("li", done ? "done" : "");
        var mk = el("span", "gs-mark", done ? "✓" : t.give ? "" : "★");
        if (!done && t.give) mk.appendChild(icon("img/g-box.webp", "g-ico"));
        li.appendChild(mk);
        li.appendChild(el("span", "gs-what", hrs(t.need) + " · " + (t.give ? "+" + t.give + " acorns" : "your goal")));
        li.appendChild(el("span", "gs-left", done ? (t.give ? "Earned!" : "Done!") : (t.need - g.got) + " to go"));
        ul.appendChild(li);
      });
      sec.appendChild(ul);
      sec.appendChild(el("p", "gift-cheer", giftCheer(g)));
      sec.appendChild(el("p", "gift-due", "Finish by " + deadlineWords(g.until) + " · " + leftWords(g.until - Date.now())));
      giftBody.appendChild(sec);
    });
    var pb = el("button", "s-btn small help-link", "Parent: set up gifts"); pb.type = "button";
    pb.addEventListener("click", function () { parentGifts(); });
    giftBody.appendChild(pb);
  }

  /* ---- the parent's gift editor ---- */
  function localInput(t) {
    var d = new Date(t), z = function (n) { return (n < 10 ? "0" : "") + n; };
    return d.getFullYear() + "-" + z(d.getMonth() + 1) + "-" + z(d.getDate()) + "T" + z(d.getHours()) + ":" + z(d.getMinutes());
  }
  function field(label, input) { var l = el("label", "g-field"); l.appendChild(el("span", "", label)); l.appendChild(input); return l; }
  function gInput(type, val, cls) { var i = el("input", "sync-input " + (cls || "")); i.type = type; i.value = val; if (type === "number") { i.inputMode = "decimal"; } return i; }

  function parentGifts() {
    closeGift(false);
    tabIdx = 2; openShop();
    askPin(function () { closeShop(false); openGift("edit"); }, function () {}, "A parent types the PIN to set up gifts.");
  }
  function renderGiftEditor(msg) {
    giftMode = "edit"; giftTitle.textContent = "Set up a gift";
    giftBody.textContent = "";
    var form = el("div", "g-form"), kind = "challenge";
    var r1 = radioRow("gkind", "Challenge: reach a focus goal by a deadline", true, function () { kind = "challenge"; show(); });
    var r2 = radioRow("gkind", "Gift now: acorns right away", false, function () { kind = "now"; show(); });
    form.appendChild(r1); form.appendChild(r2);

    var ch = el("div", "g-sec"), now = new Date();
    var start = new Date(now); start.setHours(0, 0, 0, 0);
    var end = new Date(now); end.setHours(23, 59, 0, 0);
    var fFrom = gInput("datetime-local", localInput(start)), fUntil = gInput("datetime-local", localInput(end));
    ch.appendChild(field("Counts focus from", fFrom));
    ch.appendChild(field("Deadline", fUntil));
    var fGoal = gInput("number", "4", "g-num"); fGoal.min = "0"; fGoal.step = "0.25";
    ch.appendChild(field("Her own goal, no prize (hours, optional)", fGoal));
    ch.appendChild(el("p", "g-lab", "Gifts (hours of focus → acorns)"));
    var rows = [[5, 4], [6, 4], ["", ""]].map(function (d) {
      var row = el("div", "g-row");
      var h = gInput("number", d[0], "g-num"); h.min = "0.25"; h.step = "0.25"; h.setAttribute("aria-label", "Hours of focus");
      var a = gInput("number", d[1], "g-num"); a.min = "1"; a.step = "1"; a.setAttribute("aria-label", "Acorns to give");
      row.appendChild(h); row.appendChild(el("span", "", "hr →")); row.appendChild(a); row.appendChild(el("span", "", "acorns"));
      ch.appendChild(row);
      return { h: h, a: a };
    });
    var nw = el("div", "g-sec");
    var fN = gInput("number", "4", "g-num"); fN.min = "1"; fN.step = "1";
    nw.appendChild(field("Acorns", fN));
    var fMsg = gInput("text", "You can do it! Every 15 minutes counts.");
    fMsg.maxLength = 120;
    form.appendChild(ch); form.appendChild(nw);
    form.appendChild(field("Message for her (optional)", fMsg));
    function show() {
      ch.hidden = kind !== "challenge"; nw.hidden = kind !== "now";
      if (kind === "now" && /Every 15 minutes/.test(fMsg.value)) fMsg.value = "Just because we're proud of you.";
      if (kind === "challenge" && /proud of you/.test(fMsg.value)) fMsg.value = "You can do it! Every 15 minutes counts.";
    }
    show();
    var err = el("p", "sync-msg", msg || "");
    var act = el("div", "sync-row");
    act.appendChild(sBtn("Send gift", "go", function () {
      var e = { t: Date.now(), k: "gift", c: newId(), msg: fMsg.value.trim().slice(0, 120) };
      if (kind === "now") {
        var n = Math.round(+fN.value);
        if (!(n >= 1 && n <= 200)) { err.textContent = "Acorns: a whole number from 1 to 200."; return; }
        e.item = "now"; e.n = n;
      } else {
        var from = new Date(fFrom.value).getTime(), until = new Date(fUntil.value).getTime();
        if (!(until > Date.now())) { err.textContent = "The deadline must be in the future."; return; }
        if (!(from < until)) { err.textContent = "Counting must start before the deadline."; return; }
        var tiers = [], bad = false;
        rows.forEach(function (r) {
          if (r.h.value === "" && r.a.value === "") return;
          var need = Math.round(+r.h.value * 4), give = Math.round(+r.a.value);
          if (!(need >= 1 && need <= 400 && give >= 1 && give <= 200)) bad = true; else tiers.push([need, give]);
        });
        if (bad) { err.textContent = "Each gift needs hours (like 5 or 5.5) and a whole number of acorns."; return; }
        if (!tiers.length) { err.textContent = "Add at least one gift step."; return; }
        var goal = Math.round(+fGoal.value * 4);
        if (fGoal.value !== "" && goal >= 1 && goal <= 400 && !tiers.some(function (t) { return t[0] === goal; })) tiers.push([goal, 0]);
        tiers.sort(function (a, b) { return a[0] - b[0]; });
        e.item = "challenge"; e.from = from; e.until = until; e.tiers = tiers.slice(0, 4);
      }
      updateStore(function (st) { addEvents(st, [e]); });
      payGifts();
      announce("Gift sent.");
      renderGiftCard(); giftClose.focus();
    }));
    act.appendChild(sBtn("Cancel", "", function () { renderGiftCard(); }));
    form.appendChild(act); form.appendChild(err);
    giftBody.appendChild(form);

    // gifts that are still on: each can be removed
    var on = (W.giftList || []).filter(function (g) { return !g.cancelled && (g.kind === "now" ? !g.paid[0] : g.until > Date.now()); });
    if (on.length) {
      giftBody.appendChild(el("p", "sub-h", "Gifts that are on"));
      var ul = el("ul", "g-on");
      on.forEach(function (g) {
        var li = el("li");
        var txt = g.kind === "now" ? "+" + g.n + " acorns, waiting to be opened"
          : prizeTiers(g).filter(function (t) { return t.give; }).map(function (t) { return hrs(t.need) + " → +" + t.give; }).join(", ") + " · by " + deadlineWords(g.until);
        li.appendChild(el("span", "", txt));
        var rm = sBtn("Remove", "", function () {
          if (!rm.dataset.sure) { rm.dataset.sure = "1"; rm.textContent = "Remove it?"; return; }
          updateStore(function (st) { addEvents(st, [{ t: Date.now(), k: "gift", item: "cancel", c: g.id }]); });
          renderGiftEditor("Removed.");
        });
        li.appendChild(rm); ul.appendChild(li);
      });
      giftBody.appendChild(ul);
    }
    giftPop.scrollTop = 0;
  }

  function openGift(mode) {
    if (!shopPop.hidden) closeShop(false);
    if (!musicPop.hidden) closeMusic(false);
    if (!helpPop.hidden) closeHelp(false);
    W = readWallet();
    giftPop.hidden = false; giftAir.setAttribute("aria-expanded", "true");
    if (mode === "edit") renderGiftEditor(); else renderGiftCard();
    giftClose.focus();
  }
  function closeGift(returnFocus) {
    if (!giftPop || giftPop.hidden) return;
    giftPop.hidden = true; giftAir.setAttribute("aria-expanded", "false"); giftMode = "";
    if (returnFocus && !giftAir.hidden) giftAir.focus();
  }
  giftAir.addEventListener("click", function (e) { e.stopPropagation(); if (giftPop.hidden) openGift(); else closeGift(false); });
  giftClose.addEventListener("click", function () { closeGift(true); });
  giftPop.addEventListener("click", function (e) { e.stopPropagation(); });
  giftPop.addEventListener("keydown", function (e) { if (e.key === "Escape") closeGift(true); e.stopPropagation(); });
  document.addEventListener("click", function () { closeGift(false); });
  [musicBtn, helpBtn].forEach(function (b) { b.addEventListener("click", function () { closeGift(false); }); });
  // the deadline passes, a new day starts: check now and then
  setInterval(function () { if (document.visibilityState === "visible") renderGiftAir(); }, 30000);

  renderAcorns();
  payGifts();
  syncSoon(1500);
  window.addEventListener("hashchange", checkJoinLink);
  setTimeout(checkJoinLink, 0);

  /* ---------------- boot ---------------- */
  load();
  renderSound();
  // Focus time from a round that ran while the page was closed still counts.
  if (S.endAt && (S.state === "running" || (S.state === "done" && S.away))) creditFocus(Math.min(Date.now(), S.endAt));
  var booted = S.state;
  setState(booted);
  if (booted === "running") { startTicking(); armCalm(); speak("", 0); }
  if (booted === "paused") speak(pick(PAUSE_LINES));

  /* offline support */
  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("sw.js").catch(function () {});
    });
  }
})();
