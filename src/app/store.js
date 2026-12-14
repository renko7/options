// Account storage: everything the Learner saves lives in this artifact's private per-person store on
// their Claude account (db path data/users/<id>/...). Nothing is written to browser storage.
// Signed-out viewers (no id) get nothing saved, and the page tells them so.

let db = null;
let uid = null;
let status = 'connecting'; // 'connecting' | 'ready' | 'unavailable'
const listeners = new Set();

/** 'connecting' until the account store answers, then 'ready' or 'unavailable'. */
export const storeStatus = () => status;
export function onStoreStatus(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function setStatus(s) { status = s; for (const fn of listeners) { try { fn(s); } catch (e) { console.error(e); } } }

export const ready = (async () => {
  try {
    const c = globalThis.claude;
    if (!c || typeof c.use !== 'function') { setStatus('unavailable'); return false; }
    const [d, u] = await Promise.all([c.use('db'), c.use('user')]);
    const id = u ? await u.id() : null;
    if (!d || !id) { setStatus('unavailable'); return false; }
    db = d; uid = id;
    setStatus('ready');
    return true;
  } catch (e) {
    console.error('account store', e);
    setStatus('unavailable');
    return false;
  }
})();

const ref = (name) => db.doc(`data/users/${uid}/${name}`);

/** Read one of the Learner's documents ({} when absent or unavailable). */
export async function load(name) {
  if (!(await ready)) return {};
  try {
    const snap = await ref(name).get();
    return snap.exists ? structuredClone(snap.data()) : {};
  } catch (e) {
    console.error('load', name, e);
    return {};
  }
}

/**
 * Read a document and say whether the read succeeded: { ok, data }. ok is false when the account
 * store is unavailable or the read failed, so callers never save a fresh document over a real one.
 */
export async function loadDoc(name) {
  if (!(await ready)) return { ok: false, data: null };
  try {
    const snap = await ref(name).get();
    return { ok: true, data: snap.exists ? structuredClone(snap.data()) : null };
  } catch (e) {
    console.error('load', name, e);
    return { ok: false, data: null };
  }
}

// One write at a time per document, coalescing bursts: the latest body wins.
const pending = new Map(); // name -> { body, timer, writing }
/** Save one of the Learner's documents (whole-document write, debounced). */
export function save(name, body, delay = 700) {
  if (status === 'unavailable') return;
  let p = pending.get(name);
  if (!p) { p = { body: null, timer: null, writing: false }; pending.set(name, p); }
  p.body = JSON.parse(JSON.stringify(body));
  clearTimeout(p.timer);
  p.timer = setTimeout(() => flush(name), delay);
}

async function flush(name) {
  const p = pending.get(name);
  if (!p || p.writing || !p.body) return;
  if (!(await ready)) return;
  const body = p.body; p.body = null; p.writing = true;
  try {
    await ref(name).set(body);
  } catch (e) {
    if (e?.code === 'unavailable') { p.body = p.body || body; setTimeout(() => flush(name), 1500 + Math.random() * 1500); }
    else if (e?.code === 'invalid_argument' || e?.code === 'revoked' || e?.code === 'not_granted') { setStatus('unavailable'); }
    else console.error('save', name, e);
  } finally {
    p.writing = false;
    if (p.body) flush(name);
  }
}
