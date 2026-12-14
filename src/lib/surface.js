// Volatility surface helpers: raw SVI slices and simple no-arbitrage checks.

/** Raw SVI total implied variance w(k) for log-moneyness k = ln(K/F). */
export function sviW({ a, b, rho, m, s }, k) {
  return a + b * (rho * (k - m) + Math.sqrt((k - m) ** 2 + s * s));
}

/** Implied vol from an SVI slice at log-moneyness k and maturity T. */
export function sviVol(p, k, T) {
  return Math.sqrt(Math.max(sviW(p, k), 0) / T);
}

/**
 * Butterfly-arbitrage density check (Gatheral): g(k) must stay >= 0.
 * Returns the minimum g over the grid and where it occurs.
 */
export function sviDensityCheck(p, ks) {
  let min = Infinity, at = NaN;
  for (const k of ks) {
    const h = 1e-4;
    const w = sviW(p, k);
    const w1 = (sviW(p, k + h) - sviW(p, k - h)) / (2 * h);
    const w2 = (sviW(p, k + h) - 2 * w + sviW(p, k - h)) / (h * h);
    const g = (1 - (k * w1) / (2 * w)) ** 2 - (w1 * w1 / 4) * (1 / w + 0.25) + w2 / 2;
    if (g < min) { min = g; at = k; }
  }
  return { min, at, ok: min >= -1e-9 };
}

/** Calendar-arbitrage check: total variance must not decrease with maturity at any k. */
export function calendarCheck(slices, ks) {
  // slices: [{T, params}] sorted by T
  const bad = [];
  for (let i = 1; i < slices.length; i++) {
    for (const k of ks) {
      if (sviW(slices[i].params, k) < sviW(slices[i - 1].params, k) - 1e-12) bad.push({ k, T: slices[i].T });
    }
  }
  return { ok: bad.length === 0, violations: bad };
}

/** Nelder-Mead minimiser for small problems. */
export function nelderMead(f, x0, { step = 0.1, iters = 4000, tol = 1e-12 } = {}) {
  const n = x0.length;
  let simplex = [x0.slice()];
  for (let i = 0; i < n; i++) { const x = x0.slice(); x[i] += Array.isArray(step) ? step[i] : step; simplex.push(x); }
  let vals = simplex.map(f);
  for (let it = 0; it < iters; it++) {
    const idx = vals.map((v, i) => i).sort((a, b) => vals[a] - vals[b]);
    simplex = idx.map((i) => simplex[i]); vals = idx.map((i) => vals[i]);
    if (Math.abs(vals[n] - vals[0]) < tol) break;
    const c = new Array(n).fill(0);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) c[j] += simplex[i][j] / n;
    const pt = (a) => c.map((cj, j) => cj + a * (simplex[n][j] - cj));
    const xr = pt(-1), fr = f(xr);
    if (fr < vals[0]) { const xe = pt(-2), fe = f(xe); if (fe < fr) { simplex[n] = xe; vals[n] = fe; } else { simplex[n] = xr; vals[n] = fr; } }
    else if (fr < vals[n - 1]) { simplex[n] = xr; vals[n] = fr; }
    else {
      const xc = pt(0.5), fc = f(xc);
      if (fc < vals[n]) { simplex[n] = xc; vals[n] = fc; }
      else for (let i = 1; i <= n; i++) { simplex[i] = simplex[i].map((v, j) => simplex[0][j] + 0.5 * (v - simplex[0][j])); vals[i] = f(simplex[i]); }
    }
  }
  return { x: simplex[0], f: vals[0] };
}

/**
 * Fit a raw SVI slice to market implied vols.
 * @param {{k:number, vol:number}[]} points log-moneyness and implied vol
 * @param {number} T maturity in years
 * @returns {{params:{a,b,rho,m,s}, rmse:number}} rmse in vol points (decimal)
 */
export function fitSVI(points, T) {
  const w = points.map((p) => ({ k: p.k, w: p.vol * p.vol * T }));
  const toP = ([a, b, rho, m, s]) => ({ a, b: Math.abs(b), rho: Math.tanh(rho), m, s: Math.abs(s) + 1e-4 });
  const loss = (x) => {
    const p = toP(x);
    let e = 0;
    for (const q of w) { const v = sviW(p, q.k); e += (v - q.w) ** 2; }
    return e;
  };
  const atm = w.reduce((best, q) => (Math.abs(q.k) < Math.abs(best.k) ? q : best), w[0]).w;
  let best = null;
  for (const start of [[atm * 0.5, 0.1, -0.3, 0, 0.1], [atm * 0.8, 0.05, -0.6, 0.05, 0.2], [atm * 0.3, 0.2, 0, -0.05, 0.05]]) {
    const r = nelderMead(loss, start, { step: [atm * 0.3 + 1e-3, 0.05, 0.3, 0.05, 0.05] });
    if (!best || r.f < best.f) best = r;
  }
  const params = toP(best.x);
  const rmse = Math.sqrt(points.reduce((a, p) => a + (sviVol(params, p.k, T) - p.vol) ** 2, 0) / points.length);
  return { params, rmse };
}
