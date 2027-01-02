/* ตัวคำนวณ COGS: อ่านรายงาน "myInventory Status All Items by Cost Center" แล้วสรุปผล
   ทุกยอดรวมตาม "ชื่อกลุ่ม" ไม่ใช่เลขแถว จำนวน Item จึงเพิ่มหรือลดได้โดยผลไม่เพี้ยน */
const COGS = (() => {
  const FIELDS = ['group', 'item', 'unit', 'price', 'open', 'recv', 'trans', 'prod', 'actual', 'theo', 'usage', 'close', 'vari'];
  const ALIAS = {
    group: ['itemgroupname', 'itemgroup', 'groupname'],
    item: ['item', 'itemname', 'itemdescription'],
    unit: ['unit', 'uom'],
    price: ['closingprice', 'price', 'unitprice'],
    open: ['openingquantity', 'openingqty'],
    recv: ['receiptquantity', 'receiptqty'],
    trans: ['transferquantity', 'transferqty'],
    prod: ['productionquantity', 'productionqty'],
    actual: ['actualquantity', 'actualqty'],
    theo: ['theoreticalquantity', 'theoreticalqty'],
    usage: ['usagequantity', 'usageqty'],
    close: ['closingquantity', 'closingqty'],
    vari: ['variancequantity', 'varianceqty'],
  };
  const LABEL = {
    group: 'Item Group Name', item: 'Item', unit: 'Unit', price: 'Closing Price', open: 'Opening Quantity', recv: 'Receipt Quantity',
    trans: 'Transfer Quantity', prod: 'Production Quantity', actual: 'Actual Quantity', theo: 'Theoretical Quantity',
    usage: 'Usage Quantity', close: 'Closing Quantity', vari: 'Variance Quantity',
  };
  const REQUIRED = ['group', 'item', 'price', 'actual', 'theo'];
  const KNOWN = ['cleaning supplies', 'drinks', 'kitchen supplies', 'other foods', 'packaging material', 'packaging supplies',
    'produce', 'protein', 'sauce', 'seasoning', 'supplies used'];
  const TARGETS = { food: 30, paper: 2.3, total: 33, waste: 0.7, variance: 2 };

  const text = v => v == null ? '' : String(v).replace(/\s+/g, ' ').trim();
  const norm = v => text(v).toLowerCase().replace(/[^a-z]/g, '');

  // ตัวเลขจากไฟล์: รับทั้งตัวเลขจริง, "1,234.50", "(12.5)" และช่องว่าง
  function num(v) {
    if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
    let s = text(v).replace(/[,฿\s]/g, '');
    if (!s) return 0;
    const neg = /^\(.*\)$/.test(s) || /^-/.test(s) || /-$/.test(s);
    const n = parseFloat(s.replace(/[()\-+]/g, ''));
    return Number.isFinite(n) ? (neg ? -n : n) : 0;
  }
  const isNum = v => typeof v === 'number' ? Number.isFinite(v) : /^\(?-?[\d,]*\.?\d+\)?-?$/.test(text(v)) && /\d/.test(text(v));

  function cleanName(v) {
    let s = text(v);
    if (s.length > 2 && s.startsWith('"') && s.endsWith('"')) s = s.slice(1, -1);
    return s.replace(/""/g, '"').trim();
  }

  const pad = n => String(n).padStart(2, '0');
  function dates(s) {
    const m = [...text(s).matchAll(/(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/g)].map(x => [+x[1], +x[2], +x[3]]);
    if (!m.length) return null;
    const dmy = m.some(x => x[0] > 12); // รายงานเป็น เดือน/วัน/ปี; ถ้าเลขแรกเกิน 12 แปลว่าเป็น วัน/เดือน/ปี
    const iso = ([a, b, y]) => `${y > 2400 ? y - 543 : y}-${pad(dmy ? b : a)}-${pad(dmy ? a : b)}`;
    const a = iso(m[0]), b = iso(m[1] || m[0]);
    return a <= b ? [a, b] : [b, a];
  }

  function findHeader(rows) {
    let best = null;
    for (let r = 0; r < Math.min(rows.length, 60); r++) {
      const map = {};
      (rows[r] || []).forEach((c, i) => {
        const n = norm(c);
        if (n) for (const f of FIELDS) if (map[f] == null && ALIAS[f].includes(n)) map[f] = i;
      });
      const hits = Object.keys(map).length;
      if (map.group != null && map.item != null && hits >= 4 && (!best || hits > best.hits)) best = { r, map, hits };
    }
    return best;
  }

  function hash(s) {
    let h = 2166136261;
    for (const c of s) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); }
    return (h >>> 0).toString(36);
  }

  // หนึ่งชีต → หนึ่งชุดข้อมูลต่อหนึ่งสาขา (Cost Center)
  function parseSheet(rows, name) {
    const head = findHeader(rows);
    if (!head) return { error: 'nohead' };
    const { r: hr, map } = head;
    const missing = REQUIRED.filter(f => map[f] == null).map(f => LABEL[f]);
    if (missing.length) return { error: 'missing', missing };

    let span = null;
    for (let r = 0; r < hr && !span; r++) for (const c of rows[r] || []) if (!span) span = dates(c);

    // ช่อง Sale / Waste ที่พิมพ์ไว้ข้างตาราง (มีเฉพาะไฟล์ที่ดาวน์โหลดจาก Google Sheet)
    const edge = Math.max(...Object.values(map)), side = {};
    rows.slice(0, hr + 12).forEach(row => (row || []).forEach((c, i) => {
      const k = i > edge && norm(c);
      if ((k === 'sale' || k === 'sales' || k === 'waste') && isNum(row[i + 1])) side[k === 'waste' ? 'waste' : 'sale'] ??= num(row[i + 1]);
    }));

    const centers = [];
    let cur = null, group = '';
    const open = c => { cur = { center: c, items: [] }; centers.push(cur); group = ''; };
    for (let r = hr + 1; r < rows.length; r++) {
      const row = rows[r] || [], g = text(row[map.group]), it = cleanName(row[map.item]);
      if (/^note\s*:/i.test(g)) break;                       // บรรทัดปิดท้ายรายงาน
      if (!g && !it) continue;
      if (norm(g) === 'itemgroupname') continue;             // หัวตารางซ้ำเมื่อขึ้นหน้าใหม่
      const hasNum = FIELDS.slice(3).some(f => map[f] != null && isNum(row[map[f]]));
      if (g && !it) {
        if (/^(grand\s*)?(sub\s*)?total|^รวม/i.test(g)) continue;
        if (!hasNum) open(g);                                // บรรทัดชื่อสาขา
        continue;
      }
      if (/^(grand\s*)?(sub\s*)?total\b/i.test(it) || !hasNum) continue;
      if (!cur) open('');
      if (g) group = g;
      const o = { group: group || 'ไม่ระบุกลุ่ม', item: it, unit: text(row[map.unit]) };
      for (const f of FIELDS.slice(3)) o[f] = map[f] == null ? 0 : num(row[map[f]]);
      if (map.vari == null) o.vari = o.actual - o.theo;
      cur.items.push(o);
    }
    const found = centers.filter(c => c.items.length);
    if (!found.length) return { error: 'empty' };
    return {
      records: found.map(c => ({
        id: hash(c.center) + '_' + (span ? span.join('_') : 'x' + hash(name)),
        center: c.center, start: span?.[0] ?? null, end: span?.[1] ?? null, source: name, items: c.items,
        // Sale/Waste ข้างตารางเป็นของสาขาเดียว จึงใช้เฉพาะเมื่อชีตมีสาขาเดียว
        sale: found.length === 1 ? side.sale ?? null : null,
        waste: found.length === 1 ? side.waste ?? null : null,
      })),
    };
  }

  // sheets: [{name, rows}] → {records, errors}
  function parseBook(sheets, file) {
    const byId = new Map(), errors = [];
    for (const s of sheets) {
      const p = parseSheet(s.rows, sheets.length > 1 ? `${file} › ${s.name.trim()}` : file);
      if (p.error) errors.push({ sheet: s.name, ...p });
      else p.records.forEach(r => byId.set(r.id, r));
    }
    return { records: [...byId.values()], errors };
  }

  // กลุ่มที่ไม่เคยเจอ: นับเป็นวัตถุดิบและนับใน Variance ไว้ก่อน แล้วแจ้งให้ผู้ใช้ตรวจ
  // cfg.items[ชื่อ Item] = {bucket: 'food' | 'paper' | 'none', inVar} ตั้งราย Item ได้ และชนะค่าของกลุ่ม
  const itemKey = s => text(s).toLowerCase();
  function rule(group, cfg, item) {
    const k = text(group).toLowerCase(), own = cfg?.groups?.[k], mine = item == null ? null : cfg?.items?.[itemKey(item)];
    const base = /packag|paper|บรรจุ/.test(k) ? { bucket: 'paper', inVar: true }
      : /clean|supplies used|ทำความสะอาด/.test(k) ? { bucket: 'food', inVar: false }
      : { bucket: 'food', inVar: true };
    return { ...base, ...own, ...mine, isNew: !KNOWN.includes(k) && !own, set: !!mine };
  }

  const sum = (a, f) => a.reduce((t, x) => t + f(x), 0);

  /* ใช้เฉลี่ยต่อวัน: รวมรายงานนี้กับรายงานเก่าของสาขาเดียวกัน ย้อนไปทีละไฟล์จนได้อย่างน้อย ENOUGH วัน
     วันที่ซ้อนกันนับครั้งเดียว: ไฟล์เก่าที่ครอบช่วงที่นับแล้วหักยอดนั้นออก ไฟล์ที่เหลื่อมกันคิดเฉพาะวันที่ยังไม่นับ
     ไฟล์ล่าสุดที่ใช้เป็นศูนย์ = ยังไม่ได้นับของ (ของใช้นับสิ้นเดือน) ข้ามไปใช้ไฟล์ก่อนหน้า */
  const ENOUGH = 28, REACH = 60;
  function pace(rec, olds = []) {
    if (!rec.start || !rec.end) return null;
    const no = d => Math.round(Date.parse(d) / 864e5), last = no(rec.end);
    const list = [rec, ...olds.filter(o => o.id !== rec.id && o.center === rec.center && o.start && o.end && o.end <= rec.end && last - no(o.end) <= REACH)
      .sort((x, y) => y.end.localeCompare(x.end) || x.start.localeCompare(y.start))].map(r => ({ r, a: no(r.start), b: no(r.end) }));
    const find = (f, i) => { // กลุ่มเปลี่ยนได้แต่ชื่อกับหน่วยต้องตรง
      if (!f.key) { f.key = new Map(); f.name = new Map(); for (const x of f.r.items) { f.key.set(x.group + '|' + x.item, x); f.name.set(x.item, x); } }
      const x = f.key.get(i.group + '|' + i.item) || f.name.get(i.item); return x && x.unit === i.unit ? x : null;
    };
    const walk = use => {
      const got = []; let n = 0;
      for (const f of list) {
        if (n >= ENOUGH) break;
        const u = use(f); if (u == null || !got.length && !u && last - f.a + 1 < ENOUGH) continue;
        const free = []; for (let d = f.a; d <= f.b; d++) if (!got.some(p => p.days.includes(d))) free.push(d);
        if (!free.length) continue;
        const inside = got.filter(p => p.days[0] >= f.a && p.days[p.days.length - 1] <= f.b);
        const rest = f.b - f.a + 1 - sum(inside, p => p.days.length);
        got.push({ days: free, use: (u - sum(inside, p => p.use)) * free.length / rest }); n += free.length;
      }
      return { use: sum(got, p => p.use), days: n, files: got.length, from: Math.min(...got.map(p => p.days[0])) };
    };
    const all = walk(() => 1);
    return { days: all.days, files: all.files, start: addDays(rec.end, all.from - last),
      of: i => { const w = walk(f => f.r === rec ? i.actual : find(f, i)?.actual); return w.days ? w : { use: i.actual, days: last - no(rec.start) + 1, files: 1 }; } };
  }

  // others = รอบก่อนหน้า ใช้ดูว่า Item ไหนใหม่, olds = ไฟล์เก่าที่เอามาเฉลี่ยใช้/วันด้วย
  function analyze(rec, cfg = {}, others = [], olds = []) {
    const targets = { ...TARGETS, ...cfg.targets };
    const seen = new Set(others.flatMap(o => o.items.map(i => i.item)));
    // จำนวนวันในรายงาน นับทั้งวันแรกและวันสุดท้าย
    const d = rec.start && rec.end ? Math.round((Date.parse(rec.end) - Date.parse(rec.start)) / 864e5) + 1 : 0, days = d > 0 ? d : null;
    const P = days ? pace(rec, olds) : null;
    const items = rec.items.map(i => {
      const ru = rule(i.group, cfg, i.item), varB = i.price * i.vari, theoB = i.theo * i.price, w = P?.of(i), day = w ? w.use / w.days : null;
      return { ...i, ...ru, varB, theoB, useB: varB + theoB, wasteB: i.usage * i.price, day, avg: w,
        // ของคงเหลือพอใช้อีกกี่วัน: คิดได้เฉพาะ Item ที่มีการใช้
        left: day > 0 ? Math.max(0, i.close) / day : null,
        noRecipe: i.theo === 0 && i.actual !== 0, fresh: seen.size > 0 && !seen.has(i.item) };
    });
    const inVar = items.filter(i => i.inVar);
    const useOf = b => sum(items.filter(i => i.bucket === b), i => i.useB), food = useOf('food'), paper = useOf('paper');
    const wasteAuto = sum(items, i => i.wasteB);
    const baht = { food, paper, total: food + paper, waste: rec.waste ?? wasteAuto, variance: sum(inVar, i => i.varB) };
    const sale = rec.sale > 0 ? rec.sale : null;
    const lines = Object.keys(TARGETS).map(k => {
      const pct = sale ? baht[k] / sale * 100 : null, target = targets[k];
      // Variance ติดลบมากก็ผิดปกติเหมือนกัน จึงเทียบเป้าด้วยค่าสัมบูรณ์
      const size = k === 'variance' ? Math.abs(pct) : pct;
      return { key: k, baht: baht[k], pct, target, ratio: pct == null || !target ? null : size / target,
        over: pct == null ? null : Math.round(size * 100) / 100 > target,
        gapBaht: pct == null ? null : (size - target) / 100 * sale };
    });

    const gm = new Map();
    for (const i of items) {
      if (!gm.has(i.group)) { const { bucket, inVar, isNew } = rule(i.group, cfg); gm.set(i.group, { group: i.group, bucket, inVar, isNew, n: 0, own: 0, useB: 0, theoB: 0, varB: 0, varIn: 0 }); }
      // Item ที่ตั้งแยกไว้ไม่นับใน COG จะไม่อยู่ในยอดใช้จริงของกลุ่ม ยอดของทุกกลุ่มจึงรวมได้เท่ากับ COG
      const g = gm.get(i.group); g.n++; if (i.set) g.own++; if (i.bucket !== 'none') g.useB += i.useB; g.theoB += i.theoB; g.varB += i.varB; if (i.inVar) { g.varIn += i.varB; g.counted = true; }
    }
    for (const g of gm.values()) if (g.counted) g.varB = g.varIn;
    const groups = [...gm.values()].sort((a, b) => b.useB - a.useB);
    const noRecipe = inVar.filter(i => i.noRecipe);
    const count = new Map(); items.forEach(i => count.set(i.group + '|' + i.item, (count.get(i.group + '|' + i.item) || 0) + 1));
    const off = (a, b) => Math.abs(a - b) > 0.02 + Math.abs(a) * 1e-6;

    return {
      items, days, pace: P && { days: P.days, files: P.files, start: P.start }, groups, lines, line: Object.fromEntries(lines.map(l => [l.key, l])), sale, targets, wasteAuto,
      noRecipeB: sum(noRecipe, i => i.varB), recipeVarB: baht.variance - sum(noRecipe, i => i.varB),
      checks: {
        noRecipe: noRecipe.sort((a, b) => Math.abs(b.varB) - Math.abs(a.varB)),
        negative: items.filter(i => i.actual < 0).sort((a, b) => a.useB - b.useB),
        noUse: items.filter(i => i.theo > 0 && i.actual === 0),
        noPrice: items.filter(i => i.price === 0 && (i.actual || i.theo)),
        balance: items.filter(i => off(i.open + i.recv + i.trans + i.prod - i.actual, i.close)),
        varBad: items.filter(i => off(i.actual - i.theo, i.vari)),
        dup: items.filter(i => count.get(i.group + '|' + i.item) > 1),
        newGroup: groups.filter(g => g.isNew),
        fresh: items.filter(i => i.fresh),
      },
    };
  }

  /* ---------- COG ล่วงหน้า ---------- */
  // ไฟล์นับสต็อก InventoryDetails: Item หนึ่งตัวมีได้หลายบรรทัด (นับเป็นลัง + นับเป็นชิ้น) ช่อง Count ของบรรทัดสุดท้ายคือยอดรวม
  function parseCount(rows) {
    let r = -1, m = null;
    for (let i = 0; i < Math.min(rows.length, 40) && !m; i++) {
      const at = n => (rows[i] || []).findIndex(c => norm(c) === n);
      const x = { no: at('itemno'), item: at('item'), unit: at('unit'), qty: at('countqty'), count: at('count'), value: at('countvalue') };
      if (x.item >= 0 && x.unit >= 0 && x.count >= 0) { r = i; m = x; }
    }
    if (!m) return null;
    const out = new Map(), side = m.no >= 0 ? Math.min(m.no, m.item) : m.item;
    let group = '', it = null, line = null;
    const close = () => { // จบหนึ่ง Item ในหนึ่งจุดเก็บ: บวกเข้ากับจุดเก็บอื่นของ Item เดียวกัน
      if (it && line) { it.unit = line.unit || it.unit; if (line.count != null) { it.count = (it.count ?? 0) + line.count; it.value += line.value; } }
      it = line = null;
    };
    for (const row of rows.slice(r + 1)) {
      const name = cleanName(row?.[m.item]), unit = text(row?.[m.unit]);
      if (!name && !unit) { const g = (row || []).slice(0, side).map(text).filter(Boolean).pop(); if (g) { close(); group = g; } continue; }
      if (name) {
        close();
        it = out.get(name) || { group, item: name, unit, count: null, value: 0 }; out.set(name, it);
        line = { unit, count: null, value: 0 };
      }
      if (!line) continue;
      if (isNum(row[m.count])) line = { unit, count: num(row[m.count]), value: m.value >= 0 ? num(row[m.value]) : 0 };
    }
    close();
    return out.size ? [...out.values()] : null;
  }

  const DAY = 864e5, addDays = (d, n) => new Date(Date.parse(d) + n * DAY).toISOString().slice(0, 10);
  // จับคู่ Item ในรายงานกับไฟล์ Closing: กลุ่มกับชื่อตรงกันก่อน ไม่เจอจึงใช้ชื่ออย่างเดียว
  function matcher(count) {
    const key = (g, n) => g.toLowerCase() + '|' + n, byKey = new Map(), byName = new Map();
    for (const c of count) { byKey.set(key(c.group, c.item), c); byName.set(c.item, c); }
    return i => { const c = byKey.get(key(i.group, i.item)) || byName.get(i.item); return c && c.count != null ? c : null; };
  }
  const have = i => i.open + i.recv + i.trans + i.prod;
  // รายงานที่ใส่ยอดนับของสิ้นวันแล้ว: ใช้ = ยกมา + Receive + โอน − ที่นับได้ ตัวที่ไม่ได้นับใช้ Actual ของรายงาน
  function counted(rec, count) {
    const of = matcher(count);
    return { ...rec, items: rec.items.map(i => { const c = of(i), actual = c ? have(i) - c.count : i.actual; return c ? { ...i, actual, close: c.count, vari: actual - i.theo } : i; }) };
  }
  /* COG จาก 2 ไฟล์ ไม่ใช้ Theoretical และ Variance
     rec = All Items ตั้งแต่วันแรกถึงวันนี้ (มี Receive ทุกวันแล้ว), count = ไฟล์ Closing ที่นับสิ้นวันนี้
     1–วันนี้ = ยกมา + Receive + โอน − ที่นับได้
     วันนี้วันเดียว = 1–วันนี้ − Actual ในรายงาน เพราะ Actual ยังเป็นยอดถึงเมื่อวานจนกว่าระบบจะลงยอดนับของวันนี้
     ถ้าลงไปแล้ว Actual จะรวมวันนี้ด้วย ต้องหักด้วย Actual ก่อนลงที่จำไว้ (sys) หรือรายงานวันก่อน (prev) แทน
     money = {day: {sale, waste}, total: {sale, waste}} */
  function today(rec, count, { prev = null, sys = null, money = {} } = {}, cfg = {}) {
    const of = matcher(count), T = counted(rec, count), days = Math.round((Date.parse(rec.end) - Date.parse(rec.start)) / DAY) + 1, eps = 1e-6;
    const names = new Set(rec.items.map(i => i.item)), extra = count.filter(c => c.count > 0 && !names.has(c.item));
    // ดูจากตัวที่ใช้เงินมากสุด 20 ตัว: เท่ากับที่นับเกินครึ่ง = รายงานลงยอดนับของวันนี้แล้ว
    const big = rec.items.filter(i => of(i) && have(i) - of(i).count > eps).sort((a, b) => (have(b) - of(b).count) * b.price - (have(a) - of(a).count) * a.price).slice(0, 20);
    const posted = big.length > 0 && big.filter(i => Math.abs(i.close - of(i).count) < 1e-3).length > big.length * .6;
    let from = rec.end, was = null; // was = ใช้ไปเท่าไรก่อนวันนี้
    const old = prev && new Map(prev.items.map(i => [i.item, i.actual])), late = old && big.filter(i => (old.get(i.item) ?? 0) > i.actual + 1e-3).length > big.length * .6; // ระบบยังไม่ลงแม้แต่ยอดของรอบก่อน
    if (days === 1) was = () => 0;
    else if (!posted && !late) was = i => i.actual;
    else if (posted && sys) was = i => sys[i.item] ?? 0;
    else if (old) { from = addDays(prev.end, 1); was = i => old.get(i.item) ?? 0; }
    const span = Math.round((Date.parse(rec.end) - Date.parse(from)) / DAY) + 1, rest = days - span;
    const rows = T.items.map((i, n) => {
      const ok = !!of(i), use = i.actual, day = was ? use - was(rec.items[n]) : null;
      const avg = Math.max(0, was && rest > 0 ? (use - day) / rest : use / days), d = day == null ? null : day / span, off = d == null ? 0 : (d - avg) * i.price;
      return { group: i.group, item: i.item, unit: i.unit, price: i.price, open: i.open, recv: i.recv, close: i.close, counted: ok, use, day, before: day == null ? null : i.close + day, avg,
        flag: use < -eps ? 'neg' : !ok && avg > 0 ? 'miss' : '',
        dayFlag: day == null ? '' : !ok ? (avg > 0 ? 'miss' : '') : day * i.price <= -100 ? 'neg' : rest > 0 && d > avg * 3 && off >= 500 ? 'high' : rest > 0 && d < avg * .3 && off <= -700 ? 'low' : '' };
    });
    const make = (f, start, m = {}) => {
      const a = analyze({ center: rec.center, start, end: rec.end, sale: m.sale ?? null, waste: m.waste ?? 0,
        items: rows.map(r => ({ group: r.group, item: r.item, unit: r.unit, price: r.price, open: r.open, recv: r.recv, trans: 0, prod: 0, actual: f(r), theo: 0, usage: 0, close: r.close, vari: f(r) })) }, cfg);
      a.lines = a.lines.filter(l => l.key !== 'variance'); delete a.line.variance;
      if (m.waste == null) Object.assign(a.line.waste, { baht: null, pct: null, over: null, gapBaht: null, ratio: null }); // ยังไม่รู้ Waste ไม่แสดงเป็นศูนย์
      return a;
    };
    const total = make(r => r.use, rec.start, money.total), day = was ? make(r => r.day, from, money.day) : null;
    rows.forEach((r, n) => { r.bucket = total.items[n].bucket; r.useB = total.items[n].useB; r.dayB = day ? day.items[n].useB : null; });
    return { rows, total, day, from, span, days, posted, extra, matched: rows.filter(r => r.counted).length,
      sys: !posted && !late && days > 1 ? Object.fromEntries(rec.items.filter(i => i.actual).map(i => [i.item, i.actual])) : null };
  }

  /* ---------- Top by Flavour / Top by Protein จากรายงานขาย ---------- */
  // หาทุกค่าจากชื่อหัวตาราง (Name, Quantity Sold) และชื่อรายการ ไม่อ้างเลขแถวหรือคอลัมน์ ไฟล์ขยับตำแหน่งได้
  const PROTEINS = [['Boneless', /^boneless$/i], ['Classics', /^classics?$/i], ['Tenders', /^tenders?$/i]];
  // ของที่ต้องเตรียมรายวัน [ชื่อที่แสดง, ชื่อในรายงาน, แสดงเฉพาะเมื่อมีในไฟล์] ชื่อไม่บอกขนาดนับเป็นไซซ์ปกติ
  const REG = '(?:\\s*\\(?(?:r|reg|regular)\\)?\\.?)?$', LG = '\\s*\\(?(?:l|lg|lrg|large)\\)?\\.?$', CHEESE = '^(?:nacho\\s+)?(?:chz|cheese)(?:\\s+(?:sauce|dip))?';
  const SIDES = [['Ranch R', '^ranch' + REG], ['Ranch L', '^ranch' + LG], ['Coleslaw', '^cole\\s*slaw' + REG], ['Coleslaw L', '^cole\\s*slaw' + LG, true], ['Cheese', CHEESE + REG], ['Cheese L', CHEESE + LG, true]].map(([n, re, rare]) => [n, new RegExp(re, 'i'), rare]);
  const FLAVOUR = /^\d+\s+(.+?)\s+(?:boneless|tenders?|wings?|classics?)$/i; // "3 Garlic Parmesan Boneless" → Garlic Parmesan
  function parseMix(rows, source = '') {
    const parts = []; let part = null, center = '', when = null;
    for (const row of rows) {
      const cells = row || [], c = cells.map(norm), n = c.findIndex(x => /^(menu)?(item)?name$/.test(x)), q = c.findIndex(x => /^(quantity|qty)sold$/.test(x));
      if (n >= 0) {
        if (part && part.n === n && part.q === q) continue; // หัวตารางซ้ำเมื่อขึ้นหน้าใหม่ ยังเป็นตารางเดิม
        part = q >= 0 ? { n, q, lines: [] } : null; if (part) parts.push(part); continue;
      }
      const after = i => cells.slice(i + 1).map(text).find(Boolean) || '';
      const d = c.indexOf('businessdates'), l = c.findIndex(x => /^locations?$/.test(x));
      if (d >= 0) when ??= dates(after(d)) || dates(cells[d]);
      if (l >= 0) center ||= after(l);
      if (part && text(cells[part.n]) && isNum(cells[part.q])) part.lines.push({ name: text(cells[part.n]), qty: num(cells[part.q]) });
    }
    if (!when) for (const row of rows.slice(0, 40)) for (const x of row || []) when ??= dates(x);
    // กลุ่มใหญ่กับกลุ่มย่อยใช้ชื่อเดียวกันได้ (เช่น Modifiers) ใช้แถวล่างซึ่งเป็นกลุ่มย่อย
    const last = re => { const a = parts.map(p => p.lines.findLast(x => re.test(x.name))?.qty).filter(v => v != null); return a.length ? sum(a, v => v) : null; };
    const fl = new Map();
    for (const x of parts.flatMap(p => p.lines)) { const m = FLAVOUR.exec(x.name); if (!m) continue; const k = m[1].toLowerCase(), o = fl.get(k) || { name: m[1], qty: 0 }; o.qty += x.qty; fl.set(k, o); }
    const flavours = [...fl.values()], proteins = PROTEINS.map(([name, re]) => ({ name, qty: last(re) })), found = proteins.filter(p => p.qty != null);
    if (!flavours.length && !found.length) return null;
    const inFlav = sum(flavours, f => f.qty);
    return { id: 'mix_' + hash(center) + '_' + (when ? when.join('_') : 'x' + hash(source)), center, start: when?.[0] ?? null, end: when?.[1] ?? null, source,
      flavours, proteins: proteins.map(p => ({ ...p, qty: p.qty ?? 0 })), missing: proteins.filter(p => p.qty == null).map(p => p.name),
      sides: SIDES.map(([name, re, rare]) => ({ name, qty: last(re), rare })).filter(s => s.qty != null || !s.rare).map(({ name, qty }) => ({ name, qty })),
      flavourTotal: Math.max(last(/^modifiers?$/i) ?? 0, inFlav), proteinTotal: sum(found, p => p.qty) };
  }

  /* แบ่งยอดทั้งช่วงเป็นเฉลี่ยต่อวันของ จ.–พฤ. กับ ศ.–อา.
     รายงานขายรวมทุกวันเป็นยอดเดียว จึงแบ่งตามยอดขายรายวัน (days = [[วันที่, ยอดขาย]]) วันไหนไม่มียอดขาย ใช้ค่าเฉลี่ยของช่วงเดียวกันแทน
     คืน { n: จำนวนวัน, per: ตัวคูณยอดทั้งช่วงให้เป็นต่อวัน, real: ทั้งไฟล์อยู่ในช่วงเดียว ไม่ต้องประเมิน } หรือ null ถ้าข้อมูลไม่พอ */
  function weekSplit(start, end, days) {
    if (!start || !end || end < start) return null;
    const part = d => { const w = new Date(d + 'T00:00:00Z').getUTCDay(); return w >= 1 && w <= 4 ? 0 : 1; }, n = [0, 0], got = [[], []];
    for (let d = start; d <= end; d = addDays(d, 1)) n[part(d)]++;
    if (!n[0] || !n[1]) return { n, per: n.map(x => x ? 1 / x : null), real: true };
    for (const [d, v] of days || []) if (d >= start && d <= end && v > 0) got[part(d)].push(v);
    if (got.some((a, k) => a.length * 2 < n[k])) return null; // มียอดขายไม่ถึงครึ่งของช่วงนั้น ไม่เดา
    const avg = got.map(a => sum(a, v => v) / a.length), all = avg[0] * n[0] + avg[1] * n[1];
    return { n, per: avg.map(v => v / all), real: false };
  }

  // ค่าแรง (COL) ของเดือนใช้รอบพนักงาน: วันที่ 21 เดือนก่อน ถึง 20 เดือนนี้
  const PAY = { full: 16000, part: 10400, hour: 50, meal: 50 };
  function payRound(end) {
    const [y, m] = end.split('-').map(Number), two = n => String(n).padStart(2, '0');
    return { start: `${m === 1 ? y - 1 : y}-${two(m === 1 ? 12 : m - 1)}-21`, end: `${y}-${two(m)}-20` };
  }
  /* pay = ค่าแรงต่อคน และต่อชั่วโมง/ค่าข้าวต่อวันของ Part-time  s = {full, part: จำนวนคน, fullB, partB: ยอดเงินที่พิมพ์แทน, all: ยอดรวมที่พิมพ์แทน} ไม่มีอะไรเลย = null
     R = {full: จำนวนคน, hours, meals: วันที่ทำครบ 8 ชม.} จากตารางกะ ถ้ามี Part-time คิดตามชั่วโมงแทนจำนวนคน */
  function labor(s = {}, pay = PAY, R = null) {
    const round = v => Math.round(v * 100) / 100, n = s.full ?? R?.full;
    const full = s.fullB ?? (n == null ? null : round(n * pay.full)), part = s.partB ?? (R ? round(R.hours * pay.hour + R.meals * pay.meal) : s.part == null ? null : round(s.part * pay.part));
    const sum = full == null && part == null ? null : round((full || 0) + (part || 0));
    return { full, part, sum, total: s.all ?? sum, typed: s.all != null ? 'all' : s.fullB != null || s.partB != null ? 'row' : R && s.full != null ? 'count' : '' };
  }

  const pack = r => ({ ...r, items: r.items.map(i => FIELDS.map(f => i[f])) });
  const unpack = r => ({ ...r, items: (r.items || []).map(a => Object.fromEntries(FIELDS.map((f, k) => [f, a[k]]))) });

  return { FIELDS, LABEL, TARGETS, num, dates, parseSheet, parseBook, parseCount, parseMix, weekSplit, counted, today, addDays, pace, analyze, rule, itemKey, PAY, payRound, labor, pack, unpack };
})();
if (typeof module !== 'undefined') module.exports = COGS;
