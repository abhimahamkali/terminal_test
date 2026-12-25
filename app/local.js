/* Only in the Android app: the same store the page uses online, kept in one private file on the phone. */
(() => {
  const A = self.Android, KEY = 'money', read = t => { const d = JSON.parse(t || '{}'); if (!d || typeof d !== 'object' || Array.isArray(d)) throw 0; return d; };
  let D = {};   // { 'months/2026-12/tx': { id: {…} }, accounts: {…} }
  try { D = read(A ? A.load() : localStorage.getItem(KEY)); } catch { try { D = read(A ? A.loadBackup() : ''); } catch { D = {}; } }
  let timer = 0; const flush = () => { if (!timer) return; clearTimeout(timer); timer = 0; const j = JSON.stringify(D); try { A ? A.save(j) : localStorage.setItem(KEY, j); } catch {} }, later = () => { clearTimeout(timer); timer = setTimeout(flush, 150); };
  addEventListener('pagehide', flush); document.addEventListener('visibilitychange', () => document.hidden && flush());
  const copy = v => JSON.parse(JSON.stringify(v)), meta = { fromCache: false }, subs = new Set(), due = new Set();
  const split = p => { const i = p.lastIndexOf('/'); if (i < 1 || !/^[\w\-.~:@+/]+$/.test(p)) throw TypeError('path ' + p); return [p.slice(0, i), p.slice(i + 1)]; };
  const docSnap = p => { const [c, id] = split(p), v = D[c]?.[id]; return { id, exists: v !== undefined, data: () => (v === undefined ? undefined : copy(v)), metadata: meta }; };
  const colSnap = c => ({ docs: Object.keys(D[c] || {}).sort().map(id => docSnap(c + '/' + id)), metadata: meta });
  let queued = false; const tell = key => { for (const s of subs) if (s.key === key) due.add(s); if (queued) return; queued = true; queueMicrotask(() => { queued = false; const l = [...due]; due.clear(); for (const s of l) if (subs.has(s)) s.run(); }); };
  const watch = (key, snap, cb) => { const s = { key, run: () => cb(snap()) }; subs.add(s); queueMicrotask(() => subs.has(s) && s.run()); return () => subs.delete(s); };
  const changed = p => { const [c] = split(p); tell(p); tell(c); later(); };
  const db = {
    doc: p => { const [c, id] = split(p); return {
      set: async v => { (D[c] ||= {})[id] = copy(v); changed(p); },
      delete: async () => { if (D[c]) { delete D[c][id]; if (!Object.keys(D[c]).length) delete D[c]; } changed(p); },
      get: async () => docSnap(p), onSnapshot: cb => watch(p, () => docSnap(p), cb) }; },
    collection: c => ({ get: async () => colSnap(c), onSnapshot: cb => watch(c, () => colSnap(c), cb) }),
  };
  let saving = null;
  const downloads = { save: ({ filename, data, mime = filename.endsWith('.json') ? 'application/json' : 'text/csv' }) => new Promise((ok, no) => {
    if (A) { saving = { ok, no }; A.saveFile(filename, mime, data); return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type: mime })); a.download = filename; a.click(); ok(); }) };
  self.claude = { use: async n => ({ db, downloads })[n] || null };
  const check = t => { const b = JSON.parse(t); if (b?.app !== 'money' || !b.data?.settings?.main) throw Error('not a backup'); read(JSON.stringify(b.data)); return b; };
  self.MoneyLocal = { flush, check, dump: () => JSON.stringify({ app: 'money', v: 1, at: Date.now(), data: D }),
    restore(t) { D = check(t).data; timer = 1; flush(); history.replaceState(null, '', '#home'); location.reload(); },
    saved(done) { const s = saving; saving = null; if (s) done ? s.ok() : s.no(Error('cancelled')); } };
})();
