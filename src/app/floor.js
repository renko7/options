// Trading Floor UI: the career home, Mission play (turn-based), the real-time 0DTE afternoon, Slaps
// and the end-of-Mission verdict. Engine: lib/floor.js, missions.js, generator.js, career.js,
// intraday.js, zerodte.js. Everything saved goes to the Learner's Claude account (store.js), never
// to browser storage.
import * as F from './lib/floor.js';
import * as M from './lib/missions.js';
import * as G from './lib/generator.js';
import * as C from './lib/career.js';
import * as I from './lib/intraday.js';
import * as Z from './lib/zerodte.js';
import { usd, signedUsd, num, pct, int } from './lib/index.js';
import { lineChart, barChart } from './charts.js';
import { h } from './tools/ui.js';
import * as store from './store.js';

// ---------- the career (Claude account only) ----------
let career = C.newCareer();
let careerOk = false; // true once the saved career was read (or found absent): only then is saving allowed
const careerReady = store.loadDoc('floor').then(({ ok, data }) => { careerOk = ok; if (ok) career = C.loadCareer(data); });
const saveCareer = () => { if (careerOk) store.save('floor', career, 0); };

function recordResult(mission, res) {
  const id = mission.daily ? 'daily' : mission.generated ? `gen-${mission.template}` : mission.id;
  const out = C.applyResult(career, {
    id, score: res.score, stars: res.stars, pnl: res.decisionPnl, ev: res.ev, sd: res.replay.sd, riskBreach: res.riskBreach,
    generated: !!mission.generated, daily: mission.daily || null, at: G.todayUTC(),
  });
  career = out.career;
  saveCareer();
  return out.change;
}

const starText = (n) => '★★★'.slice(0, n) + '☆☆☆'.slice(0, 3 - n);
const fmtDate = (iso) => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
const shortDate = (iso) => fmtDate(iso).replace(/^\w+, /, '');
const newSeed = () => crypto.getRandomValues(new Uint32Array(1))[0] % 1e9;
const ALL = [...M.MISSIONS, Z.ZERO_DTE].sort((a, b) => a.number - b.number);
const moduleNum = (id) => +String(id).split('-')[1];
const TEMPLATE_NAMES = { view: 'Directional view', earnings: 'Earnings', dividend: 'Dividend', hedge: 'Hedge', decay: 'Time decay', sharesOrOptions: 'Shares or options' };

function stat(label, value, cls, small) {
  return h('div', { class: 'fl-stat' }, h('span', {}, label), h('b', { class: cls || '' }, value), small ? h('small', {}, small) : null);
}

function saveLine() {
  const st = store.storeStatus();
  if (st === 'ready' && careerOk) return 'Your career is saved to your Claude account after every Mission.';
  if (st === 'ready') return 'Your saved career could not be read, so nothing will be saved this visit, to protect it. Reload to try again.';
  if (st === 'connecting') return 'Connecting to your Claude account…';
  return 'Sign in to claude.ai to keep a career. Nothing is saved in this visit.';
}

// ---------- home ----------
export async function renderFloorHome(main) {
  document.title = 'Trading Floor · Options Desk Manual';
  const draw = () => {
    if (!main.isConnected || location.hash !== '#floor') return;
    const c = career;
    const rank = C.RANKS[c.rank], next = C.RANKS[c.rank + 1];
    const demote = C.demotionLevel(c), restart = C.restartLevel(c);
    const today = G.todayUTC();
    const played = c.daily[today];
    const recent = c.history.slice(-8).reverse();
    const title = (id) => (id === 'daily' ? 'Daily Challenge' : id.startsWith('gen-') ? `Generated: ${TEMPLATE_NAMES[id.slice(4)] || id.slice(4)}` : ALL.find((m) => m.id === id)?.title || id);
    const prog = C.rankProgress(c);
    main.replaceChildren(h('div', { class: 'floor-home' },
      h('div', { class: 'eyebrow' }, 'Practice'),
      h('h1', { class: 'floor-title' }, 'Trading Floor'),
      h('p', { class: 'lede' }, 'Trade ACME and HBR options through simulated markets and live with every consequence: fills at the bid and ask, fees, margin calls, dividends, early assignment, earnings and expiration. Every known mistake is named the moment you make it, with its cost. Your score grades your decisions; your Bankroll takes what the market actually did.'),
      h('p', { class: 'floor-save' }, saveLine()),
      h('section', { class: 'career', 'aria-label': 'Your career' },
        h('div', { class: 'career-rank' },
          h('span', { class: 'fl-small' }, `Rank ${c.rank + 1} of ${C.RANKS.length}`),
          h('b', {}, rank.title),
          h('div', { class: 'meter', role: 'meter', 'aria-label': 'Progress to the next Rank', 'aria-valuenow': Math.round(prog * 100), 'aria-valuemin': 0, 'aria-valuemax': 100 }, h('span', { style: `width:${prog * 100}%` })),
          h('span', { class: 'fl-small' }, next ? `${int(c.rp)} of ${int(next.rp)} Rank points to ${next.title}` : 'Top Rank')),
        h('div', { class: 'career-stats' },
          stat('Bankroll', usd(c.bankroll, 0), c.bankroll >= C.START_BANKROLL ? 'pos' : 'neg', `peak ${usd(c.peak, 0)}`),
          stat('Demotion at', demote ? usd(demote, 0) : 'none', '', demote ? `25% below ${usd(c.rankEntry, 0)}` : 'no lower Rank'),
          stat('Career restarts at', usd(restart, 0), '', 'half your peak'),
          stat('Streak', String(c.streak), '', `Rank points ×${C.streakMultiplier(c.streak).toFixed(2)} · best ${c.bestStreak}`),
          c.restarts ? stat('Careers ended', String(c.restarts), 'neg', 'restarted from Retail') : null)),
      h('div', { class: 'mission-grid launch' },
        h('a', { class: 'mission-card hot', href: '#daily' }, h('span', { class: 'mc-num' }, `Daily Challenge · ${shortDate(today)}`),
          h('b', {}, G.dailyMission(today).title.replace('Daily Challenge: ', '')),
          h('span', { class: 'mc-meta' }, played ? `Played: ${played.score}/100, ${signedUsd(played.pnl, 0)}. Replays today are practice.` : 'The same Mission for every player today. Only your first attempt counts.')),
        h('a', { class: 'mission-card hot', href: '#generated' }, h('span', { class: 'mc-num' }, 'Generated Mission'), h('b', {}, 'A new market, now'),
          h('span', { class: 'mc-meta' }, `Endless: a fresh situation every time, sized for a ${rank.title.toLowerCase()}. No hints, no calendar warnings.`)),
        h('a', { class: 'mission-card hot', href: '#drills' }, h('span', { class: 'mc-num' }, 'Drills'), h('b', {}, 'Speed and accuracy'),
          h('span', { class: 'mc-meta' }, 'Prices, Greeks, break-evens, parity and arbitrage against the clock. Your weak spots come back more often.'))),
      h('h2', { class: 'fl-h2' }, 'Missions'),
      h('div', { class: 'mission-grid' }, ALL.map((m) => {
        const r = c.missions[m.id];
        return h('a', { class: 'mission-card', href: `#mission-${m.id}` },
          h('span', { class: 'mc-num' }, `Mission ${m.number}${m.kind === 'intraday' ? ' · real time' : ''}`),
          h('b', {}, m.title), h('span', { class: 'mc-brief' }, m.goal),
          h('span', { class: 'mc-meta' }, h('span', { class: 'stars', 'aria-label': `${r?.stars || 0} of 3 stars` }, starText(r?.stars || 0)),
            r ? ` Best ${r.best} · played ${r.plays}×` : ' Not played yet', ` · after Module ${m.modules.join(' and ')}`));
      })),
      recent.length ? [h('h2', { class: 'fl-h2' }, 'Recent results'),
        h('div', { class: 'legs-wrap' }, h('table', { class: 'legs' },
          h('thead', {}, h('tr', {}, ['Date', 'Mission', 'Score', 'Your decisions', 'Expected value'].map((x) => h('th', {}, x)))),
          h('tbody', {}, recent.map((x) => h('tr', {}, h('td', {}, x.at), h('td', {}, title(x.id)), h('td', {}, String(x.s)),
            h('td', { class: x.p >= 0 ? 'pos' : 'neg' }, signedUsd(x.p, 0)), h('td', { class: x.ev >= 0 ? 'pos' : 'neg' }, signedUsd(x.ev, 0)))))))] : null));
  };
  draw();
  careerReady.then(draw);
  store.ready.then(draw);
}

// ---------- routes ----------
export async function renderMission(main, id) {
  await careerReady;
  if (id === Z.ZERO_DTE.id) { renderZeroDTE(main); return; }
  const mission = M.missionById(id);
  if (!mission) { main.replaceChildren(h('p', {}, 'That Mission does not exist.')); return; }
  renderSession(main, mission);
}
export async function renderGenerated(main) { await careerReady; renderSession(main, G.generateMission(newSeed(), career.rank)); }
export async function renderDaily(main) { await careerReady; renderSession(main, G.dailyMission(G.todayUTC())); }

// ---------- Slaps ----------
/** Show Slaps in a dialog that must be dismissed before play continues. */
function showSlaps(list, done) {
  if (!list.length) { done?.(); return; }
  const prev = document.activeElement;
  const btn = h('button', { class: 'btn primary', type: 'button' }, list.length > 1 ? 'I understand all of them' : 'I understand');
  const box = h('div', { class: 'slap-scrim' },
    h('div', { class: 'slap', role: 'alertdialog', 'aria-modal': 'true', 'aria-labelledby': 'slap-h' },
      h('div', { class: 'slap-kicker', id: 'slap-h' }, list.length > 1 ? `${list.length} mistakes` : 'Mistake'),
      list.map((x) => h('div', { class: 'slap-item' },
        h('b', {}, x.title),
        h('p', {}, x.text),
        h('p', { class: 'slap-meta' },
          x.cost > 0 ? h('span', {}, `Cost ${usd(x.cost, 0)}`) : null,
          x.penalty ? h('span', {}, `−${x.penalty} points`) : null,
          x.module ? h('a', { href: `#${x.module}`, target: '_blank', rel: 'noopener' }, `Module ${moduleNum(x.module)} teaches this`) : null))),
      h('div', { class: 'tool-actions' }, btn)));
  const close = () => { box.remove(); document.removeEventListener('keydown', onKey, true); prev?.focus?.(); done?.(); };
  const onKey = (e) => {
    if (e.key === 'Escape' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); close(); }
    else if (e.key === 'Tab') { e.preventDefault(); btn.focus(); }
  };
  btn.addEventListener('click', close);
  document.addEventListener('keydown', onKey, true);
  document.body.append(box);
  btn.focus();
}

/** Slaps that do not stop the clock (real-time play). */
function toastSlaps(host, list) {
  for (const x of list) {
    const t = h('div', { class: 'slap-toast' }, h('b', {}, x.title), h('span', {}, ` ${x.text}`),
      x.cost > 0 ? h('span', { class: 'slap-meta' }, ` Cost ${usd(x.cost, 0)}.`) : null, x.penalty ? h('span', { class: 'slap-meta' }, ` −${x.penalty} points.`) : null);
    t.title = 'Click to dismiss';
    t.addEventListener('click', () => t.remove());
    host.prepend(t);
    setTimeout(() => t.remove(), 12000);
  }
}

// ---------- shared: order ticket ----------
/**
 * t: { legs: [{ ins, qty }], n, limit } where qty is per one spread (±1 contract, or ±100 shares).
 * onSubmit(legs scaled by n, { perUnit, net }): perUnit is the unsigned limit typed (single leg),
 * net the signed limit for the whole order (positive = debit). Returns { node, refresh } so live
 * prices update without rebuilding the inputs.
 */
function ticketView(t, { quoteFn, nameFn, onSubmit, onChange, idp, impact }) {
  const single = t.legs.length === 1;
  const isStock = single && t.legs[0].ins.type === 'stock';
  const nIn = h('input', { type: 'number', id: `${idp}-n`, min: 1, step: 1, value: t.n, inputmode: 'numeric' });
  const limIn = h('input', { type: 'number', id: `${idp}-limit`, step: 0.01, min: 0, placeholder: 'price', value: t.limit, inputmode: 'decimal' });
  // order type: an explicit choice, not a blank field that means "market"
  if (t.mode !== 'limit') t.mode = 'market';
  const modeBtn = (m, label) => h('button', { type: 'button', 'aria-pressed': String(t.mode === m), onclick: () => setMode(m) }, label);
  const modeSeg = h('div', { class: 'seg fl-mode', role: 'group', 'aria-label': 'Order type' }, modeBtn('market', 'Market'), modeBtn('limit', 'Limit'));
  const limCtl = h('div', { class: 'ctl' });
  const preview = h('p', { class: 'fl-small' });
  const cell = () => { const b = h('b', {}); const sm = h('small', {}); return { b, sm }; };
  const cPrice = cell(), cPrem = cell(), cFees = cell(), cTotal = cell();
  const box = (label, c, cls = '') => h('div', { class: `fl-stat ${cls}` }, h('span', {}, label), c.b, c.sm);
  const summary = h('div', { class: 'fl-order-sum', 'aria-live': 'polite' },
    box(single ? (isStock ? 'Price per share' : 'Price per contract') : 'Net price per spread', cPrice),
    box('Premium', cPrem), box('Fees', cFees), box('Order total', cTotal, 'total'));
  const impBox = h('div', { class: 'fl-impact', 'aria-live': 'polite' });
  let node = null;
  const sendBtn = h('button', { class: 'btn primary', type: 'button' }, 'Send order');
  // per one spread, in per-option dollars (100 shares count as one unit of the share price)
  const net = () => t.legs.reduce((a, l) => {
    const q = quoteFn(l.ins); const m = l.ins.type === 'stock' ? 0.01 : 1;
    return { mid: a.mid + l.qty * q.mid * m, nat: a.nat + l.qty * (l.qty > 0 ? q.ask : q.bid) * m };
  }, { mid: 0, nat: 0 });
  // the mid in whole cents, rounded toward the natural price (up for a debit, down for a credit)
  // so the starting limit is never on the far side of the mid
  const midPrice = () => { const m = net().mid, c = Math.abs(m) * 100; return (m >= 0 ? Math.ceil(c - 1e-9) : Math.floor(c + 1e-9)) / 100; };
  function setMode(m) {
    t.mode = m;
    for (const b of modeSeg.children) b.setAttribute('aria-pressed', String(b.textContent.toLowerCase() === m));
    limCtl.hidden = m !== 'limit';
    if (m === 'limit' && (limIn.value === '' || !(+limIn.value > 0))) limIn.value = midPrice().toFixed(2);
    refresh();
    if (m === 'limit') { limIn.focus(); limIn.select(); }
  }
  const refresh = () => {
    t.n = Math.max(1, Math.round(+nIn.value || 1)); t.limit = limIn.value;
    const { mid, nat } = net();
    const debit = mid >= 0;
    const market = t.mode !== 'limit';
    const badLimit = !market && !(+limIn.value > 0);
    sendBtn.disabled = badLimit;
    if (badLimit) {
      for (const c of [cPrice, cPrem, cFees, cTotal]) { c.b.textContent = '—'; c.sm.textContent = ''; }
      cTotal.b.className = '';
      preview.textContent = 'Enter a limit price above zero, or switch to a market order.';
      sendBtn.textContent = 'Enter a limit price';
      return;
    }
    const contracts = t.legs.filter((l) => l.ins.type !== 'stock').reduce((a, l) => a + Math.abs(l.qty), 0) * t.n;
    const per = market ? Math.abs(nat) : +limIn.value;
    const premium = per * 100 * t.n, fees = contracts * F.PER_CONTRACT_FEE;
    const total = debit ? premium + fees : premium - fees; // cash out if debit, cash in if credit
    const units = isStock ? `${t.n * 100} shares` : `${t.n} × 100`;
    cPrice.b.textContent = `${usd(per)} ${debit ? 'debit' : 'credit'}`;
    cPrice.sm.textContent = market ? 'market: the natural price' : 'your limit';
    cPrem.b.textContent = usd(premium);
    cPrem.sm.textContent = `${units} × ${usd(per)}`;
    cFees.b.textContent = usd(fees);
    cFees.sm.textContent = contracts ? `${contracts} × ${usd(F.PER_CONTRACT_FEE)}` : 'none on shares';
    cTotal.b.textContent = `${debit ? 'You pay' : 'You receive'} ${usd(total)}`;
    cTotal.b.className = debit ? 'neg' : 'pos';
    cTotal.sm.textContent = market && t.n > 1 ? 'estimate: a large order can walk the book' : market ? 'if filled now' : 'if filled at your limit';
    // how far toward the natural price the limit sits: 0 at the mid, 1 at the natural price
    const a = Math.abs(nat - mid) > 1e-9 ? (debit ? per - Math.abs(mid) : Math.abs(mid) - per) / Math.abs(Math.abs(nat) - Math.abs(mid)) : 1;
    preview.textContent = `${single ? 'Mid' : 'Net mid'} ${usd(Math.abs(mid), Math.abs(mid * 100 - Math.round(mid * 100)) > 1e-6 ? 3 : 2)}, natural ${usd(Math.abs(nat))}. `
      + (market ? 'A market order fills now at the natural price.'
        : a >= 0.5 ? 'At this limit it fills now.'
          : a >= 0 ? 'Between the mid and halfway to the natural price: it may fill now or rest.'
            : `Better than the mid: it rests until the market moves to it, and it may never fill.`);
    // live quotes on the leg rows too (the 0DTE clock moves them every minute)
    t.legs.forEach((l, k) => { const td = node?.querySelector(`[data-leg="${k}"]`); if (td) { const q = quoteFn(l.ins); td.textContent = `${usd(q.bid)} × ${usd(q.ask)}`; } });
    if (impact) {
      const im = impact(t.legs.map((l) => ({ ins: l.ins, qty: l.qty * t.n })));
      impBox.replaceChildren(
        h('div', { class: 'fl-impact-h' }, 'What this order ties up'),
        h('div', { class: 'fl-order-sum' }, im.boxes.filter(Boolean).map(([label, value, small, cls]) => h('div', { class: `fl-stat ${cls || ''}` }, h('span', {}, label), h('b', { class: cls === 'total' ? '' : cls || '' }, value), small ? h('small', {}, small) : null))),
        ...(im.error ? [h('p', { class: 'fl-alarm' }, im.error)] : []));
    }
    sendBtn.textContent = `${single ? (t.legs[0].qty > 0 ? 'Buy' : 'Sell') : 'Send'} ${single ? (isStock ? `${t.n * 100} shares` : `${t.n} contract${t.n > 1 ? 's' : ''}`) : `${t.n} spread${t.n > 1 ? 's' : ''}`} · ${debit ? 'pay' : 'receive'} ${usd(total)}`;
  };
  nIn.addEventListener('input', refresh); limIn.addEventListener('input', refresh);
  const rows = t.legs.map((l, k) => {
    const q = quoteFn(l.ins);
    return h('tr', {},
      h('td', {}, h('button', { class: `btn small side-${l.qty > 0 ? 'buy' : 'sell'}`, type: 'button', 'aria-label': `${l.qty > 0 ? 'Buying' : 'Selling'}: switch side`, onclick: () => { l.qty = -l.qty; t.limit = ''; onChange(); } }, l.qty > 0 ? 'Buy' : 'Sell')),
      h('td', {}, `${l.ins.type === 'stock' ? `${Math.abs(l.qty)} ` : ''}${nameFn(l.ins)}`),
      h('td', { class: 'num', 'data-leg': k }, `${usd(q.bid)} × ${usd(q.ask)}`),
      h('td', {}, h('button', { class: 'btn small', type: 'button', 'aria-label': 'Remove this leg', onclick: () => { t.legs.splice(k, 1); t.limit = ''; onChange(); } }, '×')));
  });
  const submit = () => {
    refresh();
    const { mid } = net();
    const legs = t.legs.map((l) => ({ ins: l.ins, qty: l.qty * t.n }));
    if (t.mode === 'limit' && !(+t.limit > 0)) return;
    const typed = t.mode === 'limit' ? +t.limit : undefined;
    onSubmit(legs, { perUnit: typed, net: typed === undefined ? undefined : (mid >= 0 ? 1 : -1) * typed * t.n });
  };
  sendBtn.addEventListener('click', submit);
  limCtl.append(h('label', { for: `${idp}-limit` }, single ? `Limit price${isStock ? ' per share' : ''}` : 'Net limit per spread'), limIn);
  limCtl.hidden = t.mode !== 'limit';
  // a changed leg set clears the limit; refill it at the new mid so limit mode stays usable
  if (t.mode === 'limit' && !(+t.limit > 0)) { limIn.value = midPrice().toFixed(2); t.limit = limIn.value; }
  node = h('div', { class: 'tool fl-ticket' },
    h('div', { class: 'tool-head' }, h('span', { class: 'tool-title' }, single ? 'Order ticket' : `Spread ticket · ${t.legs.length} legs`),
      h('span', { class: 'tool-kind' }, single ? 'click more quotes to build a spread' : 'all legs fill together')),
    h('div', { class: 'legs-wrap' }, h('table', { class: 'legs' }, h('tbody', {}, rows))),
    h('div', { class: 'controls row' },
      h('div', { class: 'ctl' }, h('label', { for: `${idp}-n` }, single ? (isStock ? 'Lots of 100 shares' : 'Contracts') : 'Spreads'), nIn),
      h('div', { class: 'ctl' }, h('span', { class: 'lbl' }, 'Order type'), modeSeg),
      limCtl),
    summary,
    impBox,
    preview,
    h('div', { class: 'tool-actions' },
      sendBtn,
      h('button', { class: 'btn', type: 'button', onclick: () => { t.legs.length = 0; onChange(); } }, 'Clear')));
  refresh();
  return { node, refresh };
}

/** Add a picked leg to the ticket: same option replaces, otherwise up to four legs, else start over. */
function pickLeg(ticket, leg, same) {
  const k = ticket.legs.findIndex(same);
  if (k >= 0) ticket.legs[k] = leg;
  else if (ticket.legs.length && ticket.legs.length < 4) { ticket.legs.push(leg); ticket.limit = ''; }
  else { ticket.legs = [leg]; ticket.n = 1; ticket.limit = ''; }
}

// ---------- turn-based session ----------
function renderSession(main, mission) {
  const first = !mission.generated && !(career.missions[mission.id]?.plays);
  document.title = `${mission.title} · Trading Floor`;
  const s = M.startMission(mission, mission.daily ? mission.seed : newSeed());
  const horizon = mission.chainHorizon || 100;
  const kicker = mission.number ? `Mission ${mission.number}` : mission.daily ? 'Daily Challenge' : `Generated · ${TEMPLATE_NAMES[mission.template] || ''}`;
  let expIdx = 0;
  let briefOpen = true; // stays as the player left it across days
  const ticket = { legs: [], n: 1, limit: '' };
  let msg = '';

  const root = h('div', { class: 'floor' });
  main.replaceChildren(root);
  const header = h('div', { class: 'fl-head' });
  const priceBox = h('div', { class: 'fl-chart' }), posBox = h('div'), logBox = h('div', { class: 'fl-log' });
  const chainBox = h('div'), ticketBox = h('div');
  root.append(header, h('div', { class: 'fl-body' }, h('div', { class: 'fl-left' }, priceBox, posBox, logBox), h('div', { class: 'fl-right' }, ticketBox, chainBox)));
  const chart = lineChart(priceBox, { x: { min: 0, max: 1 }, y: {}, series: [], height: 200 });
  const shown = (e) => e.type === 'exdiv' || e.type === 'earnings';
  const quoteFn = (ins) => { const st = M.sessionState(s); return ins.type === 'stock' ? { bid: st.S - 0.01, ask: st.S + 0.01, mid: st.S } : F.quote(st, ins.K, ins.expiry, ins.type); };
  const nameFn = (ins) => (ins.type === 'stock' ? 'ACME shares' : `ACME ${shortDate(ins.expiry)} ${num(ins.K, 0)} ${ins.type}`);
  const slapThen = (fn) => showSlaps(M.takeFresh(s), fn);

  function draw() {
    const st = M.sessionState(s);
    const day = s.path.days[s.i];
    const prevClose = s.i ? s.path.days[s.i - 1].close : day.close;
    const chg = day.close - prevClose;
    const eq = F.equity(s.acct, st);
    const pnl = F.pnlVsCash(s.acct, st, s.startEquity, s.path.days[0].date);
    const chains = F.chainAt(st, { horizon });
    const upcoming = (mission.market.events || []).filter((e) => e.date >= st.date && shown(e)).map((e) => `${e.type === 'exdiv' ? `ex-dividend ${usd(e.amount)}` : 'earnings after the close'} ${fmtDate(e.date)}`);
    header.replaceChildren(
      h('div', { class: 'fl-title' }, h('a', { href: '#floor' }, 'Trading Floor'), h('span', {}, ` · ${kicker}`), h('b', {}, mission.title)),
      h('div', { class: 'fl-clock' },
        stat('Market', fmtDate(st.date), '', `day ${s.i + 1} of ${s.path.days.length}`),
        stat('ACME', usd(st.S), '', `${chg >= 0 ? '+' : ''}${num(chg, 2)} (${pct(chg / prevClose, 1)})`),
        stat('At-the-money vol', chains[0] ? pct(F.impliedVol(st, Math.round(st.S), chains[0].expiry)) : 'none', '', `level ${pct(st.iv, 1)}`),
        stat('P&L vs cash', signedUsd(pnl, 0), pnl >= 0 ? 'pos' : 'neg', `equity ${usd(eq, 0)}`),
        h('div', { class: 'fl-controls' },
          s.done ? h('button', { class: 'btn primary', type: 'button', onclick: end }, 'See your verdict')
            : [h('button', { class: 'btn primary', type: 'button', onclick: () => { M.step(s); after(); } }, 'Next day'),
              h('button', { class: 'btn', type: 'button', onclick: () => { M.stepToEvent(s); after(); } }, 'Next event'),
              h('button', { class: 'btn', type: 'button', onclick: () => { M.stepToEnd(s); after(); } }, 'To the end')])),
      h('details', { class: 'fl-brief', open: briefOpen, ontoggle: (e) => { briefOpen = e.currentTarget.open; } }, h('summary', {}, 'Mission brief'),
        h('p', {}, mission.brief), h('p', {}, h('b', {}, 'Goal: '), mission.goal),
        Number.isFinite(mission.riskLimit) ? h('p', {}, h('b', {}, 'Risk limit: '), `worst case at most ${usd(mission.riskLimit, 0)}. Breaching it at any close caps your score at 40.`) : null,
        first && mission.hint ? h('p', { class: 'fl-hint' }, h('b', {}, 'First-play hint: '), mission.hint) : null,
        first && upcoming.length ? h('p', {}, h('b', {}, 'Coming up: '), upcoming.join(' · ')) : null,
        first ? null : h('p', { class: 'fl-small' }, 'No hints and no calendar: read the chain, the prices and your positions yourself.'),
        h('p', { class: 'fl-small' }, `Fills: buy at the ask, sell at the bid; a limit near the mid may fill or rest; spreads fill together near the mid. Fees ${usd(F.PER_CONTRACT_FEE)} per contract. Taught in `, h('a', { href: `#${mission.module}` }, `Module ${mission.modules.join(' and ')}`), '.')));

    chart.update({
      x: { min: 0, max: Math.max(1, s.path.days.length - 1), fmt: (v) => { const d = s.path.days[Math.round(v)]; return d ? shortDate(d.date) : ''; } },
      y: { fmt: (v) => '$' + num(v, 0) }, tipY: (v) => usd(v),
      series: [{ name: 'ACME', color: 'var(--ink-2)', points: s.path.days.slice(0, s.i + 1).map((d, k) => [k, d.close]) }],
      markers: first ? (mission.market.events || []).filter(shown).map((e) => ({ x: s.path.days.findIndex((d) => d.date >= e.date), label: e.type === 'exdiv' ? 'Ex-div' : 'Earnings' })).filter((m) => m.x >= 0) : [],
      ariaLabel: 'ACME price so far',
    });

    // positions
    const g = F.positionGreeks(s.acct, st), worst = F.worstCase(s.acct, st), req = F.requirement(s.acct, st), bp = F.buyingPower(s.acct, st);
    const rows = Object.values(s.acct.positions).map((p) => {
      const isStock = p.ins.type === 'stock';
      const q = quoteFn(p.ins);
      const value = p.qty * (isStock ? 1 : F.MULT) * q.mid;
      return h('tr', {},
        h('td', {}, h('span', { class: 'kind-dot', style: `background:var(--${isStock ? 'ink-2' : p.ins.type})` }), isStock ? 'ACME shares' : `${shortDate(p.ins.expiry)} ${num(p.ins.K, 0)} ${p.ins.type}`),
        h('td', {}, int(p.qty)), h('td', {}, isStock ? usd(st.S) : usd(q.mid, 3)), h('td', {}, usd(value, 0)), h('td', { class: value - p.cost >= 0 ? 'pos' : 'neg' }, signedUsd(value - p.cost, 0)),
        h('td', {}, s.done ? '' : h('div', { class: 'fl-rowbtns' },
          h('button', { class: 'btn small', type: 'button', onclick: () => {
            ticket.legs = [{ ins: p.ins, qty: isStock ? -Math.sign(p.qty) * 100 : -Math.sign(p.qty) }];
            ticket.n = isStock ? Math.max(1, Math.round(Math.abs(p.qty) / 100)) : Math.abs(p.qty); ticket.limit = ''; drawTicket();
          } }, 'Close'),
          !isStock && p.qty > 0 ? h('button', { class: 'btn small', type: 'button', onclick: () => { const r = M.act(s, { kind: 'exercise', ins: p.ins, n: p.qty }); msg = r.ok ? `Exercised ${p.qty}.` : r.reason; draw(); slapThen(); } }, 'Exercise') : null)));
    });
    const lim = mission.riskLimit;
    const limitPct = Number.isFinite(lim) ? Math.min(1, (Number.isFinite(worst) ? worst : lim * 2) / lim) : 0;
    const describe = (o) => (o.combo ? `${o.legs.length}-leg spread at ${usd(Math.abs(o.limit))} ${o.limit >= 0 ? 'debit' : 'credit'}` : `${o.qty > 0 ? 'buy' : 'sell'} ${int(Math.abs(o.qty))} ${o.ins.type === 'stock' ? 'shares' : `${num(o.ins.K, 0)} ${o.ins.type}`} at ${usd(o.limit)}`);
    posBox.replaceChildren(h('div', { class: 'tool' },
      h('div', { class: 'tool-head' }, h('span', { class: 'tool-title' }, 'Your positions'), h('span', { class: `tool-kind${bp < 0 ? ' neg' : ''}` }, `cash ${usd(s.acct.cash, 0)} · margin used ${usd(req, 0)} · buying power ${usd(bp, 0)}`)),
      s.acct.marginCall ? h('p', { class: 'fl-alarm', role: 'alert' }, `MARGIN CALL: ${usd(s.acct.marginCall.amount, 0)} short. Cut positions before the next close or the broker liquidates them for you, at the bid and ask.`) : null,
      rows.length ? h('div', { class: 'legs-wrap' }, h('table', { class: 'legs' }, h('thead', {}, h('tr', {}, ['Position', 'Qty', 'Mark', 'Value', 'Open P&L', ''].map((c) => h('th', {}, c)))), h('tbody', {}, rows)))
        : h('p', { class: 'fl-small' }, 'No positions. Pick a quote in the chain to trade.'),
      s.acct.orders.length ? h('div', { class: 'fl-resting' }, h('span', { class: 'fl-small' }, `Resting: ${s.acct.orders.map(describe).join('; ')}. `),
        h('button', { class: 'btn small', type: 'button', onclick: () => { M.act(s, { kind: 'cancel' }); msg = 'Resting orders cancelled.'; draw(); } }, 'Cancel all')) : null,
      h('div', { class: 'stats fl-greeks' },
        ...[['Delta (shares)', num(g.delta, 0)], ['Gamma', num(g.gamma, 1)], ['Theta $/day', signedUsd(g.theta, 0)], ['Vega $/pt', signedUsd(g.vega, 0)]].map(([k, v]) => h('div', { class: 'stat' }, h('span', {}, k), h('b', {}, v))),
        h('div', { class: 'stat' }, h('span', {}, 'Worst case'), h('b', { class: Number.isFinite(lim) && worst > lim ? 'neg' : '' }, Number.isFinite(worst) ? usd(worst, 0) : 'unlimited'))),
      Number.isFinite(lim) ? h('div', { class: 'meter', style: 'margin-top:8px', role: 'meter', 'aria-label': 'Worst case against the risk limit', 'aria-valuenow': Math.round(limitPct * 100), 'aria-valuemin': 0, 'aria-valuemax': 100 },
        h('span', { style: `width:${limitPct * 100}%;background:${limitPct >= 1 ? 'var(--loss)' : 'var(--accent)'}` })) : null));

    // activity
    const optLabel = (ins, n) => `${int(Math.abs(n))} ${num(ins.K, 0)} ${ins.type}${Math.abs(n) > 1 ? 's' : ''}`;
    const items = [
      ...s.acct.fills.map((f) => ({ date: f.date, warn: f.why === 'forced', text: `${f.why === 'preload' ? 'Started with' : f.why === 'forced' ? 'Broker liquidated' : f.qty > 0 ? 'Bought' : 'Sold'} ${f.ins.type === 'stock' ? `${int(Math.abs(f.qty))} shares` : optLabel(f.ins, f.qty)} at ${usd(f.price)}${f.fee ? ` (+${usd(f.fee)} fees)` : ''}` })),
      ...s.acct.events.map((e) => ({ date: e.date, warn: !['dividend', 'expired', 'exercise'].includes(e.type),
        text: e.type === 'dividend' ? `Dividend: ${signedUsd(e.amount)}`
          : e.type === 'expired' ? `${optLabel(e.ins, e.n)} expired worthless`
            : e.type === 'margin call' ? `Margin call: ${usd(e.amount, 0)} short`
              : e.type === 'forced close' ? `Forced close: ${e.ins.type === 'stock' ? `${int(Math.abs(e.n))} shares` : optLabel(e.ins, e.n)} at ${usd(e.price)}`
                : `${e.type === 'early assignment' ? 'Early assignment' : e.type === 'assignment' ? 'Assigned' : 'Exercised'}: ${optLabel(e.ins, e.n)} → ${e.shares > 0 ? '+' : ''}${int(e.shares)} shares, ${signedUsd(e.cash, 0)} cash` })),
    ].sort((a, b) => (a.date < b.date ? 1 : -1));
    const pen = s.slaps.reduce((a, x) => a + (x.penalty || 0), 0);
    logBox.replaceChildren(h('div', { class: 'tool' },
      h('div', { class: 'tool-head' }, h('span', { class: 'tool-title' }, 'Activity'), s.slaps.length ? h('span', { class: 'tool-kind neg' }, `${s.slaps.length} mistake${s.slaps.length > 1 ? 's' : ''}${pen ? `, −${pen} points` : ''}`) : null),
      msg ? h('p', { class: 'fl-msg' }, msg) : null,
      items.length ? h('ol', { class: 'fl-items' }, items.slice(0, 16).map((it) => h('li', { class: it.warn ? 'warn' : '' }, h('span', {}, shortDate(it.date)), it.text))) : h('p', { class: 'fl-small' }, 'Nothing yet.')));

    drawChain(st, chains);
    drawTicket();
  }

  function drawChain(st, chains) {
    if (!chains.length) { chainBox.replaceChildren(h('p', {}, 'No listed expirations left.')); return; }
    expIdx = Math.min(expIdx, chains.length - 1);
    const c = chains[expIdx];
    const pick = (row, type, side) => {
      if (s.done) return;
      pickLeg(ticket, { ins: { type, K: row.K, expiry: c.expiry }, qty: side === 'buy' ? 1 : -1 }, (l) => l.ins.type === type && l.ins.K === row.K && l.ins.expiry === c.expiry);
      drawTicket();
      ticketBox.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
    };
    const cell = (row, type, side) => {
      const v = side === 'buy' ? row[type].ask : row[type].bid;
      return h('td', { class: `q ${side}`, tabindex: 0, role: 'button', 'aria-label': `${side === 'buy' ? 'Buy' : 'Sell'} the ${row.K} ${type} at ${v}`, onclick: () => pick(row, type, side), onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(row, type, side); } } }, v.toFixed(2));
    };
    chainBox.replaceChildren(h('div', { class: 'tool' },
      h('div', { class: 'tool-head' }, h('span', { class: 'tool-title' }, 'ACME chain'), h('span', { class: 'tool-kind' }, 'bid to sell, ask to buy; more clicks build a spread')),
      h('div', { class: 'seg fl-exps', role: 'group', 'aria-label': 'Expiration' }, chains.map((x, k) => h('button', { type: 'button', 'aria-pressed': String(k === expIdx), onclick: () => { expIdx = k; draw(); } }, `${shortDate(x.expiry)} · ${x.dte}d`))),
      h('div', { class: 'chain-wrap', style: 'margin-top:8px' }, h('table', { class: 'chain fl-chain' },
        h('thead', {}, h('tr', {}, h('th', { colspan: 3, class: 'side calls' }, 'Calls'), h('th', {}, ''), h('th', { colspan: 3, class: 'side puts' }, 'Puts')), h('tr', {}, ['Δ', 'Bid', 'Ask', 'Strike', 'Bid', 'Ask', 'Δ'].map((x) => h('th', {}, x)))),
        h('tbody', {}, c.rows.map((row) => h('tr', { class: Math.abs(row.K - st.S) < 2.5 ? 'atm' : '' },
          h('td', { class: 'dim' }, num(row.call.delta, 2)), cell(row, 'call', 'sell'), cell(row, 'call', 'buy'), h('td', { class: 'k' }, num(row.K, 0)),
          cell(row, 'put', 'sell'), cell(row, 'put', 'buy'), h('td', { class: 'dim' }, num(row.put.delta, 2))))))),
      s.done ? null : h('div', { class: 'tool-actions' }, h('button', { class: 'btn small', type: 'button', onclick: () => {
        pickLeg(ticket, { ins: { type: 'stock' }, qty: 100 }, (l) => l.ins.type === 'stock'); drawTicket();
      } }, 'Add 100 ACME shares to the ticket'))));
  }

  function drawTicket() {
    if (!ticket.legs.length || s.done) { ticketBox.replaceChildren(); return; }
    ticketBox.replaceChildren(ticketView(ticket, {
      quoteFn, nameFn, idp: 'fl', onChange: drawTicket,
      impact: (legs) => {
        // try the order at market on a copy of the account: what it holds back and what it can lose
        const st = M.sessionState(s), trial = structuredClone(s.acct);
        const r = legs.length === 1 ? F.placeOrder(trial, st, { ins: legs[0].ins, qty: legs[0].qty }) : F.placeCombo(trial, st, { legs });
        const bp0 = F.buyingPower(s.acct, st), req0 = F.requirement(s.acct, st), w0 = F.worstCase(s.acct, st);
        if (!r.ok) return { boxes: [['Buying power you have', usd(bp0, 0), '', '']], error: `Your broker would refuse this order: ${r.reason}` };
        const bp1 = F.buyingPower(trial, st), req1 = F.requirement(trial, st), w1 = F.worstCase(trial, st);
        const used = bp0 - bp1;
        // long options are paid in full (part of the requirement); margin is what is held beyond that
        const longPaid = legs.reduce((a, l) => a + (l.ins.type !== 'stock' && l.qty > 0 ? l.qty * F.MULT * quoteFn(l.ins).mid : 0), 0);
        const held = req1 - req0 - longPaid;
        const lim = s.mission.riskLimit;
        return {
          boxes: [
            ['Buying power used', usd(Math.max(0, used), 0), used > 0 ? `${usd(bp0, 0)} → ${usd(bp1, 0)} left` : `frees ${usd(-used, 0)}`, 'total'],
            held > 0.5 ? ['Margin held', usd(held, 0), 'cash set aside while the position is open', ''] : held < -0.5 && legs.every((l) => l.qty < 0 || l.ins.type === 'stock') ? ['Margin released', usd(-held, 0), 'no longer set aside', ''] : null,
            ['Account worst case', Number.isFinite(w1) ? usd(w1, 0) : 'Unlimited', Number.isFinite(lim) ? `limit ${usd(lim, 0)}; now ${Number.isFinite(w0) ? usd(w0, 0) : 'unlimited'}` : `now ${Number.isFinite(w0) ? usd(w0, 0) : 'unlimited'}`, !Number.isFinite(w1) || (Number.isFinite(lim) && w1 > lim) ? 'neg' : ''],
          ],
          error: !Number.isFinite(w1) ? 'Short calls without shares or a higher call: a big rise in ACME loses money without any limit.' : Number.isFinite(lim) && w1 > lim ? `This takes your worst case over the ${usd(lim, 0)} risk limit, which caps your score at 40.` : null,
        };
      },
      onSubmit: (legs, lim) => {
        const action = legs.length === 1
          ? { kind: 'order', order: { ins: legs[0].ins, qty: legs[0].qty, ...(lim.perUnit !== undefined ? { limit: lim.perUnit } : {}) } }
          : { kind: 'combo', combo: { legs, ...(lim.net !== undefined ? { limit: lim.net } : {}) } };
        const r = M.act(s, action);
        msg = !r.ok ? r.reason
          : r.filled ? (legs.length > 1 ? `Filled all legs: ${usd(Math.abs(r.price) / Math.max(1, ticket.n))} ${r.price >= 0 ? 'debit' : 'credit'} per spread.` : `Filled at ${usd(r.price)}.`)
            : 'Order resting: it fills on a later day only if the market comes to it.';
        if (r.ok) { ticket.legs = []; ticket.limit = ''; ticket.n = 1; }
        draw(); slapThen();
      },
    }).node);
  }

  function after() { msg = ''; draw(); slapThen(() => { if (s.done) end(); }); }

  function end() {
    root.replaceChildren(h('div', { class: 'tool fl-end' }, h('p', {}, 'Scoring, and replaying your decisions on 120 other market paths…')));
    setTimeout(() => {
      const res = M.finish(s, 120);
      const change = recordResult(mission, res);
      verdict(root, mission, res, change, () => (mission.daily ? renderDaily(main) : mission.generated ? renderGenerated(main) : renderSession(main, mission)), kicker);
    }, 30);
  }

  draw();
}

// ---------- the verdict ----------
function verdict(root, mission, res, change, again, kicker) {
  const histBox = h('div');
  const banner = change.restarted ? ['bad', `CAREER OVER. Your Bankroll fell to half its peak. You start again as ${C.RANKS[0].title} with ${usd(C.START_BANKROLL, 0)}. Your Mission records and history stay.`]
    : change.demoted ? ['bad', `DEMOTED to ${change.demoted}. Your Bankroll fell 25% below where it stood when you reached your Rank.`]
      : change.promoted ? ['good', `PROMOTED to ${change.promoted}. Generated Missions get bigger from here.`]
        : change.streakBroken ? ['bad', 'BLOW-UP. Your streak is gone, and with it the Rank-point multiplier.']
          : null;
  root.replaceChildren(h('div', { class: 'fl-end' },
    h('div', { class: 'eyebrow' }, h('a', { href: '#floor' }, 'Trading Floor'), h('span', {}, kicker)),
    h('h1', { class: 'floor-title' }, mission.title),
    banner ? h('p', { class: `fl-banner ${banner[0]}`, role: 'alert' }, banner[1]) : null,
    h('div', { class: 'fl-score' },
      h('div', {}, h('span', { class: 'fl-big' }, String(res.score)), h('span', { class: 'fl-small' }, ' / 100 Decision Score')),
      h('div', { class: 'stars big', 'aria-label': `${res.stars} of 3 stars` }, starText(res.stars)),
      h('div', { class: 'fl-small' }, 'One star at 60, two at 80, three at 95.')),
    h('ul', { class: 'fl-breakdown' },
      h('li', {}, `Score from your decisions: ${res.raw}`),
      ...res.caps.map((c) => h('li', { class: 'neg' }, `Capped at ${c.cap}: ${c.why}`)),
      res.penalty ? h('li', { class: 'neg' }, `−${res.penalty} for mistakes`) : null,
      h('li', {}, h('b', {}, `Final: ${res.score}`))),
    h('div', { class: 'stats fl-parts' },
      ...['objective', 'execution', 'risk'].filter((k) => mission.weights[k]).map((k) => h('div', { class: 'stat' }, h('span', {}, `${k[0].toUpperCase() + k.slice(1)} (${Math.round(mission.weights[k] * 100)}%)`), h('b', {}, `${Math.round(res.parts[k] * 100)}/100`))),
      h('div', { class: 'stat' }, h('span', {}, 'Your decisions on this path'), h('b', { class: res.decisionPnl >= 0 ? 'pos' : 'neg' }, signedUsd(res.decisionPnl, 0))),
      h('div', { class: 'stat' }, h('span', {}, 'Expected value of your decisions'), h('b', { class: res.ev >= 0 ? 'pos' : 'neg' }, signedUsd(res.ev, 0)))),
    h('h2', { class: 'fl-h2' }, 'Career'),
    change.counted === false ? h('p', {}, 'You already played today\'s Daily Challenge, so this attempt was practice and changed nothing.')
      : h('ul', { class: 'fl-notes' },
        h('li', {}, `Bankroll ${usd(change.bankrollBefore, 0)} → ${usd(career.bankroll, 0)} (${signedUsd(career.bankroll - change.bankrollBefore, 0)}, what your decisions made on this path).`),
        h('li', {}, `Rank points +${change.rpGained}${change.multiplier > 1 ? ` (streak ×${change.multiplier.toFixed(2)})` : ''}${change.rpGained === 0 && !change.blowUp ? ': only the part of a score above 50 earns Rank points' : ''}. You are a ${C.RANKS[career.rank].title.toLowerCase()} with a streak of ${career.streak}.`),
        change.blowUp ? h('li', { class: 'neg' }, 'Blow-up: a score under 40, a risk breach, or a loss over 10% of your Bankroll.') : null),
    h('h2', { class: 'fl-h2' }, 'What happened'),
    h('ul', { class: 'fl-notes' }, res.notes.map((n) => h('li', {}, n))),
    res.slaps.length ? [h('h2', { class: 'fl-h2' }, `Mistakes (${res.slaps.length})`),
      h('ul', { class: 'fl-notes' }, res.slaps.map((x) => h('li', {}, h('b', {}, `${x.date}: ${x.title}. `), x.text, ' ', x.module ? h('a', { href: `#${x.module}` }, `Module ${moduleNum(x.module)}`) : null, x.penalty ? ` (−${x.penalty})` : '')))] : null,
    h('h2', { class: 'fl-h2' }, `Replay: your decisions on ${res.replay.n} other market paths`),
    h('p', { class: 'fl-small' }, `Average ${signedUsd(res.replay.mean, 0)}; the middle 80% fell between ${signedUsd(res.replay.p10, 0)} and ${signedUsd(res.replay.p90, 0)}. Your actual result beat ${Math.round(res.replay.rank * 100)}% of them: that part was the market, not you.`),
    histBox,
    h('div', { class: 'tool-actions', style: 'margin-top:16px' },
      h('button', { class: 'btn primary', type: 'button', onclick: again }, mission.generated && !mission.daily ? 'Next generated Mission' : mission.daily ? 'Practice it again' : 'Play again on a new market'),
      h('a', { class: 'btn', href: '#floor' }, 'Trading Floor'),
      h('a', { class: 'btn', href: `#${mission.module}` }, `Review Module ${mission.modules[0]}`))));
  const xs = res.replay.results;
  const lo = Math.min(...xs, res.pnl), hi = Math.max(...xs, res.pnl);
  const bins = 14, w = (hi - lo) / bins || 1;
  const counts = Array(bins).fill(0);
  for (const x of xs) counts[Math.min(bins - 1, Math.floor((x - lo) / w))]++;
  const yours = Math.min(bins - 1, Math.floor((res.pnl - lo) / w));
  barChart(histBox, {
    bars: counts.map((c, k) => ({ label: usd(lo + (k + 0.5) * w, 0), value: c, color: k === yours ? 'var(--accent)' : (lo + (k + 0.5) * w) >= 0 ? 'var(--gain)' : 'var(--loss)', series: k === yours ? 'paths (yours is in this bar)' : 'paths', extra: `${usd(lo + k * w, 0)} to ${usd(lo + (k + 1) * w, 0)}` })),
    y: { fmt: (v) => num(v, 0) }, xLabel: 'Result on each replayed path (teal bar: where your own result fell)', height: 220,
  });
  window.scrollTo(0, 0);
}

// ---------- Mission 12: real time ----------
function renderZeroDTE(main) {
  const mission = Z.ZERO_DTE;
  const first = !(career.missions[mission.id]?.plays);
  document.title = `${mission.title} · Trading Floor`;
  const s = Z.start(newSeed());
  const ticket = { legs: [], n: 1, limit: '' };
  let timer = null, speed = 1000, msg = '', pressing = false;
  const root = h('div', { class: 'floor' });
  main.replaceChildren(root);
  const quoteFn = (ins) => I.quote(Z.state(s), ins.K, ins.type);
  const nameFn = (ins) => `HBR 0DTE ${num(ins.K, 0)} ${ins.type}`;

  const speedSeg = h('div', { class: 'seg', role: 'group', 'aria-label': 'Clock speed' },
    h('button', { type: 'button', 'aria-pressed': 'true', onclick: (e) => setSpeed(1000, e.currentTarget) }, '1 market minute per second'),
    h('button', { type: 'button', 'aria-pressed': 'false', onclick: (e) => setSpeed(2000, e.currentTarget) }, '1 per 2 seconds'));
  function setSpeed(ms, btn) { speed = ms; for (const b of speedSeg.children) b.setAttribute('aria-pressed', String(b === btn)); }
  root.append(h('div', { class: 'fl-end' },
    h('div', { class: 'eyebrow' }, h('a', { href: '#floor' }, 'Trading Floor'), h('span', {}, 'Mission 12 · real time')),
    h('h1', { class: 'floor-title' }, mission.title),
    h('p', {}, mission.brief), h('p', {}, h('b', {}, 'Goal: '), mission.goal),
    first ? h('p', { class: 'fl-hint' }, h('b', {}, 'First-play hint: '), mission.hint) : h('p', { class: 'fl-small' }, 'No hints on replays.'),
    h('p', { class: 'fl-small' }, 'Once the clock starts it does not pause, even while you read a mistake. Taught in ', h('a', { href: `#${mission.module}` }, `Module ${mission.modules[0]}`), '.'),
    speedSeg,
    h('div', { class: 'tool-actions', style: 'margin-top:14px' }, h('button', { class: 'btn primary', type: 'button', onclick: begin }, 'Start the clock at 12:00'))));

  const header = h('div', { class: 'fl-head' }), toasts = h('div', { class: 'slap-toasts', role: 'log', 'aria-live': 'assertive' });
  const priceBox = h('div', { class: 'fl-chart' }), posBox = h('div'), chainBox = h('div'), ticketBox = h('div');
  let chart = null, ticketRefresh = null;
  root.addEventListener('pointerdown', () => { pressing = true; });
  window.addEventListener('pointerup', () => { pressing = false; });

  function begin() {
    root.replaceChildren(header, toasts, h('div', { class: 'fl-body' }, h('div', { class: 'fl-left' }, priceBox, posBox), h('div', { class: 'fl-right' }, ticketBox, chainBox)));
    chart = lineChart(priceBox, { x: { min: 0, max: 240 }, y: {}, series: [], height: 180 });
    drawTicket();
    draw(true);
    timer = setInterval(() => {
      if (!root.isConnected) { clearInterval(timer); return; }
      Z.tick(s);
      toastSlaps(toasts, Z.takeFresh(s));
      draw(false);
      ticketRefresh?.();
      if (s.done) { clearInterval(timer); ticketBox.replaceChildren(); setTimeout(end, 800); }
    }, speed);
  }

  function draw(force) {
    const st = Z.state(s);
    const S0 = s.path.minutes[0].S;
    const eq = I.equity(s.acct, st), pnl = eq - mission.cash;
    const worst = I.worstCase(s.acct, st), g = I.greeks(s.acct, st);
    header.replaceChildren(
      h('div', { class: 'fl-title' }, h('a', { href: '#floor' }, 'Trading Floor'), h('span', {}, ' · Mission 12'), h('b', {}, mission.title)),
      h('div', { class: 'fl-clock' },
        stat('Time', I.clock(st.m), st.m >= I.CLOSE_MIN - 30 ? 'neg' : '', s.done ? 'settled' : `${I.CLOSE_MIN - st.m} minutes to settlement`),
        stat('HBR', num(st.S, 2), '', `${st.S >= S0 ? '+' : ''}${num(st.S - S0, 2)} (${pct(st.S / S0 - 1, 2)})`),
        stat('At-the-money vol', pct(st.iv, 1), '', 'implied, same day'),
        stat('P&L', signedUsd(pnl, 0), pnl >= 0 ? 'pos' : 'neg', `equity ${usd(eq, 0)}`),
        stat('Worst case', Number.isFinite(worst) ? usd(worst, 0) : 'unlimited', worst > mission.riskLimit ? 'neg' : '', `limit ${usd(mission.riskLimit, 0)}`)),
      msg ? h('p', { class: 'fl-msg' }, msg) : null);
    chart.update({
      x: { min: 0, max: 240, fmt: (v) => I.clock(I.OPEN_MIN + Math.round(v)) }, y: { fmt: (v) => num(v, 0) }, tipY: (v) => num(v, 2),
      series: [{ name: 'HBR', color: 'var(--ink-2)', points: s.path.minutes.slice(0, s.i + 1).map((m, k) => [k, m.S]) }], ariaLabel: 'HBR this afternoon',
    });
    // while a button is held down, don't replace it under the pointer (the click would be lost)
    if (pressing && !force) return;
    const focusLabel = document.activeElement?.getAttribute?.('aria-label');
    const rows = Object.values(s.acct.positions).map((p) => {
      const q = I.quote(st, p.ins.K, p.ins.type);
      return h('tr', {}, h('td', {}, `${num(p.ins.K, 0)} ${p.ins.type}`), h('td', {}, int(p.qty)), h('td', {}, usd(q.mid)), h('td', {}, usd(p.qty * 100 * q.mid, 0)),
        h('td', {}, s.done ? '' : h('button', { class: 'btn small', type: 'button', 'aria-label': `Close the ${p.ins.K} ${p.ins.type}`, onclick: () => { ticket.legs = [{ ins: p.ins, qty: -Math.sign(p.qty) }]; ticket.n = Math.abs(p.qty); ticket.limit = ''; drawTicket(); } }, 'Close')));
    });
    posBox.replaceChildren(h('div', { class: 'tool' },
      h('div', { class: 'tool-head' }, h('span', { class: 'tool-title' }, 'Positions'), h('span', { class: 'tool-kind' }, `cash ${usd(s.acct.cash, 0)}`)),
      rows.length ? h('div', { class: 'legs-wrap' }, h('table', { class: 'legs' }, h('thead', {}, h('tr', {}, ['Option', 'Qty', 'Mark', 'Value', ''].map((x) => h('th', {}, x)))), h('tbody', {}, rows))) : h('p', { class: 'fl-small' }, 'No positions.'),
      s.acct.orders.length ? h('div', { class: 'fl-resting' }, h('span', { class: 'fl-small' }, `${s.acct.orders.length} resting order${s.acct.orders.length > 1 ? 's' : ''}. `), h('button', { class: 'btn small', type: 'button', onclick: () => { Z.cancelAll(s); msg = 'Resting orders cancelled.'; draw(true); } }, 'Cancel all')) : null,
      h('div', { class: 'stats fl-greeks' },
        ...[['Delta $/pt', num(g.delta, 0)], ['Gamma', num(g.gamma, 1)], ['Theta $/min', signedUsd(g.thetaMin, 2)]].map(([k, v]) => h('div', { class: 'stat' }, h('span', {}, k), h('b', {}, v))))));
    const strikes = I.strikesAt(st, 8);
    const cell = (K, type, side) => {
      const q = I.quote(st, K, type), v = side === 'buy' ? q.ask : q.bid;
      const pick = () => {
        if (s.done) return;
        pickLeg(ticket, { ins: { type, K }, qty: side === 'buy' ? 1 : -1 }, (l) => l.ins.type === type && l.ins.K === K);
        drawTicket();
      };
      return h('td', { class: `q ${side}`, tabindex: 0, role: 'button', 'aria-label': `${side === 'buy' ? 'Buy' : 'Sell'} the ${K} ${type}`, title: `${side === 'buy' ? 'Buy' : 'Sell'} at ${v.toFixed(2)}`, onclick: pick, onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } } }, v.toFixed(2));
    };
    chainBox.replaceChildren(h('div', { class: 'tool' },
      h('div', { class: 'tool-head' }, h('span', { class: 'tool-title' }, 'HBR same-day chain'), h('span', { class: 'tool-kind' }, 'cash-settled at 4:00 p.m.')),
      h('div', { class: 'chain-wrap' }, h('table', { class: 'chain fl-chain' },
        h('thead', {}, h('tr', {}, h('th', { colspan: 2, class: 'side calls' }, 'Calls'), h('th', {}, ''), h('th', { colspan: 2, class: 'side puts' }, 'Puts')), h('tr', {}, ['Bid', 'Ask', 'Strike', 'Bid', 'Ask'].map((x) => h('th', {}, x)))),
        h('tbody', {}, strikes.map((K) => h('tr', { class: Math.abs(K - st.S) < 2.5 ? 'atm' : '' }, cell(K, 'call', 'sell'), cell(K, 'call', 'buy'), h('td', { class: 'k' }, num(K, 0)), cell(K, 'put', 'sell'), cell(K, 'put', 'buy'))))))));
    if (focusLabel) root.querySelector(`[aria-label="${CSS.escape(focusLabel)}"]`)?.focus({ preventScroll: true });
  }

  function drawTicket() {
    if (!ticket.legs.length || s.done) { ticketBox.replaceChildren(); ticketRefresh = null; return; }
    const v = ticketView(ticket, {
      quoteFn, nameFn, idp: 'zd', onChange: drawTicket,
      impact: (legs) => {
        const st = Z.state(s), trial = structuredClone(s.acct);
        const r = I.placeOrder(trial, st, { legs });
        const w0 = I.worstCase(s.acct, st), eq = I.equity(s.acct, st);
        if (!r.ok) {
          // what the worst case would have been, so the refusal has a number
          const hyp = structuredClone(s.acct);
          for (const l of legs) { const k = `${l.ins.type}:${l.ins.K}`; hyp.positions[k] = { ins: l.ins, qty: (hyp.positions[k]?.qty || 0) + l.qty }; }
          const wh = I.worstCase(hyp, st);
          return { boxes: [['Equity', usd(eq, 0), 'what you can lose at most', ''], Number.isFinite(wh) ? ['Worst case with this order', usd(wh, 0), `limit ${usd(mission.riskLimit, 0)}`, 'neg'] : null],
            error: `This order would be refused: ${r.reason}${Number.isFinite(wh) && wh > eq ? ' Buy a further out-of-the-money option in the same order to cap the loss.' : ''}` };
        }
        const w1 = I.worstCase(trial, st);
        return {
          boxes: [
            ['Account worst case', usd(w1, 0), `now ${usd(w0, 0)}; limit ${usd(mission.riskLimit, 0)}`, w1 > mission.riskLimit ? 'neg' : 'total'],
            ['Cash after', usd(trial.cash, 0), `now ${usd(s.acct.cash, 0)}`, ''],
          ],
          error: w1 > mission.riskLimit ? `This takes your worst case over the ${usd(mission.riskLimit, 0)} limit, which caps your score at 40.` : null,
        };
      },
      onSubmit: (legs, lim) => {
        const r = Z.act(s, { legs, ...(lim.net !== undefined ? { limit: lim.net } : {}) });
        msg = !r.ok ? r.reason
          : r.filled ? `${I.clock(Z.state(s).m)}: filled at ${usd(Math.abs(r.price) / Math.max(1, ticket.n))} ${r.price >= 0 ? 'debit' : 'credit'}${legs.length > 1 ? ' per spread' : ''}.`
            : 'Order resting: it fills in a later minute only if the market comes to it.';
        if (r.ok) { ticket.legs = []; ticket.limit = ''; ticket.n = 1; }
        toastSlaps(toasts, Z.takeFresh(s));
        drawTicket(); draw(true);
      },
    });
    ticketBox.replaceChildren(v.node);
    ticketRefresh = v.refresh;
  }

  function end() {
    root.replaceChildren(h('div', { class: 'tool fl-end' }, h('p', {}, 'Settled at 4:00 p.m. Replaying your orders on 120 other afternoons…')));
    setTimeout(() => {
      const res = Z.finish(s, 120);
      const change = recordResult(mission, res);
      verdict(root, mission, res, change, () => renderZeroDTE(main), 'Mission 12 · real time');
    }, 30);
  }
}
