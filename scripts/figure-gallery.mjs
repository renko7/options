// Renders one sample of every Figure kind to dist/_figures.html for a visual check.
import fs from 'node:fs';
import { renderFigure } from './figures.mjs';
import * as L from '../src/lib/index.js';

const c80 = L.chain(L.ACME, { dte: 394 }).rows.find((r) => r.strike === 80).call;
const samples = [
  ['payoff', { caption: 'Long the December 105 call: the loss stops at the premium; profit starts above the break-even.', alt: 'Payoff of a long call', legs: [{ kind: 'call', qty: 1, strike: 105, premium: 1.59, dte: 30, iv: 0.29 }], range: [85, 125], today: true }],
  ['ladder', { caption: 'Where the numbers sit: strike, spot and break-even on one line.', alt: 'Price ladder', min: 90, max: 115, points: [{ x: 100, label: 'Spot', tone: 'muted' }, { x: 105, label: 'Strike', tone: 'call' }, { x: 106.59, label: 'Break-even', tone: 'ink' }], zones: [{ to: 105, label: 'Call expires worthless', tone: 'loss' }, { from: 105, to: 106.59, label: 'Partial loss', tone: 'warn' }, { from: 106.59, label: 'Profit', tone: 'gain' }] }],
  ['stack', { caption: 'An option price is intrinsic value plus extrinsic value.', alt: 'Stacked bars', bars: [{ label: '90 call', parts: [{ label: 'Intrinsic', value: 10, tone: 'call' }, { label: 'Extrinsic', value: 1.2, tone: 's4' }] }, { label: '100 call', parts: [{ label: 'Intrinsic', value: 0, tone: 'call' }, { label: 'Extrinsic', value: 3.5, tone: 's4' }] }] }],
  ['timeline', { caption: 'The December option lives through the ex-dividend date.', alt: 'Timeline', start: '2026-11-18', end: '2027-01-15', events: [{ date: '2026-11-18', label: 'Today' }, { date: '2026-12-10', label: 'Ex-dividend', tone: 'put' }, { date: '2026-12-18', label: 'December expiration', tone: 'call' }, { date: '2027-01-12', label: 'Earnings', tone: 'warn' }, { date: '2027-01-15', label: 'January expiration', tone: 'call' }], spans: [{ from: '2026-11-18', to: '2026-12-18', label: '30 days' }] }],
  ['line', { caption: 'Time value decays slowly at first and fast at the end.', alt: 'Line', x: { min: 90, max: 0, fmt: 'days', label: 'Days to expiration' }, y: { fmt: 'usd', label: 'ATM call value' }, series: [{ name: 'ATM call', tone: 'call', points: Array.from({ length: 90 }, (_, i) => [90 - i, L.bs.price({ S: 100, K: 100, T: (90 - i) / 365, r: 0.04, sigma: 0.3, type: 'call' })]) }] }],
  ['flow', { caption: 'From exercise to assignment.', alt: 'Flow', steps: [{ label: 'Holder submits exercise', sub: 'by 5:30 p.m. ET' }, { label: 'Broker sends to OCC' }, { label: 'OCC assigns a clearing firm', sub: 'at random' }, { label: 'Firm assigns a writer', sub: 'random or FIFO' }, { label: 'Shares and cash settle', sub: 'T+1', tone: 'accent' }], perRow: 3 }],
  ['flow', { caption: 'What happens to an option at expiration.', alt: 'Fork', steps: [{ label: 'Expiration Friday close', sub: '4:00 p.m. ET' }, { label: 'OCC checks the closing price', sub: 'exercise by exception' }], branches: [{ label: 'Exercised automatically', sub: '$0.01 or more in the money', tone: 'accent', edge: 'in the money' }, { label: 'Expires worthless', sub: 'out of the money', tone: 'loss', edge: 'out of the money' }] }],
  ['compare', { caption: 'Shares against the LEAPS call at expiration.', alt: 'Compare', series: [{ name: '100 shares' }, { name: 'LEAPS 80 call' }], groups: [70, 90, 100, 125].map((s) => ({ label: '$' + s, values: [(s - 100) * 100 + 250, Math.max(s - 80, 0) * 100 - c80.ask * 100 + 325] })) }],
];
const html = samples.map(([k, c]) => renderFigure(k, c, (s) => s)).join('\n');
const page = `<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1"><link rel="stylesheet" href="styles.css"></head><body><main class="main"><div class="page"><div class="prose">${html}</div></div></main></body></html>`;
fs.writeFileSync(new URL('../dist/_figures.html', import.meta.url), page);
console.log('wrote dist/_figures.html');
