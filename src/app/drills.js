// Trading Floor Drills: fast, timed questions with one right answer. Engine: lib/drills.js.
// Modes: Adaptive (default, endless, weak types come back more often), Sprint (60 seconds; a wrong
// answer costs 5 seconds) and Focus (one type). The record is saved to the Learner's Claude account
// through store.js and never to browser storage.
import * as DR from './lib/drills.js';
import { pct, int } from './lib/index.js';
import { h } from './tools/ui.js';
import * as store from './store.js';

const SPRINT_MS = 60000;
const PENALTY_MS = 5000;

// ---------- saved record (Claude account only) ----------
let record = null;
let loading = null;
function loadRecord() {
  if (!loading) {
    loading = store.loadDoc('drills').then(({ ok, data: r }) => {
      readOk = ok;
      const base = DR.emptyRecord();
      record = r && typeof r === 'object' && r.types
        ? { ...base, ...r, sprints: { ...base.sprints, ...(r.sprints || {}) } }
        : base;
      return record;
    });
  }
  return loading;
}
// only save over the account copy once it was read successfully (or found absent)
let readOk = false;
const saveRecord = () => { if (readOk) store.save('drills', record); };

const seed = () => crypto.getRandomValues(new Uint32Array(1))[0];
const moduleLabel = (id) => { const [track, n] = id.split('-'); return `${track === 'core' ? 'Core' : 'Advanced'} Module ${Number(n)}`; };
const secs = (ms) => `${Math.max(0, ms / 1000).toFixed(1)} s`;
const saveLine = () => {
  const st = store.storeStatus();
  return st === 'ready' ? 'Your Drill results are saved to your Claude account.'
    : st === 'connecting' ? 'Connecting to your Claude account…'
      : 'Sign in to claude.ai to save Drill results; nothing is saved in this visit.';
};

export async function renderDrills(main) {
  document.title = 'Drills · Trading Floor';
  const root = h('div', { class: 'page drills' });
  const status = h('p', { class: 'floor-save' }, saveLine());
  root.append(
    h('div', { class: 'eyebrow' }, h('a', { href: '#floor' }, 'Trading Floor'), h('span', {}, 'Drills')),
    h('h1', { class: 'floor-title' }, 'Drills'),
    h('p', { class: 'lede' }, 'Fast questions with one right answer: price this option, find this break-even, spot the arbitrage. Every answer is timed. A wrong or slow answer stops you with the mistake, the right answer and the full working. The Drills you miss come back more often.'),
    status,
  );
  const controls = h('div', { class: 'tool drill-controls' });
  const stage = h('div', { class: 'tool drill-stage', 'aria-live': 'polite' });
  const recordBox = h('div', { class: 'drill-record' });
  root.append(controls, stage, recordBox);
  main.replaceChildren(root);
  stage.append(h('p', { class: 'loading' }, 'Loading your Drill record…'));

  const offStatus = store.onStoreStatus(() => { status.textContent = saveLine(); });
  await loadRecord();
  if (!root.isConnected) { offStatus(); return; }
  status.textContent = saveLine();

  // ---------- state ----------
  let mode = 'adaptive';             // 'adaptive' | 'sprint' | 'focus'
  let focusType = DR.DRILL_TYPES[0].id;
  let phase = 'ask';                 // 'ask' | 'feedback' | 'idle' (Sprint not started) | 'over' (Sprint ended)
  let drill = null, t0 = 0, lastType = null;
  let fb = null;                     // { res, response, timedOut, ms }
  let sprint = null;                 // { endsAt, score, n, result? }
  const session = { n: 0, right: 0, streak: 0 };
  let autoNext = null;
  let input = null, bar = null, clock = null;

  // ---------- controls ----------
  function drawControls() {
    const modes = [['adaptive', 'Adaptive'], ['sprint', 'Sprint'], ['focus', 'Focus']];
    const segBox = h('div', { class: 'seg', role: 'group', 'aria-label': 'Mode' },
      modes.map(([v, t]) => h('button', { type: 'button', 'aria-pressed': String(v === mode), onclick: () => setMode(v) }, t)));
    const help = {
      adaptive: 'Endless. The Drills you get wrong or have not tried come up more often.',
      sprint: '60 seconds, as many as you can. Score = right answers. A wrong answer costs 5 seconds, and the clock keeps running while you read the working.',
      focus: 'One Drill type. The level goes up after 5 right in a row and down after 2 misses in a row.',
    }[mode];
    const kids = [h('div', { class: 'ctl' }, h('span', { class: 'lbl' }, 'Mode'), segBox)];
    if (mode === 'focus') {
      const sel = h('select', { 'aria-label': 'Drill type', onchange: (e) => { focusType = e.target.value; clearTimeout(autoNext); next(); } },
        DR.DRILL_TYPES.map((t) => h('option', { value: t.id, selected: t.id === focusType }, t.title)));
      kids.push(h('div', { class: 'ctl' }, h('label', {}, h('span', {}, 'Drill')), sel));
    }
    controls.replaceChildren(h('div', { class: 'controls row' }, kids), h('p', { class: 'tool-note' }, help));
  }

  function setMode(v) {
    mode = v;
    clearTimeout(autoNext);
    sprint = null;
    drawControls();
    if (mode === 'sprint') { phase = 'idle'; drill = null; drawStage(); } else next();
  }

  // ---------- flow ----------
  function chooseType() {
    if (mode === 'focus') return focusType;
    return DR.pickType(record, seed(), { avoid: lastType });
  }
  function next() {
    clearTimeout(autoNext);
    if (mode === 'sprint' && (!sprint || phase === 'over')) { phase = 'idle'; drawStage(); return; }
    const type = chooseType();
    drill = DR.makeDrill(type, seed(), DR.levelFor(record, type));
    lastType = type;
    t0 = performance.now();
    fb = null;
    phase = 'ask';
    drawStage();
  }
  function startSprint() {
    sprint = { endsAt: performance.now() + SPRINT_MS, score: 0, n: 0 };
    phase = 'ask';
    next();
  }
  function endSprint() {
    clearTimeout(autoNext);
    const { score, n } = sprint;
    const prevBest = record.sprints?.best || 0;
    record = DR.recordSprint(record, { at: new Date().toISOString(), score, n });
    saveRecord();
    sprint.result = { score, n, best: record.sprints.best, newBest: score > prevBest };
    phase = 'over';
    drawStage();
    drawRecord();
  }
  function submit(response, timedOut = false) {
    if (phase !== 'ask' || !drill) return;
    const ms = performance.now() - t0;
    const res = timedOut ? { correct: false, error: null } : DR.check(drill, response);
    if (!timedOut && drill.kind === 'number' && res.error === null) {
      // not a number: say so and keep the question open
      if (input) { input.setCustomValidity?.('Type a number'); input.reportValidity?.(); input.focus(); }
      return;
    }
    record = DR.updateRecord(record, drill.type, res.correct, ms);
    saveRecord();
    session.n += 1;
    if (res.correct) { session.right += 1; session.streak += 1; } else session.streak = 0;
    if (sprint && mode === 'sprint') {
      sprint.n += 1;
      if (res.correct) sprint.score += 1; else sprint.endsAt -= PENALTY_MS;
    }
    fb = { res, response, timedOut, ms };
    phase = 'feedback';
    drawStage();
    drawRecord();
    if (res.correct) autoNext = setTimeout(() => { if (phase === 'feedback') next(); }, mode === 'sprint' ? 500 : 1400);
  }

  // ---------- stage ----------
  function statTile(label, value, cls) {
    const b = h('b', { class: cls || '' }, value);
    return { node: h('div', { class: 'stat' }, h('span', {}, label), b), b };
  }
  function drawStage() {
    input = null; bar = null; clock = null;
    if (mode === 'sprint' && phase === 'idle') {
      const best = record.sprints?.best || 0;
      stage.replaceChildren(
        h('div', { class: 'tool-head' }, h('span', { class: 'tool-title' }, 'Sprint'), h('span', { class: 'tool-kind' }, '60 seconds')),
        h('p', { class: 'drill-q' }, 'Answer as many Drills as you can in 60 seconds. Each right answer scores 1. Each wrong or timed-out answer takes 5 seconds off the clock, and the clock keeps running while the working is on screen.'),
        h('p', {}, best ? `Your best Sprint: ${best}.` : 'No Sprint on record yet.'),
        h('button', { class: 'btn primary', type: 'button', onclick: startSprint }, 'Start the Sprint (Enter)'));
      return;
    }
    if (mode === 'sprint' && phase === 'over') {
      const r = sprint.result;
      stage.replaceChildren(
        h('div', { class: 'tool-head' }, h('span', { class: 'tool-title' }, 'Sprint over'), h('span', { class: 'tool-kind' }, r.newBest ? 'New best' : `Best ${r.best}`)),
        h('div', { class: 'fl-score' }, h('div', { class: 'fl-big drill-big' }, String(r.score)),
          h('div', {}, h('p', {}, `${r.score} right out of ${r.n} answered${r.n ? ` (${pct(r.score / r.n, 0)})` : ''}.`),
            h('p', {}, r.newBest ? 'That is your best Sprint.' : `Your best is ${r.best}.`))),
        h('button', { class: 'btn primary', type: 'button', onclick: startSprint }, 'Run another Sprint (Enter)'));
      return;
    }
    if (!drill) { stage.replaceChildren(); return; }
    const type = DR.typeById(drill.type);
    const head = h('div', { class: 'tool-head' },
      h('span', { class: 'tool-title' }, type.title),
      h('span', { class: 'tool-kind' }, `Level ${drill.level} · ${drill.timeLimit} s`));
    bar = h('span', { style: 'width:100%' });
    const meter = h('div', { class: 'meter drill-bar', role: 'progressbar', 'aria-label': 'Time left for this question', 'aria-valuemin': '0', 'aria-valuemax': String(drill.timeLimit) }, bar);
    const tiles = mode === 'sprint'
      ? [statTile('Sprint clock', ''), statTile('Score', String(sprint.score)), statTile('Answered', String(sprint.n))]
      : [statTile('Answered', String(session.n)), statTile('Right', session.n ? `${session.right} (${pct(session.right / session.n, 0)})` : '0'), statTile('Streak', String(session.streak))];
    if (mode === 'sprint') clock = tiles[0].b;
    const stats = h('div', { class: 'stats drill-stats', style: 'grid-template-columns:repeat(3,minmax(0,1fr))' }, tiles.map((t) => t.node));

    const q = h('p', { class: 'drill-q' }, drill.prompt);
    const table = drill.table ? h('div', { class: 'legs-wrap' }, h('table', { class: 'legs' },
      h('thead', {}, h('tr', {}, drill.table.head.map((c) => h('th', { scope: 'col' }, c)))),
      h('tbody', {}, drill.table.rows.map((r) => h('tr', {}, r.map((c) => h('td', {}, c))))))) : null;

    let answerArea;
    if (drill.kind === 'choice') {
      const picked = fb ? fb.response : null;
      answerArea = h('div', { class: 'q-choices' }, drill.choices.map((c, i) => {
        let cls = 'q-choice';
        if (phase === 'feedback') { if (c === drill.answer) cls += ' correct'; else if (c === picked) cls += ' wrong'; }
        return h('button', { type: 'button', class: cls, disabled: phase !== 'ask', onclick: () => submit(c) },
          h('span', { class: 'letter' }, String(i + 1)), h('span', {}, c));
      }));
    } else {
      input = h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', spellcheck: 'false', 'aria-label': 'Your answer', class: 'drill-input', disabled: phase !== 'ask' });
      input.addEventListener('input', () => input.setCustomValidity?.(''));
      if (fb && !fb.timedOut) input.value = String(fb.response ?? '');
      const unitPre = drill.unit === '$' ? h('span', { class: 'drill-unit' }, '$') : null;
      const unitPost = drill.unit === 'shares' ? h('span', { class: 'drill-unit' }, 'shares') : null;
      const flip = h('button', { class: 'btn small', type: 'button', title: 'Change sign', 'aria-label': 'Change sign', disabled: phase !== 'ask',
        onclick: () => { const v = input.value.trim(); input.value = /^[-−]/.test(v) ? v.replace(/^[-−]/, '') : `-${v}`; input.focus(); } }, '±');
      answerArea = h('div', { class: 'drill-answer', style: 'display:flex;flex-wrap:wrap;gap:8px;align-items:center' },
        unitPre, input, unitPost, flip,
        h('button', { class: 'btn primary', type: 'button', disabled: phase !== 'ask', onclick: () => submit(input.value) }, 'Submit (Enter)'));
    }
    const feedback = phase === 'feedback' ? drawFeedback(type) : null;
    stage.replaceChildren(...[head, meter, stats, q, table, answerArea, feedback].filter(Boolean));
    tick();
    if (phase === 'ask' && input) input.focus({ preventScroll: true });
    if (phase === 'feedback') stage.querySelector('.drill-next')?.focus({ preventScroll: true });
  }

  function drawFeedback(type) {
    const { res, response, timedOut, ms } = fb;
    const fmt = (v) => DR.formatValue(drill, v);
    const nextBtn = h('button', { class: 'btn primary drill-next', type: 'button', onclick: next }, 'Next (Enter)');
    const working = h('ol', { class: 'drill-working q-explain' }, drill.working.map((w) => h('li', {}, w)));
    if (res.correct) {
      return h('div', { class: 'drill-fb' },
        h('p', { class: 'q-verdict ok' }, `Right: ${fmt(drill.answer)} in ${secs(ms)}.`),
        mode === 'sprint' ? null : h('details', {}, h('summary', {}, 'Working'), working),
        mode === 'sprint' ? null : nextBtn);
    }
    const lines = [];
    if (timedOut) lines.push(`Too slow: the limit is ${drill.timeLimit} seconds. The answer is ${fmt(drill.answer)}.`);
    else if (drill.kind === 'choice') lines.push(`You chose “${response}”. The answer is “${drill.answer}”.`);
    else {
      const v = DR.parseNumber(response);
      const shown = drill.signFree ? (drill.answer < 0 ? -1 : 1) * Math.abs(v) : v;
      const off = drill.answer ? ` Off by ${pct(Math.abs(res.error) / Math.abs(drill.answer), 0)}.` : '';
      lines.push(`You answered ${fmt(shown)}. The answer is ${fmt(drill.answer)}.${off} Anything within ${fmt(DR.allowedError(drill))} of it counts.`);
    }
    const named = res.trap || res.why;
    const lessonHref = `#${drill.lesson || type.lesson || type.module}`;
    return h('aside', { class: 'callout callout-warning drill-slap', role: 'alert' },
      h('div', { class: 'callout-label' }, 'Slap', h('span', { class: 'callout-title' }, timedOut ? 'Too slow' : named ? named : 'Wrong answer')),
      lines.map((t) => h('p', {}, t)),
      h('p', { class: 'eyebrow' }, 'Working'),
      working,
      h('p', {}, 'Review it in ', h('a', { href: lessonHref }, moduleLabel(drill.module || type.module)), '.'),
      h('p', {}, nextBtn, mode === 'sprint' ? h('span', { class: 'tool-note', style: 'margin-left:10px' }, 'The Sprint clock is still running.') : null));
  }

  // ---------- record table ----------
  function drawRecord() {
    const rows = DR.DRILL_TYPES.map((t) => {
      const r = record.types?.[t.id];
      const acc = r && r.seen ? r.right / r.seen : null;
      return h('tr', {},
        h('td', { style: 'white-space:normal;min-width:9em' },
          h('button', { type: 'button', class: 'link-btn', style: 'padding:0;text-align:left', title: 'Drill this type in Focus mode',
            onclick: () => { focusType = t.id; setMode('focus'); stage.scrollIntoView({ block: 'nearest' }); } }, t.title),
          h('br'), h('a', { href: `#${t.module}`, class: 'tool-note' }, moduleLabel(t.module))),
        h('td', {}, r ? int(r.seen) : '0'),
        h('td', { class: acc === null ? '' : acc >= 0.8 ? 'pos' : acc < 0.5 ? 'neg' : '', title: r ? `Recent accuracy ${pct(r.ema, 0)}` : '' }, acc === null ? '—' : pct(acc, 0)),
        h('td', {}, String(r?.lvl || 0)),
        h('td', {}, r?.bestMs ? secs(r.bestMs) : '—'));
    });
    const hist = record.sprints?.history || [];
    const last = hist.slice(-5).map((x) => String(x.score)).join(', ');
    recordBox.replaceChildren(
      h('div', { class: 'section-head', style: 'margin-top:28px' }, h('h2', {}, 'Your record'),
        h('p', {}, `Best Sprint: ${record.sprints?.best || 0}${last ? ` · last Sprints: ${last}` : ''}`)),
      h('div', { class: 'legs-wrap' }, h('table', { class: 'legs drill-table' },
        h('thead', {}, h('tr', {}, ['Drill', 'Answered', 'Right', 'Level', 'Fastest'].map((c) => h('th', { scope: 'col' }, c)))),
        h('tbody', {}, rows))),
      h('p', { class: 'tool-note' }, 'Select a Drill to practise it in Focus mode. The module link opens the teaching material.'));
  }

  // ---------- clock and keys ----------
  function tick() {
    if (!root.isConnected) { cleanup(); return; }
    const now = performance.now();
    if (sprint && mode === 'sprint' && phase !== 'over' && phase !== 'idle') {
      const left = sprint.endsAt - now;
      if (clock) { clock.textContent = secs(left); clock.className = left < 10000 ? 'neg' : ''; }
      if (left <= 0) { endSprint(); return; }
    }
    if (drill && bar && phase === 'ask') {
      const frac = Math.max(0, 1 - (now - t0) / (drill.timeLimit * 1000));
      bar.style.width = `${(frac * 100).toFixed(1)}%`;
      bar.style.background = frac < 0.15 ? 'var(--loss)' : frac < 0.35 ? 'var(--warn)' : 'var(--accent)';
      bar.parentElement?.setAttribute('aria-valuenow', String(Math.ceil(frac * drill.timeLimit)));
      if (frac <= 0) submit(null, true);
    }
  }
  function onKey(e) {
    if (!root.isConnected) { cleanup(); return; }
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const tag = e.target?.tagName;
    if (tag === 'A' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    if (tag === 'BUTTON' && !stage.contains(e.target)) return;
    if (phase === 'ask' && drill?.kind === 'choice' && /^[1-9]$/.test(e.key)) {
      const i = Number(e.key) - 1;
      if (i < drill.choices.length) { e.preventDefault(); submit(drill.choices[i]); }
      return;
    }
    if (e.key !== 'Enter') return;
    if (phase === 'ask' && drill?.kind === 'number' && input) { e.preventDefault(); submit(input.value); }
    else if (phase === 'feedback') { e.preventDefault(); next(); }
    else if (mode === 'sprint' && (phase === 'idle' || phase === 'over')) { e.preventDefault(); startSprint(); }
  }
  const timer = setInterval(tick, 100);
  document.addEventListener('keydown', onKey);
  function cleanup() {
    clearInterval(timer);
    clearTimeout(autoNext);
    document.removeEventListener('keydown', onKey);
    offStatus();
  }

  drawControls();
  drawRecord();
  next();
}
