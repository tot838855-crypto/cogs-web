/* ตารางกะรายสัปดาห์ (อังคารถึงจันทร์ แท็บละสัปดาห์) → จำนวน Full-time และชั่วโมงของ Part-time รายคนตามรอบค่าแรง
   อ่านเฉพาะชื่อเล่นกับเวลาเข้าออก ชื่อแท็บที่ไม่มีจริงจะได้แท็บแรกของไฟล์มาแทน ซึ่งอาจเป็นข้อมูลส่วนตัว
   จึงอ่านแค่แถวหัววันที่ก่อนเสมอ วันที่ตรงแล้วถึงอ่านเวลา */
const ROSTER = (() => {
  const S = typeof SALES !== 'undefined' ? SALES : require('./sheet.js');
  const DAY = 864e5, HEAD = 'E2:W2', BODY = 'D2:Y80', add = (d, n) => new Date(Date.parse(d) + n * DAY).toISOString().slice(0, 10), dm = d => d.split('-').map(Number);
  // วันอังคารแรกของทุกสัปดาห์ที่คาบเกี่ยวรอบนี้
  function weeks(start, end) { const a = []; for (let d = add(start, -(new Date(start + 'T00:00:00Z').getUTCDay() + 5) % 7); d <= end; d = add(d, 7)) a.push(d); return a; }
  // ชื่อแท็บที่เคยใช้ "22-28/12/26" "27/10-2/11/26" "03/11-09/11/26" ต้นปีมักพิมพ์เป็นปีเก่า
  function names(d) {
    const [, m, a] = dm(d), [y, n, b] = dm(add(d, 6)), two = v => String(v).padStart(2, '0');
    return [...new Set([y, y - 1].flatMap(v => [[a, b, n], [`${a}/${m}`, b, n], [`${two(a)}/${two(m)}`, two(b), two(n)], [two(a), two(b), two(n)]].map(([p, q, r]) => `${p}-${q}/${r}/${v % 100}`)))];
  }
  const cell = (r, i) => { const c = r?.c?.[i]; return c?.v ?? c?.f ?? null; };
  // หัวตารางต้องเป็นวันของสัปดาห์นั้นเกินครึ่ง ไม่ดูปีเพราะพิมพ์ผิดบ่อย
  function dated(table, d) {
    let n = 0;
    for (let i = 0; i < 7; i++) { const v = String(cell(table?.rows?.[0], i * 3) ?? ''), g = /^Date\(\d+,(\d+),(\d+)/.exec(v), t = /^\s*(\d{1,2})\s*\/\s*(\d{1,2})\b/.exec(v), [, m, a] = dm(add(d, i)); if (g ? +g[1] + 1 === m && +g[2] === a : t && +t[1] === a && +t[2] === m) n++; }
    return n >= 4;
  }
  // 17.30 คือ 17:30 น.
  const clock = v => { const t = typeof v === 'number' ? v.toFixed(2) : String(v ?? '').trim(), x = /^(\d{1,2})(?:[.:](\d{1,2}))?$/.exec(t); if (!x) return null; const h = +x[1], m = +(x[2] || '0').padEnd(2, '0'); return h <= 24 && m < 60 ? h + m / 60 : null; };
  // อยู่เกิน 8 ชม. หักพัก 1 ชม. แต่ไม่ต่ำกว่า 8
  const work = (a, b) => { const g = b > a ? b - a : b - a + 24; return Math.round((g > 8 ? Math.max(8, g - 1) : g) * 100) / 100; };
  const PT = /\(\s*p\s*\.?\s*t\s*\.?\s*\)|\spt\.?$/i;
  // → [{ n: ชื่อเล่น, pt, on: [[วันที่, ชม.]], bad: [วันที่] }]
  function read(table, d) {
    const out = [];
    for (const r of (table?.rows || []).slice(1)) {
      const raw = String(cell(r, 0) ?? '').trim(); if (/^(total|labor)/i.test(raw)) break; if (!raw) continue; // ใต้ Total เป็นตัวเลขอื่น ไม่ใช่เวลา
      const n = raw.replace(PT, '').replace(/\s+/g, ' ').trim(), on = [], bad = [];
      for (let i = 0; i < 7; i++) { const a = clock(cell(r, 1 + i * 3)), b = clock(cell(r, 2 + i * 3)), day = add(d, i); if (a != null && b != null && a !== b) on.push([day, work(a, b)]); else if (a != null || b != null) bad.push(day); }
      if (n && (on.length || bad.length)) out.push({ n, pt: PT.test(raw), on, bad });
    }
    return out;
  }
  // got = [{ d: วันอังคารของสัปดาห์, rows }] คนที่เปลี่ยนเป็น PT กลางรอบ นับตามสัปดาห์ล่าสุดที่มีชื่อ
  function total(got, start, end) {
    const all = new Map();
    for (const { rows } of [...got].sort((a, b) => a.d < b.d ? -1 : 1)) for (const r of rows) {
      const on = r.on.filter(x => x[0] >= start && x[0] <= end), bad = r.bad.filter(x => x >= start && x <= end); if (!on.length && !bad.length) continue;
      let k = r.n, e, j = 1; while ((e = all.get(k)) && on.some(x => e.on.has(x[0]))) k = `${r.n} (${++j})`; // ชื่อเล่นซ้ำกันสองคน
      if (!e) all.set(k, e = { on: new Map(), bad: [] }); e.pt = r.pt; e.bad.push(...bad); for (const x of on) e.on.set(...x);
    }
    const part = [], bad = []; let full = 0;
    for (const [n, e] of all) {
      if (e.pt) { const h = [...e.on.values()]; part.push([n, Math.round(h.reduce((t, v) => t + v, 0) * 100) / 100, h.filter(v => v >= 8).length]); bad.push(...e.bad.map(d => [n, d])); } else full++;
    }
    return { full, part: part.sort((a, b) => b[1] - a[1]), bad };
  }

  // known = ชื่อแท็บที่เคยเจอ { วันอังคาร: ชื่อ }  คืน null ถ้าไม่มีสัปดาห์ไหนของรอบนี้เลย
  function reader(id, get, known = {}) {
    const ask = (tab, range) => get(`https://docs.google.com/spreadsheets/d/${id}/gviz/tq?tqx=out:json&headers=0&range=${range}&sheet=${encodeURIComponent(tab)}`).then(S.body);
    async function week(d) { for (const t of new Set([known[d], ...names(d)].filter(Boolean))) if (dated(await ask(t, HEAD), d)) return { d, tab: t, rows: read(await ask(t, BODY), d) }; return null; }
    return async function round(start, end) {
      const list = weeks(start, end), got = (await Promise.all(list.map(week))).filter(Boolean); if (!got.length) return null;
      const has = new Set(got.map(w => w.d)), last = [...has].sort().at(-1), to = add(last, 6);
      return { ...total(got, start, end), to: to < end ? to : null, gap: list.filter(d => d < last && !has.has(d)).map(d => [d < start ? start : d, add(d, 6)]), tabs: Object.fromEntries(got.map(w => [w.d, w.tab])) };
    };
  }
  return { weeks, names, dated, clock, work, read, total, reader };
})();
if (typeof module !== 'undefined') module.exports = ROSTER;
