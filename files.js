/* รายชื่อไฟล์ร้าน ใช้ทั้งในหน้าเว็บและในงานตามเวลาของ GitHub (.github/files.mjs)
   งานตามเวลาอ่านโฟลเดอร์แล้ววางรายชื่อแบบเข้ารหัสไว้ที่ branch "files" หน้าเว็บอ่านมารวมกับหมวดที่จัดไว้
   กุญแจมาจากรหัสโฟลเดอร์ ซึ่งหน้าเว็บรู้หลังพิมพ์ชื่อสาขาแล้วเท่านั้น */
const SHELF = (() => {
  const NEW = 'เพิ่มใหม่', DAYS = 14, NATIVE = ['document', 'spreadsheets', 'presentation'];
  const b64 = u => btoa(Array.from(u, c => String.fromCharCode(c)).join('')), un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const dirId = s => /folders\/([\w-]{15,})/.exec(s ?? '')?.[1] || /^\s*([\w-]{15,})\s*$/.exec(s ?? '')?.[1] || '';
  const plain = s => s.replace(/<[^>]*>/g, '').replace(/&#(x?)([0-9a-f]+);/gi, (_, x, n) => String.fromCodePoint(parseInt(n, x ? 16 : 10))).replace(/&(lt|gt|quot|apos|nbsp|amp);/g, (_, k) => ({ lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', amp: '&' })[k]).trim();
  // หน้ารายการของโฟลเดอร์ → [{ id, name, kind }] หรือ null ถ้าไม่ใช่หน้ารายการ
  function parse(html) {
    if (!/class="flip-entries/.test(html)) return null;
    return html.split(/<div class="flip-entry"/).slice(1).map(e => {
      const id = /id="entry-([\w-]+)"/.exec(e)?.[1], name = /class="flip-entry-title">([\s\S]*?)<\/div>/.exec(e)?.[1], to = /<a href="([^"]+)"/.exec(e)?.[1] || '';
      return id && name != null && { id, name: plain(name), kind: /\/folders\//.test(to) ? 'dir' : NATIVE.find(k => to.includes(`docs.google.com/${k}/`)) || '' };
    }).filter(Boolean);
  }
  const aes = async (dir, use) => crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', new TextEncoder().encode('files:' + dir)), 'AES-GCM', false, [use]);
  async function seal(dir, x) {
    const iv = crypto.getRandomValues(new Uint8Array(12)), d = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aes(dir, 'encrypt'), new TextEncoder().encode(JSON.stringify(x)));
    return JSON.stringify({ v: 1, i: b64(iv), d: b64(new Uint8Array(d)) });
  }
  async function open(dir, text) {
    try {
      const x = JSON.parse(text), o = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: un64(x.i) }, await aes(dir, 'decrypt'), un64(x.d))));
      return Array.isArray(o.files) && o.files.every(f => Array.isArray(f) && typeof f[0] === 'string' && typeof f[1] === 'string') ? o : null;
    } catch { return null; }
  }
  // วันที่เห็นครั้งแรกของแต่ละไฟล์ รอบแรกสุดไม่นับว่าใหม่
  const since = (files, old, today) => { const was = old && new Map(old.files.map(f => [f[0], f[4] || ''])); return files.map(f => [...f.slice(0, 4), was ? was.get(f[0]) ?? today : '']); };
  const stem = n => n.normalize('NFC').replace(/(\.(pdf|docx?|xlsx?|pptx?|csv|jpe?g|png|gif|webp|heic|mp4|mov|txt|zip))+\s*$/i, '').replace(/\s*\(\d+\)\s*$/, '').trim();
  const title = n => stem(n).replace(/_+/g, ' ').replace(/\s+/g, ' ').trim() || n;
  const same = (a, b) => stem(a).toLowerCase() === stem(b).toLowerCase();
  function guess(cats, name) {
    const hit = cats.filter(([, , w]) => w && new RegExp(w, 'i').test(stem(name)));
    return hit.length === 1 ? hit[0][0] : NEW; // เข้าได้หลายหมวดหรือไม่เข้าเลย = ไม่เดา
  }
  /* base.cats = [[หมวด, [[รหัส, ชื่อที่แสดง, ชื่อไฟล์]], คำที่บอกหมวด]]
     live.files = [[รหัส, ชื่อไฟล์, โฟลเดอร์ย่อย, ชนิด, วันที่เห็นครั้งแรก]]
     คืน cats แบบเดียวกัน แต่ละไฟล์ = [รหัส, ชื่อที่แสดง, ชื่อไฟล์, ชนิด, ใหม่ไหม] */
  function merge(base, live, today) {
    if (!live?.files?.length) return base;
    const cats = new Map(base.cats.map(([c, , w]) => [c, { w, a: [] }])), known = new Set(base.cats.flatMap(([, a]) => a.map(f => f[0]))), at = new Map(live.files.map(f => [f[0], f])), used = new Set();
    const put = (c, f) => { if (!cats.has(c)) cats.set(c, { a: [] }); cats.get(c).a.push(f); };
    const age = d => (Date.parse(today) - Date.parse(d)) / 864e5, fresh = g => !!g[4] && age(g[4]) < DAYS;
    for (const [c, a] of base.cats) for (const f of a) {
      const old = at.get(f[0]), g = old || live.files.find(x => !known.has(x[0]) && !used.has(x[0]) && same(x[1], f[2]));
      if (!g) continue; // ลบออกจากโฟลเดอร์แล้ว
      // เปลี่ยนชื่อไฟล์ในโฟลเดอร์ = ใช้ชื่อใหม่ ย้ายเข้าโฟลเดอร์ย่อย = ใช้หมวดตามโฟลเดอร์
      used.add(g[0]); put(g[2] || c, [g[0], old && g[1] !== f[2] ? title(g[1]) : f[1], g[1], g[3] || '', fresh(g)]);
    }
    for (const g of live.files) if (!used.has(g[0])) put(g[2] || guess(base.cats, g[1]), [g[0], title(g[1]), g[1], g[3] || '', fresh(g)]);
    const out = [...cats].filter(([, v]) => v.a.length).map(([c, v]) => [c, v.a.map((f, i) => [f, i]).sort((x, y) => y[0][4] - x[0][4] || x[1] - y[1]).map(x => x[0]), v.w]);
    return { ...base, cats: [...out.filter(([c]) => c === NEW), ...out.filter(([c]) => c !== NEW)] };
  }
  function links([id, , , kind]) {
    const d = 'https://drive.google.com/', i = encodeURIComponent(id), g = NATIVE.includes(kind) && `https://docs.google.com/${kind}/d/${i}/`;
    return { cover: `${d}thumbnail?id=${i}&sz=w480`, view: g ? g + 'edit' : `${d}file/d/${i}/view`, show: g ? g + 'preview' : `${d}file/d/${i}/preview`,
      get: g ? g + { document: 'export?format=pdf', spreadsheets: 'export?format=xlsx', presentation: 'export/pdf' }[kind] : `${d}uc?export=download&id=${i}` };
  }
  function kindOf([, , name, kind]) {
    const x = /\.([a-z0-9]{2,5})\s*$/i.exec(name)?.[1].toLowerCase();
    return { document: 'เอกสาร', spreadsheets: 'ตาราง', presentation: 'สไลด์' }[kind] || { pdf: 'PDF', xlsx: 'Excel', xls: 'Excel', pptx: 'PowerPoint', ppt: 'PowerPoint', docx: 'Word', doc: 'Word', jpg: 'รูปภาพ', jpeg: 'รูปภาพ', png: 'รูปภาพ', heic: 'รูปภาพ', webp: 'รูปภาพ', mp4: 'วิดีโอ', mov: 'วิดีโอ' }[x] || x?.toUpperCase() || 'ไฟล์';
  }
  return { NEW, dirId, parse, seal, open, since, title, guess, merge, links, kindOf };
})();
if (typeof module !== 'undefined') module.exports = SHELF;
