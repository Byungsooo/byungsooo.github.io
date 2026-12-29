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
    else renderRunning();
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
    setState("running");
    speak(pick(START_LINES), 4000);
    announce("Started. " + words(S.setSec) + ".");
    startTicking();
    scheduleChime(S.durationMs);
    wakeLock(true);
    armCalm();
  }
  function pause() {
    S.remainingMs = Math.max(0, S.endAt - Date.now());
    stopTicking(); cancelChime();
    setState("paused");
    speak(pick(PAUSE_LINES));
    announce("Paused.");
    wakeLock(false);
  }
  function resume() {
    unlockAudio();
    S.endAt = Date.now() + S.remainingMs;
    setState("running");
    speak("Back to it.", 3000);
    announce("Resumed.");
    startTicking();
    scheduleChime(S.remainingMs);
    wakeLock(true);
    armCalm();
  }
  function reset() {
    stopTicking(); cancelChime(); wakeLock(false);
    S.away = false;
    setState("setup");
    announce("Reset.");
  }
  function finish(silent) {
    stopTicking();
    wakeLock(false);
    setState("done");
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

  /* ---------------- boot ---------------- */
  load();
  renderSound();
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
