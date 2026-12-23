/* ค่ากลางของทุกเครื่อง: ประเภทและ Variance ชุดเดียว เก็บเป็นข้อความใน Issue ของ repo ที่วางเว็บนี้
   ทุกคนอ่านได้ เขียนได้เฉพาะคนที่มีรหัสปรับแต่ง เพราะกุญแจเขียนถูกเข้ารหัส (AES-GCM) ด้วยรหัสนั้น
   กุญแจมีสิทธิ์แค่ Issues ของ repo นี้ จึงแก้โค้ดเว็บไม่ได้ รายชื่อ Item ของทุกร้าน (list) เข้ารหัสด้วยรหัสเดียวกัน */
const SHARE = (() => {
  const API = 'https://api.github.com', ISSUE = 1, ROUNDS = 6e5;
  // เว็บที่วางบน GitHub Pages รู้เจ้าของและ repo จากที่อยู่ของตัวเอง ที่อื่นไม่มีค่ากลาง
  const place = (host, path) => { const m = /^([\w-]+)\.github\.io$/i.exec(host), repo = path.split('/')[1]; return m && repo ? { owner: m[1], repo } : null; };
  const fail = code => Object.assign(new Error(code), { code });
  const b64 = u => { let t = ''; for (const c of u) t += String.fromCharCode(c); return btoa(t); }, un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)), utf = s => new TextEncoder().encode(s);

  function parse(body) {
    const m = /```json\s*([\s\S]*?)```/.exec(body || ''); if (!m) return null;
    try { const x = JSON.parse(m[1]), o = v => v && typeof v === 'object' && !Array.isArray(v); return o(x) && o(x.groups) && o(x.items) ? { groups: x.groups, items: x.items, key: o(x.key) ? x.key : null, list: o(x.list) ? x.list : null } : null; } catch { return null; }
  }
  const text = x => 'ค่ากลางที่ทุกเครื่องใช้ร่วมกัน แก้ผ่านปุ่ม "ปรับแต่ง" ในเว็บ อย่าแก้หรือลบที่นี่\n\n```json\n' + JSON.stringify({ groups: x.groups, items: x.items, ...(x.key && { key: x.key }), ...(x.list && { list: x.list }) }, null, 1).replace(/`/g, '\\u0060') + '\n```\n';

  const made = new Map(); // กุญแจที่คำนวณแล้วระหว่างปลดล็อก จะได้ไม่ต้องคำนวณซ้ำทุกครั้งที่ส่ง
  function aes(pass, salt, n) {
    const id = JSON.stringify([pass, salt, n]);
    if (!made.has(id)) made.set(id, crypto.subtle.importKey('raw', utf(pass), 'PBKDF2', false, ['deriveKey'])
      .then(k => crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: un64(salt), iterations: n }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])));
    return made.get(id);
  }
  const forget = () => made.clear();
  // like = ของที่เข้ารหัสไว้แล้ว ใช้ salt เดียวกันได้เพราะ iv สุ่มใหม่ทุกครั้ง
  async function seal(words, pass, like) {
    const s = like?.s || b64(crypto.getRandomValues(new Uint8Array(16))), n = like?.n || ROUNDS, i = crypto.getRandomValues(new Uint8Array(12));
    const d = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: i }, await aes(pass, s, n), utf(words)));
    return { s, i: b64(i), n, d: b64(d) };
  }
  async function unseal(key, pass) {
    try { return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: un64(key.i) }, await aes(pass, key.s, key.n), un64(key.d))); } catch { throw fail('key'); }
  }

  /* รายชื่อ Item ของทุกร้าน: Map ชื่อ → { item, group, at: ร้านที่พบ } มีแค่ชื่อ ไม่มีจำนวนหรือยอดเงิน */
  function note(book, k, item, group, at) {
    const e = book.get(k) || book.set(k, { item, group, at: new Set() }).get(k); let more = false;
    for (const c of at) if (!e.at.has(c)) { e.at.add(c); more = true; } return more;
  }
  function bookText(book) {
    const c = [...new Set([...book.values()].flatMap(e => [...e.at]))].sort();
    return JSON.stringify({ c, i: [...book].sort(([a], [b]) => a < b ? -1 : 1).map(([, e]) => [e.item, e.group, [...e.at].map(x => c.indexOf(x)).sort((a, b) => a - b)]) });
  }
  function bookRead(words, keyOf) {
    const b = new Map(); let x; try { x = JSON.parse(words); } catch { return b; }
    if (Array.isArray(x?.i) && Array.isArray(x.c)) for (const r of x.i) if (Array.isArray(r) && typeof r[0] === 'string' && typeof r[1] === 'string' && Array.isArray(r[2])) note(b, keyOf(r[0]), r[0], r[1], r[2].map(n => x.c[n]).filter(c => typeof c === 'string'));
    return b;
  }

  // รวมเฉพาะสิ่งที่เครื่องนี้แก้เข้ากับค่ากลางล่าสุด สองคนแก้คนละ Item พร้อมกันจึงไม่ทับกัน
  function merge(base, mine, now) {
    const one = (b, m, n) => { const o = { ...n }; for (const k of new Set([...Object.keys(b), ...Object.keys(m)])) if (JSON.stringify(b[k]) !== JSON.stringify(m[k])) { if (m[k]) o[k] = m[k]; else delete o[k]; } return o; };
    return { groups: one(base.groups, mine.groups, now.groups), items: one(base.items, mine.items, now.items) };
  }

  async function call(at, path, { token, method = 'GET', body } = {}) {
    let r;
    try { r = await fetch(`${API}/repos/${at.owner}/${at.repo}${path}`, { method, cache: 'no-cache', headers: { Accept: 'application/vnd.github+json', ...(token && { Authorization: 'Bearer ' + token }), ...(body && { 'Content-Type': 'application/json' }) }, body: body && JSON.stringify(body) }); } catch { throw fail('offline'); }
    if (r.ok) return r.json();
    const spent = r.status === 429 || (r.status === 403 && r.headers.get('x-ratelimit-remaining') === '0');
    throw fail(spent ? 'busy' : token && [401, 403, 404].includes(r.status) ? 'key' : 'offline');
  }
  const open = r => { const x = parse(r.body); if (!x) throw fail('broken'); return { ...x, at: r.updated_at || '' }; };
  const read = async (at, token) => open(await call(at, '/issues/' + ISSUE, { token }));
  const write = async (at, token, x) => open(await call(at, '/issues/' + ISSUE, { token, method: 'PATCH', body: { body: text(x) } }));

  // กุญแจใหม่: ต้องเป็นแบบจำกัดสิทธิ์ และต้องเขียนโค้ดเว็บไม่ได้
  async function install(at, token, pass) {
    if (!/^github_pat_\w{20,}$/.test(token)) throw fail('kind');
    const now = await read(at, token); let wide = true;
    try { await call(at, '/git/blobs', { token, method: 'POST', body: { content: 'x', encoding: 'utf-8' } }); } catch (e) { if (e.code !== 'key') throw e; wide = false; }
    if (wide) throw fail('wide');
    return write(at, token, { ...now, key: await seal(token, pass) });
  }
  const keyPage = at => 'https://github.com/settings/personal-access-tokens/new?' + new URLSearchParams({ name: 'COGS settings', description: 'Shared settings for ' + at.repo, target_name: at.owner, expires_in: 'none', issues: 'write' });

  return { place, parse, text, seal, unseal, forget, note, bookText, bookRead, merge, read, write, install, keyPage };
})();
if (typeof module !== 'undefined') module.exports = SHARE;
