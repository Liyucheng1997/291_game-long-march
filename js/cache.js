// 雕刻结果缓存：首次生成后存进 IndexedDB，之后启动直接读取
const VER = 'v3-1', DB = 'changzheng_mesh', mem = new Map(); let dirty = [], timer = 0;
const open = () => new Promise((ok, no) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore('m'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
export async function loadCache() {
  try { const db = await open(), st = db.transaction('m').objectStore('m'); const get = (q) => new Promise((ok, no) => { q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
    const [k, v] = await Promise.all([get(st.getAllKeys()), get(st.getAll())]); let old = false; k.forEach((q, i) => { if (q.startsWith(VER)) mem.set(q, v[i]); else old = true; }); if (old && !mem.size) db.transaction('m', 'readwrite').objectStore('m').clear(); db.close(); } catch (e) { /* 隐私模式等情况下没有缓存也能玩 */ }
}
async function flush() { const L = dirty; dirty = []; try { const db = await open(), tx = db.transaction('m', 'readwrite'), st = tx.objectStore('m'); for (const [k, v] of L) st.put(v, k); await new Promise((ok, no) => { tx.oncomplete = ok; tx.onerror = tx.onabort = no; }); db.close(); } catch (e) { } }
/** 取缓存；没有就生成并稍后写盘 */
export function cached(key, fn) { const k = VER + key; let v = mem.get(k); if (!v) { v = fn(); v.idx = v.idx instanceof Uint32Array ? v.idx : new Uint32Array(v.idx); mem.set(k, v); dirty.push([k, v]); clearTimeout(timer); timer = setTimeout(flush, 1500); } return v; }
