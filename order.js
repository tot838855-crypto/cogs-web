// คำนวณของที่ต้องสั่ง: รอบส่ง เวลาตัดรอบ ของที่เหลือ ของที่สั่งไว้แล้ว และยอดใช้ต่อวัน ไม่แตะหน้าเว็บ จึงทดสอบแยกได้
const ORDER = (() => {
  const DAY = 864e5, add = (d, n) => new Date(Date.parse(d) + n * DAY).toISOString().slice(0, 10), gap = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);
  const dow = d => new Date(d + 'T00:00:00Z').getUTCDay(), EPS = 1e-6;

  // ชื่อหมวดเรียงเหมือนแท็บใน e-Ordering
  const CATS = ['Supplies Used', 'วัตถุดิบ-แบรนด์', 'Frozen-wing', 'Sauce', 'Packaging', 'อื่น ๆ'];
  // days = {วันที่ของเข้า (0 = อาทิตย์): ต้องสั่งล่วงหน้ากี่วัน}, cut = เวลาตัดรอบ, hol = ไม่ส่งวันหยุดนักขัตฤกษ์, ask = ตารางรอบส่งไม่ได้บอกไว้ ต้องให้คนตรวจ
  const every = (list, n) => Object.fromEntries(list.map(d => [d, n]));
  const ROUNDS = [
    { id: 'supply', cat: 0, name: 'ของใช้และทำความสะอาด', days: { 2: 4, 5: 4 }, cut: '10:00' },
    { id: 'wing', cat: 1, name: 'Classic wing', days: every([0, 1, 2, 3, 4, 5, 6], 7), cut: '10:00' },
    { id: 'ff', cat: 1, name: 'เฟรนช์ฟรายส์', days: every([1, 2, 3, 4, 5, 6], 7), cut: '10:00', hol: true },
    { id: 'slaw', cat: 1, name: 'Coleslaw', days: every([2, 4, 6], 7), cut: '10:00' },
    { id: 'parm', cat: 1, name: 'พาร์มีซานชีส', days: every([1, 2, 3, 4, 5, 6], 7), cut: '10:00', was: { days: every([2, 4, 6], 7), cut: '10:00' } },
    { id: 'frozen', cat: 2, name: 'Boneless / Tender', days: every([1, 3, 5], 3), cut: '10:00' },
    { id: 'sauce', cat: 3, name: 'Sauce และผงปรุงรส', days: { 1: 4, 3: 3, 5: 3 }, cut: '09:00' },
    { id: 'pack', cat: 4, name: 'Packaging', days: { 2: 4, 5: 4 }, cut: '10:00' },
    { id: 'milk', cat: 5, name: 'นม', days: every([2, 4, 6], 1), cut: '15:00' },
    { id: 'drink', cat: 5, name: 'ไทยน้ำทิพย์', days: every([1, 4], 0), cut: '', was: { days: every([1, 4], 1), cut: '' } }, // สั่งวันที่ของเข้าได้เลย
    { id: 'rest', cat: 5, name: 'ของที่ไม่อยู่ในตารางหมวดสั่ง', days: { 2: 4, 5: 4 }, cut: '10:00', ask: 'ของกลุ่มนี้ไม่อยู่ในตารางหมวดสั่ง ตอนนี้ตั้งรอบไว้เท่ากับของแห้ง' },
  ];
  // was = รอบที่เคยตั้งเผื่อไว้ก่อนรู้ของจริง เครื่องที่กด "ถูกแล้ว" ไว้ตอนนั้นให้เปลี่ยนมาใช้รอบจริง (ค่าที่คนแก้เองหลังจากนี้มี v จึงไม่โดน)
  const stale = (id, own) => { const w = ROUNDS.find(r => r.id === id)?.was; return !!w && !!own && !own.v && !own.hol && own.cut === w.cut && JSON.stringify(own.days) === JSON.stringify(w.days); };
  // จัดเข้ารอบจากชื่อกลุ่มและชื่อ Item เท่านั้น Item ใหม่ในกลุ่มเดิมเข้ารอบเอง ที่ไม่รู้จักไปอยู่กลุ่มท้าย ไม่หายไปไหน
  const PARM = /พาร์มี|พาเม|parmesan|blue cheese|worcestershire|ice cream/i;
  // อยู่กลุ่ม Supplies Used ในรายงาน แต่ใน e-Ordering สั่งที่แท็บ Packaging
  const ONPACK = /napkin|magnesol|^ทิชชูเปียก|^กระดาษกรอง|thermal\s*80|^หลอด?ตรง|^alcohol|^brother|^co2|^label?เทอร์มอล/i;
  // มีใน e-Ordering แต่ร้านไม่ได้ใช้: ไม่แสดง จนกว่าสาขาไหนจะมีของหรือมียอดใช้จริง
  const UNUSED = /blue cheese \(|worcestershire|ice cream/i;
  function roundOf(group, item) {
    const g = String(group || ''), n = String(item || '');
    if (/cleaning suppl|supplies used/i.test(g)) return ONPACK.test(n) ? 'pack' : 'supply';
    if (/^(packag|kitchen suppl)/i.test(g) || /^น้ำมันถั่วเหลือง|soy ?bean oil/i.test(n)) return 'pack'; // น้ำมันทอดสั่งในหมวด Packaging
    if (/^seasoning/i.test(g)) return PARM.test(n) ? 'parm' : 'sauce';
    if (/^sauce/i.test(g) || /batter mix|coleslaw dressing|mayonnaise|nacho cheese|butter flavou?red/i.test(n)) return 'sauce';
    if (/^drink/i.test(g)) return /^นม|นมสด|milk/i.test(n) ? 'milk' : 'drink';
    if (/wing ?stick|middle wing|chilled.*wing/i.test(n)) return 'wing';
    if (PARM.test(n)) return 'parm';
    if (/farm frites|french fr(y|ies)|เฟรนช์ฟราย/i.test(n)) return 'ff';
    if (/coleslaw|โคลสลอว์/i.test(n)) return 'slaw';
    if (/สันในไก่|เนื้อน่องไก่|boneless|tender/i.test(n)) return 'frozen';
    return 'rest';
  }

  // Lead Time = สั่งก่อนวันของเข้ากี่วัน [น้อยสุด, มากสุด] ตามรอบของร้าน (own = รอบที่ร้านแก้เอง) ของที่ไม่อยู่ในตารางรอบส่งคืน null ไม่เดาให้
  function lead(i, own) {
    const r = ROUNDS.find(r => r.id === roundOf(i.group, i.item)), o = own?.[r.id], mine = o && !stale(r.id, o); if (!mine && (r.ask || UNUSED.test(i.item))) return null;
    const d = Object.values((mine ? o : r).days); return d.length ? [Math.min(...d), Math.max(...d)] : null;
  }

  // วันหยุดนักขัตฤกษ์: วันที่ตายตัวใช้ทุกปี วันพระและวันชดเชยต้องเติมปีต่อปี
  const FIXED = ['01-01', '04-06', '04-13', '04-14', '04-15', '05-01', '05-04', '06-03', '07-28', '08-12', '10-13', '10-23', '12-05', '12-10', '12-31'];
  const MOVING = ['2027-02-21', '2027-02-22', '2027-05-20', '2027-07-18', '2027-07-19', '2027-10-25', '2027-12-06'];
  const holiday = d => FIXED.includes(d.slice(5)) || MOVING.includes(d);

  // เวลาไทยเสมอ ไม่ขึ้นกับเครื่อง
  const now = ms => { const t = new Date(ms + 7 * 36e5).toISOString(); return { d: t.slice(0, 10), t: t.slice(11, 16) }; };
  // รอบถัดไปของกลุ่มนี้: order = วันสุดท้ายที่สั่งได้, arrive = วันของเข้า, next = วันของเข้ารอบถัดจากนั้น, late = วันนี้แต่เลยเวลาตัดรอบแล้ว
  function slots(r, at, n = 8) {
    const out = [], ok = d => r.days[dow(d)] != null && !(r.hol && holiday(d));
    for (let k = 0; k < 60 && out.length <= n; k++) {
      const a = add(at.d, k); if (!ok(a)) continue;
      const o = add(a, -r.days[dow(a)]); if (o < at.d) continue;
      out.push({ order: o, arrive: a, late: o === at.d && !!r.cut && at.t >= r.cut });
    }
    out.forEach((s, i) => { s.next = out[i + 1]?.arrive; });
    return out.slice(0, n).filter(s => s.next);
  }

  /* สั่งทีละเท่าไร: ตามขั้นต่ำใน e-Ordering ในตารางมีเฉพาะตัวที่ชื่อบอกไม่ได้
     ที่เหลือเป็นไปตามชื่อ: ของที่นับเป็นชิ้นสั่งเป็นแพ็คในสุด เช่น (1x20x50) = 50 นอกนั้นสั่งทีละ 1 หน่วย */
  const MIN = [
    [/^(สันในไก่|เนื้อน่องไก่)/, 14], [/middle wing|wingstick/i, 2], [/farm frites/i, 30], [/^โคลสลอว์/, 10], [/^พาร์มีซาน/, 8], [/danish blue cheese|worcestershire/i, 12], [/ice cream/i, 100],
    [/batter mix|butter flavou?red|^seasoning, garlic/i, 2], [/export ranch/i, .454], [/coleslaw dressing|mayonnaise/i, 4],
    [/magnesol|^กระดาษม้วน|^stk\.วันผลิต/i, 10], [/^กระดาษกรอง/, 100],
  ];
  function packOf(i) {
    const n = i.item, hit = MIN.find(([re]) => re.test(n)); if (hit) return hit[1];
    const U = String(i.unit || '').split('(')[0].trim().toUpperCase(), last = +([...n.matchAll(/\([^()]*\d[^()]*[x*@]\s*(\d+)\s*(?:ea|bt)?\s*\)/gi)].pop() || [])[1] || 1;
    return U === 'BT' && /^drink/i.test(i.group || '') || U === 'EA' && last >= 50 ? last : 1; // น้ำขวดของไทยน้ำทิพย์ไม่อยู่ใน e-Ordering สั่งเป็นแพ็ค
  }

  /* คำนวณทั้งหน้า
     base = รายงานล่าสุดของสาขา, count = {date, list:[{item,count}]} จากไฟล์ Closing ที่ใหม่กว่า, olds = รายงานรอบอื่นของสาขาเดียวกัน
     pace = COGS.pace ของ base ใช้เฉลี่ยรวมไฟล์เก่า ให้ตรงกับเฉลี่ยใช้/วันในหน้ารายงาน
     st = ค่าที่คนใส่ {stock:{item:{v,d}}, pend:{item:{v,at,t}}, pack, rounds, sent:[{round,arrive,t,items}], rate, buf}, week = ผลจาก COGS.weekSplit, at = {d,t} */
  function build({ base, count, olds = [], st = {}, week, at, pick = {}, pace = null }) {
    const sent = st.sent || [], buf = st.buf ?? 1, N = gap(base.start, base.end) + 1;
    const f = week && !week.real && week.per[0] > 0 && week.per[1] > 0 ? week.per.map(p => p * (week.n[0] + week.n[1])) : [1, 1];
    const w = d => { const x = dow(d); return f[x >= 1 && x <= 4 ? 0 : 1]; }, load = (a, b) => { let t = 0; for (let d = a; d <= b; d = add(d, 1)) t += w(d); return t; };
    const cnt = count && count.date > base.end ? new Map(count.list.filter(c => c.count != null).map(c => [c.item, c.count])) : new Map();
    const came = (n, a, b, t = 0) => sent.reduce((s, o) => s + (o.arrive >= a && o.arrive <= b && o.t > t ? o.items[n] || 0 : 0), 0); // ของที่บันทึกว่าสั่งแล้ว เข้าช่วงนี้
    const items = [...base.items]; const have = new Set(items.map(i => i.item));
    for (const c of count?.list || []) if (cnt.has(c.item) && !have.has(c.item)) items.push({ group: c.group, item: c.item, unit: c.unit, open: 0, recv: 0, actual: 0, close: 0 });

    const cards = ROUNDS.map(r => { const own = st.rounds?.[r.id]; return own ? { ...r, ...own, ask: '' } : { ...r }; }).map(r => {
      const done = new Set(sent.filter(o => o.round === r.id).map(o => o.arrive)), all = slots(r, at, 8 + done.size), free = all.filter(s => !done.has(s.arrive));
      return { ...r, slots: free.slice(0, 8), slot: free.find(s => s.arrive === pick[r.id]) || free.find(s => !s.late) || null, sent: sent.filter(o => o.round === r.id && o.arrive >= at.d).sort((a, b) => a.arrive < b.arrive ? -1 : 1), rows: [] };
    });
    const by = Object.fromEntries(cards.map(c => [c.id, c]));

    for (const i of items) {
      if (UNUSED.test(i.item) && ![i.open, i.recv, i.actual, i.close, cnt.get(i.item), st.stock?.[i.item]?.v].some(v => v > 0)) continue;
      const c = by[roundOf(i.group, i.item)], n = i.item, typed = st.stock?.[n], use = typed && typed.d > (cnt.has(n) ? count.date : base.end) ? typed : null;
      // ใช้วันละ: จากรายงาน ถ้ามียอดนับใหม่และสมเหตุผลให้รวมเข้าไปด้วย ถ้ารายงานไม่มียอดใช้ ดูรอบก่อน แล้วจึงคิดจากยอดที่นับได้
      const long = i.actual ? pace?.of(i) : null, U = long ? long.use : i.actual, D = long ? long.days : N;
      let rate = Math.max(0, U) / D, from = rate > 0 ? 'report' : '', stock = i.close, day = base.end, soft = false;
      const was = i.actual ? null : pace?.of(i); if (was?.use > 0) { rate = was.use / was.days; from = 'old'; stock = Math.max(0, i.close - rate * N); soft = true; }
      if (!rate) { const o = olds.find(o => o.start && o.items.some(x => x.item === n && x.actual > 0)); if (o) { rate = o.items.find(x => x.item === n).actual / (gap(o.start, o.end) + 1); from = 'old'; stock = Math.max(0, i.close - rate * N); soft = true; } }
      const measured = (v, d) => { // ใช้ไปเท่าไรตั้งแต่ต้นรอบจนถึงสิ้นวัน d เมื่อนับได้ v
        const span = gap(base.end, d), used = i.close + came(n, add(base.end, 1), d) - v, near = rate * span; if (span < 0) return;
        if (from === 'report') { if (span > 0 && used >= near * .3 && used <= near * 3) rate = (U + used) / (D + span); }
        else if (was?.use > 0) { const n = N + span, mid = was.use / was.days * n; if (used >= mid * .3 && used <= mid * 3) { rate = (was.use + used) / (was.days + n); from = 'count'; } }
        else if (used > EPS) { rate = used / (N + span); from = 'count'; }
        else if (!rate) from = 'still';
      };
      if (cnt.has(n)) { measured(cnt.get(n), count.date); stock = cnt.get(n); day = count.date; soft = false; }
      if (use) { if (from !== 'report') measured(use.v, add(use.d, -1)); stock = use.v; day = add(use.d, -1); soft = false; }
      if (!rate && st.rate?.[n] > 0) { rate = st.rate[n]; from = 'kept'; }

      // เดินทีละวันตั้งแต่วันที่นับ: ของเข้าตอนเช้า แล้วใช้ไปตามอัตราของวันนั้น ของที่ยังไม่เข้าเอามาใช้ก่อนไม่ได้
      const yest = add(at.d, -1); let left = Math.max(0, stock); for (let d = add(day, 1); d <= yest; d = add(d, 1)) left = Math.max(0, left + came(n, d, d) - rate * w(d));
      const own = st.pend?.[n], mine = own && own.at === day ? own : null, S = c.slot;
      const pend = (mine ? mine.v : 0) + (S ? came(n, at.d, S.arrive, mine ? mine.t : 0) : 0), auto = S ? came(n, at.d, S.arrive) : 0;
      const pack = st.pack?.[n] > 0 ? st.pack[n] : packOf(i);
      const row = { item: n, group: i.group, unit: i.unit, rate, from, left, about: !use && (soft || day < yest), typed: !!use, pend, mine: !!mine, auto, pack, packOwn: st.pack?.[n] > 0, day, need: 0, qty: 0, until: null, short: false };
      if (rate > EPS) {
        const into = d => came(n, d, d, mine ? mine.t : 0), start = left + (mine ? mine.v : 0);
        let x = start + into(at.d), d = at.d, k = 0; while (k < 120 && x >= rate * w(d) - EPS) { x -= rate * w(d); d = add(d, 1); x += into(d); k++; }
        row.lasts = k; row.until = k ? add(d, -1) : null;
        if (S) {
          let atA = start + into(at.d); for (let d = at.d; d < S.arrive; d = add(d, 1)) { atA -= rate * w(d); if (atA < -EPS) { row.short = true; atA = 0; } atA += into(add(d, 1)); }
          row.need = Math.max(0, rate * load(S.arrive, add(S.next, buf - 1)) - Math.max(0, atA));
          row.qty = row.need > EPS ? Math.round(Math.ceil(row.need / pack - EPS) * pack * 1000) / 1000 : 0;
        }
      }
      c.rows.push(row);
    }
    for (const c of cards) if (c.slot) c.cover = add(c.slot.next, -1);
    return { cards: cards.filter(c => c.rows.length), ratio: f[1] / f[0], at };
  }

  /* ---------- อ่านข้อความสรุปของที่สั่งแล้ว ----------
     หัวข้อ เช่น "Classic Wing ปีก/น่อง" แล้วตามด้วยบรรทัด "26/12/26 = 5/5 Bag" ตัวเลขหลายตัวเรียงตามชื่อในหัวข้อ */
  const KEYS = [ // [ชื่อสั้น, คำในหัวข้อ, ชื่อ Item, รอบ]
    ['Boneless', /boneless|เนื้อน่อง/i, /^เนื้อน่องไก่|boneless/i, 'frozen'], ['Tender', /tender|สันใน/i, /^สันในไก่|tender/i, 'frozen'],
    ['ปีก', /(?<!น่อง)ปีก|middle/i, /middle wing/i, 'wing'], ['น่อง', /(?<!เนื้อ)น่อง|stick/i, /wing ?stick/i, 'wing'],
    ['Coleslaw', /cole ?slaw(?!.*dressing)|โคลสลอ/i, /./, 'slaw'], ['FF', /\bff\b|fries|frites|ฟราย/i, /./, 'ff'], ['Parmesan', /pa?r?m[ae]s[ae]n|พาร์มี|พาเม/i, /พาร์มี|พาเม|parmesan/i, 'parm'], ['นม', /^นม|\bmilk/i, /./, 'milk'],
  ];
  const isKey = (k, i) => k[2].test(i.item) && roundOf(i.group, i.item) === k[3], labelOf = i => KEYS.find(k => isKey(k, i))?.[0] || '';
  // 1 ลัง/ถุงของตัวที่รายงานนับเป็นกิโล เท่ากับกี่กิโล (จากหน่วยในไฟล์ Closing)
  const SIZE = [[/farm frites/i, 'case', 15], [/^พาร์มีซาน/, 'case', 8], [/middle wing|wing ?stick/i, 'bag', 2]];
  const KIND = [['kg', /^(kgs?|กก|กิโล|โล)/i], ['case', /^(cases?|cs|ctn|carton|ลัง)/i], ['bag', /^(bags?|packs?|pac|pkt|ถุง|แพ็?[คก])/i], ['bt', /^(bt|btl|bottles?|ขวด)/i], ['box', /^(box|กล่อง)/i], ['gal', /^(gal|แกลลอน)/i], ['ea', /^(ea|pcs?|ชิ้น|อัน)/i]], kind = u => KIND.find(([, re]) => re.test(u))?.[0] || '';
  function sizeOf(i, unit) {
    const k = kind(unit), own = kind(String(i.unit || '')); if (!k || k === own) return 1;
    return SIZE.find(([re, x]) => x === k && re.test(i.item))?.[2] || (own === 'kg' || k === 'kg' ? null : packOf(i));
  }
  function heading(text, items) {
    const hit = KEYS.map(k => ({ k, at: text.search(k[1]) })).filter(x => x.at >= 0).sort((a, b) => a.at - b.at).map(x => x.k);
    const keys = hit.length ? hit : /wing|ไก่สด/i.test(text) ? KEYS.filter(k => k[3] === 'wing') : [];
    if (keys.length) return keys.map(k => ({ label: k[0], item: items.find(i => isKey(k, i)) }));
    const words = text.toLowerCase().replace(/สั่งเข้า|สั่งแล้ว|สั่ง|ของเข้า|เข้า|ล่วงหน้า\s*\d*\s*(วัน)?/g, ' ').split(/[^a-z0-9ก-๙.]+/).filter(x => x.length > 2);
    const m = words.length ? items.filter(i => words.every(x => i.item.toLowerCase().includes(x))) : []; return m.length === 1 ? [{ label: '', item: m[0] }] : null;
  }
  const LINE = /^(.*?)(?<!\d)(\d{1,2})\s*[/.-]\s*(\d{1,2})(?:\s*[/.-]\s*(\d{4}|\d{2}))?\s*(?:[=:→–-]\s*)?((?<![\d/.-])\d[\d.,]*(?:\s*\/\s*\d[\d.,]*)*)\s*([a-zก-๙]*)\.?(.*)$/i;
  function read(text, items, today) {
    const out = { groups: [], bad: [], fixed: [] }, by = {}; let cur = null, head = '';
    const day = (d, m, y) => { const s = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`, t = Date.parse(s); return t && new Date(t).toISOString().slice(0, 10) === s ? s : null; };
    for (const raw of String(text).replace(/[\u200b-\u200d\u2060\ufe0f\ufeff]/g, '').replace(/\u00a0/g, ' ').split(/\r?\n/)) {
      const line = raw.replace(/\p{Extended_Pictographic}/gu, m => /[\d*#]/.test(m) ? m : ' ').trim(); if (!line) continue;
      const m = line.match(LINE), top = (m ? m[1] : line).replace(/^[\s*•·–-]+/, '').trim();
      if (/[a-zก-๙]/i.test(top.replace(/สั่งเข้า|สั่งแล้ว|สั่ง|ของเข้า|เข้า|วันที่|ล่วงหน้า\s*\d*\s*(วัน)?/g, ''))) { cur = heading(top, items); head = top; }
      if (!m) continue;
      const no = why => out.bad.push({ line, why });
      if (!cur) { no(head ? `ไม่รู้จัก "${head}"` : 'ไม่มีชื่อของอยู่ข้างบน'); continue; }
      const ty = +today.slice(0, 4), y = m[4] ? +m[4] < 100 ? +m[4] + (+m[4] >= 60 ? 1957 : 2000) : +m[4] > 2400 ? +m[4] - 543 : +m[4] : 0;
      const typed = y && day(m[2], m[3], y), dates = [ty - 1, ty, ty + 1].map(y => day(m[2], m[3], y)).filter(Boolean).sort((a, b) => Math.abs(gap(today, a)) - Math.abs(gap(today, b)));
      const arrive = typed && Math.abs(gap(today, typed)) <= 60 ? typed : dates[0]; // พิมพ์ปีผิด (มักเป็นตอนข้ามปี) ใช้ปีที่ใกล้วันนี้ที่สุด
      if (!arrive || Math.abs(gap(today, arrive)) > 60) { no('วันที่ไม่ถูก'); continue; }
      const v = m[5].split('/').map(x => +x.replace(/,/g, '')), miss = cur.find(c => !c.item); if (miss) { no(`ไม่มี ${miss.label} ในรายงานของร้านนี้`); continue; }
      if (v.length !== cur.length || v.some(x => !(x >= 0))) { no(`หัวข้อมี ${cur.length} ชื่อ แต่มีตัวเลข ${v.length} ตัว`); continue; }
      const size = cur.map(c => sizeOf(c.item, m[6])); if (size.includes(null)) { no(`ไม่รู้ว่า 1 ${m[6]} เท่ากับกี่ ${cur[0].item.unit.split('(')[0]}`); continue; }
      if (typed !== arrive && y) out.fixed.push(arrive);
      const round = roundOf(cur[0].item.group, cur[0].item.item), key = round + '|' + cur.map(c => c.item.item).join('|');
      const g = by[key] || (by[key] = { round, items: cur.map(c => ({ item: c.item.item, unit: c.item.unit.split('(')[0], label: c.label })), sizes: [], rows: [] }); if (!out.groups.includes(g)) out.groups.push(g);
      if (size[0] !== 1 && !g.sizes.some(s => s.unit === m[6])) g.sizes.push({ unit: m[6], n: size[0] });
      const r = g.rows.find(r => r.arrive === arrive) || g.rows[g.rows.push({ arrive, q: v.map(() => 0), note: '' }) - 1], note = m[7].replace(/[*()\s]+/g, ' ').trim();
      v.forEach((x, i) => { r.q[i] = Math.round((r.q[i] + x * size[i]) * 1000) / 1000; }); if (note) r.note = [r.note, note].filter(Boolean).join(' ');
    }
    for (const g of out.groups) g.rows.sort((a, b) => a.arrive < b.arrive ? -1 : 1);
    return out;
  }
  // รวมเข้ากับที่บันทึกไว้: วันเดียวกันของตัวเดียวกันใช้ค่าใหม่แทน วางซ้ำจึงไม่บวกซ้ำ วันอื่นที่ไม่อยู่ในข้อความคงเดิม
  function put(sent, groups, t) {
    let list = sent, k = 0;
    for (const g of groups) for (const r of g.rows) {
      const names = g.items.map(i => i.item);
      list = list.map(o => o.round === g.round && o.arrive === r.arrive ? { ...o, items: Object.fromEntries(Object.entries(o.items).filter(([n]) => !names.includes(n))) } : o).filter(o => Object.keys(o.items).length);
      const items = Object.fromEntries(names.map((n, i) => [n, r.q[i]]).filter(x => x[1] > 0)); if (Object.keys(items).length) list.push({ round: g.round, arrive: r.arrive, t: t + k++, items, ...(r.note ? { note: r.note } : {}), pasted: 1 });
    }
    return list;
  }
  return { read, put, labelOf, CATS, ROUNDS, stale, roundOf, lead, holiday, now, slots, packOf, build, add, dow };
})();
if (typeof module !== 'undefined') module.exports = ORDER;
