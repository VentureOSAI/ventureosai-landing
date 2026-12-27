/* An in-memory stand-in for @netlify/blobs, so the review page can be
   exercised for real in a test instead of only type-checked. The live
   store needs a Netlify runtime; without this the handler throws at
   openStore and every test of the page passes through the catch, which
   is how a 502 reached production unnoticed. */
const stores = new Map();
export function getStore(opts) {
  const name = typeof opts === 'string' ? opts : opts.name;
  if (!stores.has(name)) stores.set(name, new Map());
  const m = stores.get(name);
  return {
    async get(k, o) { const v = m.get(k); if (v == null) return null;
      return o && o.type === 'json' ? JSON.parse(v) : v; },
    async setJSON(k, v) { m.set(k, JSON.stringify(v)); },
    async set(k, v) { m.set(k, String(v)); },
    async delete(k) { m.delete(k); },
    async list({ prefix = '' } = {}) {
      return { blobs: [...m.keys()].filter((k) => k.startsWith(prefix)).map((key) => ({ key })) };
    }
  };
}
export const __stores = stores;
