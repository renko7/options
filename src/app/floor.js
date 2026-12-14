// Trading Floor UI: the Missions list and the play screen. Engine: lib/floor.js, lib/missions.js.
import * as F from './lib/floor.js';
import * as M from './lib/missions.js';
import { usd, signedUsd, num, pct, int, longDate } from './lib/index.js';
import { lineChart, barChart } from './charts.js';
import { h } from './tools/ui.js';
import * as store from './store.js';

// ---------- saved Mission record (Claude account only) ----------
let record = { missions: {} };
const recordReady = store.load('floor').then((r) => { if (r && r.missions) record = { missions: { ...r.missions, ...record.missions } }; });
function saveResult(id, res) {
  const r = record.missions[id] || { best: 0, stars: 0, plays: 0 };
  r.plays += 1;
  r.best = Math.max(r.best, res.score);
  r.stars = Math.max(r.stars, res.stars);
  r.last = { score: res.score, pnl: Math.round(res.pnl), at: new Date().toISOString().slice(0, 10) };
  record.missions[id] = r;
  store.save('floor', record, 0);
}

const PHASE2 = [
  [2, 'Getting filled', 2], [4, 'Stay neutral', 5], [7, 'The margin call', 8], [8, 'Three months of covered calls', 9],
  [9, 'Protect the gain', 9], [10, 'Defined-risk bull', 10], [11, 'The range trade', 11], [12, 'The 0DTE afternoon', 13],
];
const starText = (n) => '★★★'.slice(0, n) + '☆☆☆'.slice(0, 3 - n);
const fmtDate = (iso) => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });

// ---------- Missions list ----------
export async function renderFloorHome(main) {
  document.title = 'Trading Floor · Options Desk Manual';
  const draw = () => {
    const st = store.storeStatus();
    const cards = M.MISSIONS.map((m) => {
      const r = record.missions[m.id];
      return h('a', { class: 'mission-card', href: `#mission-${m.id}` },
        h('span', { class: 'mc-num' }, `Mission ${m.number}`),
        h('b', {}, m.title),
        h('span', { class: 'mc-brief' }, m.goal),
        h('span', { class: 'mc-meta' }, h('span', { class: 'stars', 'aria-label': `${r?.stars || 0} of 3 stars` }, starText(r?.stars || 0)),
          r ? ` Best ${r.best} · played ${r.plays}×` : ' Not played yet', ` · after Module ${m.modules.join(' and ')}`));
    });
    const soon = PHASE2.map(([n, t, mod]) => h('div', { class: 'mission-card soon' }, h('span', { class: 'mc-num' }, `Mission ${n}`), h('b', {}, t), h('span', { class: 'mc-meta' }, `In preparation · after Module ${mod}`)));
    main.replaceChildren(h('div', { class: 'floor-home' },
      h('div', { class: 'eyebrow' }, 'Practice'),
      h('h1', { class: 'floor-title' }, 'Trading Floor'),
      h('p', { class: 'lede' }, 'Trade ACME options through simulated weeks and live with the consequences: fills at the bid and ask, fees, margin, dividends, early assignment, earnings and expiration. Each Mission is graded on your decisions, then replayed across many market paths to show what those decisions really produced.'),
      h('p', { class: 'floor-save' }, st === 'ready' ? 'Your Mission results are saved to your Claude account.' : st === 'connecting' ? 'Connecting to your Claude account…' : 'Sign in to claude.ai to save Mission results; nothing is saved in this visit.'),
      h('div', { class: 'mission-grid' }, cards, soon)));
  };
  draw();
  recordReady.then(draw);
}

// ---------- play screen ----------
export function renderMission(main, id) {
  const mission = M.missionById(id);
  if (!mission) { main.replaceChildren(h('p', {}, 'That Mission does not exist.')); return; }
  document.title = `${mission.title} · Trading Floor`;
  const seed = crypto.getRandomValues(new Uint32Array(1))[0] % 1e9;
  const s = M.startMission(mission, seed);
  let expIdx = 0;
  let ticket = null; // { ins, side, qty, limit }
  let msg = '';

  const root = h('div', { class: 'floor' });
  main.replaceChildren(root);

  const header = h('div', { class: 'fl-head' });
  const left = h('div', { class: 'fl-left' });
  const right = h('div', { class: 'fl-right' });
  const priceBox = h('div', { class: 'fl-chart' });
  const posBox = h('div');
  const logBox = h('div', { class: 'fl-log' });
  const chainBox = h('div');
  const ticketBox = h('div');
  left.append(priceBox, posBox, logBox);
  right.append(chainBox, ticketBox);
  root.append(header, h('div', { class: 'fl-body' }, left, right));
  const chart = lineChart(priceBox, { x: { min: 0, max: 1 }, y: {}, series: [], height: 200 });

  function draw() {
    const st = M.sessionState(s);
    const day = s.path.days[s.i];
    const prevClose = s.i ? s.path.days[s.i - 1].close : day.close;
    const chg = day.close - prevClose;
    const eq = F.equity(s.acct, st);
    const pnl = F.pnlVsCash(s.acct, st, s.startEquity, s.path.days[0].date);
    const upcoming = (mission.market.events || []).filter((e) => e.date >= st.date && e.type !== 'regime').map((e) => `${e.type === 'exdiv' ? `Ex-dividend $${num(e.amount, 2)}` : 'Earnings after the close'} ${fmtDate(e.date)}`);

    // header
    header.replaceChildren(
      h('div', { class: 'fl-title' }, h('a', { href: '#floor' }, 'Trading Floor'), h('span', {}, ` · Mission ${mission.number}`), h('b', {}, mission.title)),
      h('div', { class: 'fl-clock' },
        h('div', { class: 'fl-stat' }, h('span', {}, 'Market'), h('b', {}, fmtDate(st.date)), h('small', {}, `day ${s.i + 1} of ${s.path.days.length}`)),
        h('div', { class: 'fl-stat' }, h('span', {}, 'ACME'), h('b', {}, usd(st.S)), h('small', { class: chg >= 0 ? 'pos' : 'neg' }, `${chg >= 0 ? '+' : ''}${num(chg, 2)} (${pct(chg / prevClose, 1)})`)),
        h('div', { class: 'fl-stat' }, h('span', {}, 'At-the-money vol'), h('b', {}, pct(F.impliedVol(st, Math.round(st.S), chainExps(st)[0] || st.date))), h('small', {}, `level ${pct(st.iv, 1)}`)),
        h('div', { class: 'fl-stat' }, h('span', {}, 'P&L vs cash'), h('b', { class: pnl >= 0 ? 'pos' : 'neg' }, signedUsd(pnl, 0)), h('small', {}, `equity ${usd(eq, 0)}`)),
        h('div', { class: 'fl-controls' },
          s.done ? h('button', { class: 'btn primary', type: 'button', onclick: () => end() }, 'See your score')
            : [h('button', { class: 'btn primary', type: 'button', onclick: () => { M.step(s); after(); } }, 'Next day'),
              h('button', { class: 'btn', type: 'button', onclick: () => { M.stepToEvent(s); after(); } }, 'Next event'),
              h('button', { class: 'btn', type: 'button', onclick: () => { M.stepToEnd(s); after(); } }, 'To the end')])),
      h('details', { class: 'fl-brief', open: s.i === 0 }, h('summary', {}, 'Mission brief'),
        h('p', {}, mission.brief), h('p', {}, h('b', {}, 'Goal: '), mission.goal),
        Number.isFinite(mission.riskLimit) ? h('p', {}, h('b', {}, 'Risk limit: '), `worst case at most ${usd(mission.riskLimit, 0)}`) : null,
        upcoming.length ? h('p', {}, h('b', {}, 'Coming up: '), upcoming.join(' · ')) : null,
        h('p', { class: 'fl-small' }, `Fills: buy at the ask, sell at the bid, or rest a limit order. Fees ${usd(F.PER_CONTRACT_FEE)} per contract. Learned in `, h('a', { href: `#${mission.module}` }, `Module ${mission.modules.join(' and ')}`), '.')));

    // price chart
    const pts = s.path.days.slice(0, s.i + 1).map((d, k) => [k, d.close]);
    chart.update({
      x: { min: 0, max: Math.max(1, s.path.days.length - 1), fmt: (v) => { const d = s.path.days[Math.round(v)]; return d ? fmtDate(d.date).replace(/^\w+, /, '') : ''; } },
      y: { fmt: (v) => '$' + num(v, 0) },
      tipY: (v) => usd(v),
      series: [{ name: 'ACME', color: 'var(--ink-2)', points: pts }],
      markers: (mission.market.events || []).filter((e) => e.type !== 'regime').map((e) => ({ x: s.path.days.findIndex((d) => d.date >= e.date), label: e.type === 'exdiv' ? 'Ex-div' : 'Earnings' })).filter((m) => m.x >= 0),
      ariaLabel: 'ACME price so far',
    });

    // positions
    const g = F.positionGreeks(s.acct, st);
    const worst = F.worstCase(s.acct, st);
    const req = F.requirement(s.acct, st);
    const rows = Object.values(s.acct.positions).map((p) => {
      const isStock = p.ins.type === 'stock';
      const q = isStock ? { mid: st.S, bid: st.S, ask: st.S } : F.quote(st, p.ins.K, p.ins.expiry, p.ins.type);
      const mult = isStock ? 1 : F.MULT;
      const value = p.qty * mult * q.mid;
      const open = value - p.cost;
      const name = isStock ? 'ACME shares' : `${fmtDate(p.ins.expiry).replace(/^\w+, /, '')} ${num(p.ins.K, 0)} ${p.ins.type}`;
      return h('tr', {},
        h('td', {}, h('span', { class: 'kind-dot', style: `background:var(--${isStock ? 'ink-2' : p.ins.type})` }), name),
        h('td', {}, int(p.qty)), h('td', {}, isStock ? usd(st.S) : usd(q.mid, 3)), h('td', {}, usd(value, 0)), h('td', { class: open >= 0 ? 'pos' : 'neg' }, signedUsd(open, 0)),
        h('td', {}, s.done ? '' : [
          h('button', { class: 'btn small', type: 'button', onclick: () => { ticket = { ins: p.ins, qty: -p.qty, limit: '' }; draw(); } }, 'Close'),
          !isStock && p.qty > 0 ? h('button', { class: 'btn small', type: 'button', onclick: () => { const r = M.act(s, { kind: 'exercise', ins: p.ins, n: p.qty }); msg = r.ok ? `Exercised ${p.qty} ${name}.` : r.reason; draw(); } }, 'Exercise') : null]));
    });
    const limitPct = Number.isFinite(mission.riskLimit) ? Math.min(1, (Number.isFinite(worst) ? worst : mission.riskLimit * 2) / mission.riskLimit) : 0;
    posBox.replaceChildren(h('div', { class: 'tool' },
      h('div', { class: 'tool-head' }, h('span', { class: 'tool-title' }, 'Your positions'), h('span', { class: 'tool-kind' }, `cash ${usd(s.acct.cash, 0)} · margin used ${usd(req, 0)} · buying power ${usd(F.buyingPower(s.acct, st), 0)}`)),
      rows.length ? h('div', { class: 'legs-wrap' }, h('table', { class: 'legs' }, h('thead', {}, h('tr', {}, ['Position', 'Qty', 'Mark', 'Value', 'Open P&L', ''].map((c) => h('th', {}, c)))), h('tbody', {}, rows))) : h('p', { class: 'fl-small' }, 'No positions. Pick a quote in the chain to trade.'),
      h('div', { class: 'stats', style: 'grid-template-columns:repeat(auto-fill,minmax(120px,1fr));margin-top:10px' },
        h('div', { class: 'stat' }, h('span', {}, 'Delta (shares)'), h('b', {}, num(g.delta, 0))),
        h('div', { class: 'stat' }, h('span', {}, 'Gamma'), h('b', {}, num(g.gamma, 1))),
        h('div', { class: 'stat' }, h('span', {}, 'Theta $/day'), h('b', {}, signedUsd(g.theta, 0))),
        h('div', { class: 'stat' }, h('span', {}, 'Vega $/pt'), h('b', {}, signedUsd(g.vega, 0))),
        h('div', { class: 'stat' }, h('span', {}, 'Worst case'), h('b', { class: Number.isFinite(mission.riskLimit) && worst > mission.riskLimit ? 'neg' : '' }, Number.isFinite(worst) ? usd(worst, 0) : 'unlimited'))),
      Number.isFinite(mission.riskLimit) ? h('div', { class: 'meter', style: 'margin-top:8px', role: 'meter', 'aria-label': 'Worst case against the risk limit', 'aria-valuenow': Math.round(limitPct * 100), 'aria-valuemin': 0, 'aria-valuemax': 100 }, h('span', { style: `width:${limitPct * 100}%;background:${limitPct >= 1 ? 'var(--loss)' : 'var(--accent)'}` })) : null));

    // activity log
    const items = [
      ...s.acct.fills.map((f) => ({ date: f.date, text: `${f.why === 'preload' ? 'Started with' : f.qty > 0 ? 'Bought' : 'Sold'} ${Math.abs(f.qty)} ${f.ins.type === 'stock' ? 'shares' : `${num(f.ins.K, 0)} ${f.ins.type}${Math.abs(f.qty) > 1 ? 's' : ''}`} at ${usd(f.price)}${f.fee ? ` (+${usd(f.fee)} fees)` : ''}` })),
      ...s.acct.events.map((e) => ({ date: e.date, text: e.type === 'dividend' ? `Dividend: ${signedUsd(e.amount)}` : e.type === 'expired' ? `${int(Math.abs(e.n))} ${num(e.ins.K, 0)} ${e.ins.type}${Math.abs(e.n) > 1 ? 's' : ''} expired worthless` : `${e.type === 'early assignment' ? 'Early assignment' : e.type === 'assignment' ? 'Assigned' : 'Exercised'}: ${int(Math.abs(e.n))} ${num(e.ins.K, 0)} ${e.ins.type}${Math.abs(e.n) > 1 ? 's' : ''} → ${e.shares > 0 ? '+' : ''}${int(e.shares)} shares, ${signedUsd(e.cash, 0)} cash`, warn: e.type !== 'dividend' && e.type !== 'expired' })),
    ].sort((a, b) => (a.date < b.date ? 1 : -1));
    logBox.replaceChildren(h('div', { class: 'tool' }, h('div', { class: 'tool-head' }, h('span', { class: 'tool-title' }, 'Activity')),
      msg ? h('p', { class: 'fl-msg' }, msg) : null,
      items.length ? h('ol', { class: 'fl-items' }, items.slice(0, 14).map((it) => h('li', { class: it.warn ? 'warn' : '' }, h('span', {}, fmtDate(it.date)), it.text))) : h('p', { class: 'fl-small' }, 'Nothing yet.')));

    drawChain(st);
    drawTicket(st);
  }

  function chainExps(st) { return F.chainAt(st).map((c) => c.expiry); }

  function drawChain(st) {
    const chains = F.chainAt(st);
    if (!chains.length) { chainBox.replaceChildren(h('p', {}, 'No listed expirations left.')); return; }
    expIdx = Math.min(expIdx, chains.length - 1);
    const c = chains[expIdx];
    const tabs = h('div', { class: 'seg', role: 'group', 'aria-label': 'Expiration' }, chains.map((x, k) => h('button', { type: 'button', 'aria-pressed': String(k === expIdx), onclick: () => { expIdx = k; draw(); } }, `${fmtDate(x.expiry).replace(/^\w+, /, '')} · ${x.dte}d`)));
    const pick = (row, type, side) => { if (s.done) return; ticket = { ins: { type, K: row.K, expiry: c.expiry }, qty: side === 'buy' ? 1 : -1, limit: '' }; draw(); };
    const cell = (row, type, side) => {
      const q = row[type];
      const v = side === 'buy' ? q.ask : q.bid;
      return h('td', { class: `q ${side}`, tabindex: 0, role: 'button', 'aria-label': `${side === 'buy' ? 'Buy' : 'Sell'} the ${row.K} ${type} at ${v}`, onclick: () => pick(row, type, side), onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(row, type, side); } } }, v.toFixed(2));
    };
    const tb = h('tbody', {}, c.rows.map((row) => h('tr', { class: Math.abs(row.K - st.S) < 2.5 ? 'atm' : '' },
      h('td', { class: 'dim' }, num(row.call.delta, 2)), cell(row, 'call', 'sell'), cell(row, 'call', 'buy'),
      h('td', { class: 'k' }, num(row.K, 0)),
      cell(row, 'put', 'sell'), cell(row, 'put', 'buy'), h('td', { class: 'dim' }, num(row.put.delta, 2)))));
    chainBox.replaceChildren(h('div', { class: 'tool' },
      h('div', { class: 'tool-head' }, h('span', { class: 'tool-title' }, 'ACME chain'), h('span', { class: 'tool-kind' }, 'click a bid to sell, an ask to buy')), tabs,
      h('div', { class: 'chain-wrap', style: 'margin-top:8px' }, h('table', { class: 'chain fl-chain' },
        h('thead', {}, h('tr', {}, h('th', { colspan: 3, class: 'side calls' }, 'Calls'), h('th', {}, ''), h('th', { colspan: 3, class: 'side puts' }, 'Puts')),
          h('tr', {}, ['Δ', 'Bid', 'Ask', 'Strike', 'Bid', 'Ask', 'Δ'].map((x) => h('th', {}, x)))), tb))));
  }

  function drawTicket(st) {
    if (!ticket || s.done) { ticketBox.replaceChildren(); return; }
    const { ins } = ticket;
    const q = ins.type === 'stock' ? { bid: st.S - 0.01, ask: st.S + 0.01, mid: st.S, delta: 1 } : F.quote(st, ins.K, ins.expiry, ins.type);
    const buy = ticket.qty > 0;
    const qtyIn = h('input', { type: 'number', id: 'fl-qty', min: 1, step: 1, value: Math.abs(ticket.qty) });
    const limIn = h('input', { type: 'number', id: 'fl-limit', step: 0.01, placeholder: 'market', value: ticket.limit });
    const preview = h('p', { class: 'fl-small' });
    const sideSeg = h('div', { class: 'seg', role: 'group', 'aria-label': 'Side' },
      h('button', { type: 'button', 'aria-pressed': String(buy), onclick: () => { ticket.qty = Math.abs(ticket.qty); draw(); } }, 'Buy'),
      h('button', { type: 'button', 'aria-pressed': String(!buy), onclick: () => { ticket.qty = -Math.abs(ticket.qty); draw(); } }, 'Sell'));
    const update = () => {
      const n = Math.max(1, Math.round(+qtyIn.value || 1));
      ticket.qty = (buy ? 1 : -1) * n; ticket.limit = limIn.value;
      const mult = ins.type === 'stock' ? 1 : F.MULT;
      const px = limIn.value === '' ? (buy ? q.ask : q.bid) : +limIn.value;
      const fees = ins.type === 'stock' ? 0 : n * F.PER_CONTRACT_FEE;
      preview.textContent = `${buy ? 'Pay' : 'Receive'} about ${usd(n * mult * px + (buy ? fees : -fees), 0)} (${n} × ${mult} × ${usd(px)}${fees ? `, ${buy ? '+' : '−'}${usd(fees)} fees` : ''}). Mid ${usd(q.mid, 3)}.${limIn.value !== '' && (buy ? +limIn.value < q.ask : +limIn.value > q.bid) ? ' A limit inside the spread rests until the market comes to it.' : ''}`;
    };
    qtyIn.addEventListener('input', update); limIn.addEventListener('input', update);
    const name = ins.type === 'stock' ? 'ACME shares' : `ACME ${fmtDate(ins.expiry).replace(/^\w+, /, '')} ${num(ins.K, 0)} ${ins.type}`;
    ticketBox.replaceChildren(h('div', { class: 'tool fl-ticket' },
      h('div', { class: 'tool-head' }, h('span', { class: 'tool-title' }, 'Order ticket'), h('span', { class: 'tool-kind' }, name)),
      h('div', { class: 'stats', style: 'grid-template-columns:repeat(4,minmax(0,1fr));margin-bottom:10px' },
        ...[['Bid', usd(q.bid)], ['Ask', usd(q.ask)], ['Delta', num(q.delta, 2)], ['IV', Number.isFinite(q.iv) ? pct(q.iv, 1) : '—']].map(([k, v]) => h('div', { class: 'stat' }, h('span', {}, k), h('b', {}, v)))),
      h('div', { class: 'controls row' }, sideSeg,
        h('div', { class: 'ctl' }, h('label', { for: 'fl-qty' }, ins.type === 'stock' ? 'Shares' : 'Contracts'), qtyIn),
        h('div', { class: 'ctl' }, h('label', { for: 'fl-limit' }, 'Limit price (blank = market)'), limIn)),
      preview,
      h('div', { class: 'tool-actions' },
        h('button', { class: 'btn primary', type: 'button', onclick: () => {
          update();
          const order = { ins, qty: ticket.qty, ...(ticket.limit !== '' ? { limit: +ticket.limit } : {}) };
          const r = M.act(s, { kind: 'order', order });
          msg = !r.ok ? r.reason : r.filled ? `${buy ? 'Bought' : 'Sold'} ${Math.abs(ticket.qty)} ${name} at ${usd(r.price)}.` : `Limit order resting at ${usd(order.limit)}.`;
          if (r.ok) ticket = null;
          draw();
        } }, buy ? 'Buy' : 'Sell'),
        h('button', { class: 'btn', type: 'button', onclick: () => { ticket = null; draw(); } }, 'Cancel'),
        h('button', { class: 'btn', type: 'button', onclick: () => { ticket = { ins: { type: 'stock' }, qty: buy ? 100 : -100, limit: '' }; draw(); } }, 'Trade shares instead'))));
    update();
  }

  function after() { msg = ''; ticket = null; draw(); if (s.done) end(); }

  function end() {
    const box = h('div', { class: 'tool fl-end' }, h('p', {}, 'Scoring and replaying your decisions…'));
    root.replaceChildren(box);
    setTimeout(() => {
      const res = M.finish(s, 120);
      saveResult(mission.id, res);
      const histBox = h('div');
      root.replaceChildren(h('div', { class: 'fl-end' },
        h('div', { class: 'eyebrow' }, h('a', { href: '#floor' }, 'Trading Floor'), h('span', {}, `Mission ${mission.number}`)),
        h('h1', { class: 'floor-title' }, mission.title),
        h('div', { class: 'fl-score' },
          h('div', {}, h('span', { class: 'fl-big' }, String(res.score)), h('span', { class: 'fl-small' }, ' / 100 Decision Score')),
          h('div', { class: 'stars big', 'aria-label': `${res.stars} of 3 stars` }, starText(res.stars))),
        h('div', { class: 'stats', style: 'grid-template-columns:repeat(auto-fill,minmax(160px,1fr));margin:16px 0' },
          h('div', { class: 'stat' }, h('span', {}, `Objective (${Math.round(mission.weights.objective * 100)}%)`), h('b', {}, `${Math.round(res.parts.objective * 100)}/100`)),
          h('div', { class: 'stat' }, h('span', {}, `Execution (${Math.round(mission.weights.execution * 100)}%)`), h('b', {}, `${Math.round(res.parts.execution * 100)}/100`)),
          mission.weights.risk ? h('div', { class: 'stat' }, h('span', {}, `Risk (${Math.round(mission.weights.risk * 100)}%)`), h('b', {}, `${Math.round(res.parts.risk * 100)}/100`)) : null,
          h('div', { class: 'stat' }, h('span', {}, 'Your P&L on this path (not graded)'), h('b', { class: res.pnl >= 0 ? 'pos' : 'neg' }, signedUsd(res.pnl, 0)))),
        h('ul', { class: 'fl-notes' }, res.notes.map((n) => h('li', {}, n))),
        h('h2', { class: 'fl-h2' }, 'Replay: your decisions on 120 other market paths'),
        h('p', { class: 'fl-small' }, `Average ${signedUsd(res.replay.mean, 0)}; middle 80% between ${signedUsd(res.replay.p10, 0)} and ${signedUsd(res.replay.p90, 0)}. Your actual result beat ${Math.round(res.replay.rank * 100)}% of them: that part was the market, not you.`),
        histBox,
        h('div', { class: 'tool-actions', style: 'margin-top:16px' },
          h('a', { class: 'btn primary', href: `#mission-${mission.id}`, onclick: (e) => { e.preventDefault(); renderMission(main, mission.id); } }, 'Play again on a new market'),
          h('a', { class: 'btn', href: '#floor' }, 'All Missions'),
          h('a', { class: 'btn', href: `#${mission.module}` }, `Review Module ${mission.modules[0]}`))));
      const lo = Math.min(...res.replay.results, res.pnl), hi = Math.max(...res.replay.results, res.pnl);
      const bins = 14, w = (hi - lo) / bins || 1;
      const counts = Array(bins).fill(0);
      for (const x of res.replay.results) counts[Math.min(bins - 1, Math.floor((x - lo) / w))]++;
      const yours = Math.min(bins - 1, Math.floor((res.pnl - lo) / w));
      barChart(histBox, { bars: counts.map((c, k) => ({ label: usd(lo + (k + 0.5) * w, 0), value: c, color: k === yours ? 'var(--accent)' : (lo + (k + 0.5) * w) >= 0 ? 'var(--gain)' : 'var(--loss)', series: k === yours ? 'paths (yours is in this bar)' : 'paths', extra: `${usd(lo + k * w, 0)} to ${usd(lo + (k + 1) * w, 0)}` })), y: { fmt: (v) => num(v, 0) }, xLabel: 'Result of your decisions on each replayed path (teal bar: where your own result fell)', height: 220 });
    }, 30);
  }

  draw();
}
