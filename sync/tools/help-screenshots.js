// Makes the help-guide screenshots and the marker positions (help-marks.js).
// Uses the local sync server, so no family is created in the real database.
const { chromium } = require('playwright-core');
const crypto = require('crypto');
const fs = require('fs');
const U = 'http://localhost:8765/focus/';
const SYNC = 'http://localhost:8787';
const OUT = '/private/tmp/claude-501/s/463191568221/scratchpad/helpshots/';
const SITE = '/Users/byungsookim/Repos/byungsooo.github.io/static/focus/';
fs.mkdirSync(OUT, { recursive: true });
const now = Date.now();
const salt = 'helpsalt';
const pinHash = crypto.createHash('sha256').update('quiet-hour|' + salt + '|1234').digest('hex');
function wallet(opts) {
  const ev = [{ id: 'h-adj', t: now - 864e5, k: 'adjust', n: opts.bal != null ? opts.bal : 20, d: 'h' }];
  if (opts.pin !== false) ev.push({ id: 'h-pin', t: now - 864e5 + 1, k: 'pin', pin: pinHash, salt, d: 'h' });
  if (opts.coupon) ev.push({ id: 'h-buy', t: now - 3600e3, k: 'buy', n: -8, item: 'lunch', c: 'cpH', d: 'h' });
  return { v: 2, dev: 'h', events: ev, pending: [], fam: '', cursor: 0, lastSync: 0, lastErr: '', bankMs: opts.bankMs || 0, totalMs: 5 * 3600e3, creditedTo: opts.creditedTo || 0 };
}
const marks = {};
(async () => {
  const b = await chromium.launch({ channel: 'chrome' }); const errs = [];
  async function page(seed, offlineOk) {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2, reducedMotion: 'reduce', serviceWorkers: 'block' });
    await ctx.addInitScript(([s, seed]) => {
      if (sessionStorage.getItem('seeded')) return;
      sessionStorage.setItem('seeded', '1'); localStorage.clear();
      localStorage.setItem('quietHour.syncUrl', s);
      localStorage.setItem('quietHour.lines.v1', '{}');
      for (const k in seed) localStorage.setItem(k, JSON.stringify(seed[k]));
    }, [SYNC, seed]);
    const p = await ctx.newPage(); p.ctx = ctx;
    p.on('pageerror', e => errs.push(e.message));
    await p.goto(U); await p.waitForTimeout(1200);
    return p;
  }
  async function box(p, sel) { const bb = await p.locator(sel).first().boundingBox(); if (!bb) throw new Error('no box: ' + sel); return bb; }
  async function shot(p, name, clipSels, markSels, pad = 14) {
    await p.mouse.move(5, 795);
    const bbs = []; for (const s of clipSels) bbs.push(await box(p, s));
    let x0 = Math.min(...bbs.map(r => r.x)) - pad, y0 = Math.min(...bbs.map(r => r.y)) - pad;
    let x1 = Math.max(...bbs.map(r => r.x + r.width)) + pad, y1 = Math.max(...bbs.map(r => r.y + r.height)) + pad;
    x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(1280, x1); y1 = Math.min(800, y1);
    const clip = { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
    const ms = [];
    for (const s of markSels) {
      const r = await box(p, s), g = 4;
      ms.push([(r.x - g - x0) / clip.width, (r.y - g - y0) / clip.height, (r.width + 2 * g) / clip.width, (r.height + 2 * g) / clip.height].map(v => +(v * 100).toFixed(2)));
    }
    marks[name] = { r: +(clip.width / clip.height).toFixed(4), m: ms };
    await p.screenshot({ path: OUT + name + '.png', clip });
    console.log('shot', name, Math.round(clip.width) + 'x' + Math.round(clip.height));
  }
  const pin = async (p, code) => { for (const k of code) await p.click('#pinPad [data-k="' + k + '"]'); await p.waitForTimeout(400); };
  const toBottom = async p => { await p.evaluate(() => { const s = document.querySelector('.sync-box'); if (s) s.scrollIntoView({ block: 'end' }); }); await p.waitForTimeout(150); };

  // ---- for you ----
  let p = await page({ 'quietHour.wallet.v2': wallet({}) });
  await shot(p, 'earn-start', ['#balloon', '#controls'], ['#presets', '#primaryBtn']);
  await shot(p, 'timer', ['#balloon', '.top-tools'], ['.unit-m .step.up', '#presets', '#soundBtn', '#fsBtn']);
  await p.click('#musicBtn'); await p.waitForTimeout(200);
  await p.evaluate(() => { document.querySelectorAll('.track').forEach(b => b.setAttribute('aria-checked', String(b.dataset.track === 'harp'))); });
  await shot(p, 'music', ['.top-tools', '#musicPop'], ['#musicBtn', '.track[data-track="harp"]', '#musicVol'], 10);
  await p.ctx.close();

  p = await page({ 'quietHour.wallet.v2': wallet({ bankMs: 9 * 60e3, creditedTo: now }),
    'quietHour.v1': { state: 'running', setSec: 1800, durationMs: 1800e3, endAt: now + 21 * 60e3, remainingMs: 0, muted: false, away: false } });
  await shot(p, 'earn-ring', ['.caption-box', '.top-tools', '#balloon'], ['#acornBtn'], 12);
  await p.ctx.close();

  p = await page({ 'quietHour.wallet.v2': wallet({ bal: 20 }) });
  await p.click('#acornBtn'); await p.waitForTimeout(200);
  await shot(p, 'shop-open', ['.top-tools', '#shopPop'], ['#acornBtn', '#pnShop .item:nth-child(1) .s-btn'], 10);
  await p.click('#pnShop .item:nth-child(1) .s-btn'); await p.waitForTimeout(150);
  await shot(p, 'shop-confirm', ['#shopPop'], ['#pnShop .item:nth-child(1) .s-btn.go'], 10);
  await p.ctx.close();

  p = await page({ 'quietHour.wallet.v2': wallet({ bal: 20, coupon: true }) });
  await p.click('#acornBtn'); await p.click('#tabCoupons'); await p.waitForTimeout(150);
  await shot(p, 'use-open', ['#shopPop'], ['#tabCoupons', '#pnCoupons .s-btn.go'], 10);
  await p.click('#pnCoupons .s-btn.go'); await p.click('#pnCoupons .check:nth-child(1)');
  await p.click('#pnCoupons .check:nth-child(2)'); await pin(p, '1234');
  await shot(p, 'use-checks', ['#shopPop'], ['#pnCoupons .check:nth-child(1)', '#pnCoupons .check:nth-child(2)', '#pnCoupons .check-act .s-btn.go'], 10);
  await p.ctx.close();

  // ---- for parents ----
  p = await page({ 'quietHour.wallet.v2': wallet({ bal: 20, coupon: true, pin: false }) });
  await p.click('#acornBtn'); await p.click('#tabCoupons'); await p.click('#pnCoupons .s-btn.go');
  await p.click('#pnCoupons .check:nth-child(2)'); await p.waitForTimeout(200);
  await p.click('#pinPad [data-k="5"]'); await p.click('#pinPad [data-k="2"]');
  await shot(p, 'pin-set', ['#shopPop'], ['#pinDots'], 10);
  await p.ctx.close();

  p = await page({ 'quietHour.wallet.v2': wallet({ bal: 20 }) });
  await p.click('#acornBtn'); await p.click('#tabHistory'); await p.waitForTimeout(150);
  await shot(p, 'pin-change', ['#shopPop'], ['.h-foot .s-btn'], 10);
  await shot(p, 'sync-on', ['#shopPop'], ['#tabHistory', '.sync-row .s-btn.go'], 10);
  await p.click('.sync-row .s-btn.go'); await pin(p, '1234'); await p.waitForTimeout(1500);
  const code = await p.textContent('.sync-code');
  await toBottom(p);
  await shot(p, 'sync-code', ['.sync-box'], ['.sync-code', '.sync-row .s-btn:has-text("Copy join link")'], 10);
  await p.click('.sync-row .s-btn:has-text("Done")');

  const q = await page({ 'quietHour.wallet.v2': wallet({ bal: 3, pin: false }) });
  await q.goto(U + '#join=' + code); await q.waitForTimeout(800);
  await q.click('.check.radio:has-text("shared wallet only")');
  await toBottom(q);
  await shot(q, 'join', ['.sync-box'], ['#joinCode', '.check.radio:has-text("shared wallet only")', '.sync-row .s-btn.go'], 10);
  await q.click('.sync-row .s-btn.go'); await q.waitForTimeout(1500);
  await toBottom(q);
  await shot(q, 'joined', ['.sync-box'], ['.sync-status'], 10);
  await q.ctx.close();

  await p.ctx.setOffline(true);
  await p.click('#tabShop'); await p.click('#pnShop .item:nth-child(1) .s-btn'); await p.click('#pnShop .item:nth-child(1) .s-btn.go');
  await p.waitForTimeout(2500);
  await p.click('#tabHistory'); await p.waitForTimeout(200); await toBottom(p);
  await shot(p, 'offline', ['.sync-box'], ['.sync-status'], 10);
  await shot(p, 'sync-tools', ['.sync-box'], ['.sync-row .s-btn:has-text("Sync now")', '.sync-row .s-btn:has-text("Show family code")', '.sync-row .s-btn:has-text("Stop syncing")'], 10);
  await p.ctx.close();

  fs.writeFileSync(SITE + 'help-marks.js', '/* written by the screenshot script: marker boxes in % of each picture */\nwindow.QH_HELP_MARKS = ' + JSON.stringify(marks) + ';\n');
  console.log('errors', errs); await b.close();
})();
