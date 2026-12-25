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

  function analyze(rec, cfg = {}, others = []) {
    const targets = { ...TARGETS, ...cfg.targets };
    const seen = new Set(others.flatMap(o => o.items.map(i => i.item)));
    // จำนวนวันในรายงาน นับทั้งวันแรกและวันสุดท้าย
    const d = rec.start && rec.end ? Math.round((Date.parse(rec.end) - Date.parse(rec.start)) / 864e5) + 1 : 0, days = d > 0 ? d : null;
    const items = rec.items.map(i => {
      const ru = rule(i.group, cfg, i.item), varB = i.price * i.vari, theoB = i.theo * i.price;
      return { ...i, ...ru, varB, theoB, useB: varB + theoB, wasteB: i.usage * i.price, day: days ? i.actual / days : null,
        // ของคงเหลือพอใช้อีกกี่วัน: คิดได้เฉพาะ Item ที่มีการใช้
        left: days && i.actual > 0 ? Math.max(0, i.close) / (i.actual / days) : null,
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
      items, days, groups, lines, line: Object.fromEntries(lines.map(l => [l.key, l])), sale, targets, wasteAuto,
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
  /* base = รอบจากรายงาน, plan = {date, sale, waste, count:[...], recv:{ชื่อ Item: จำนวน}}
     ใช้จริง = ยอดยกมา + Receive − Closing ที่นับได้
     Theoretical ยังไม่ออก จึงประเมินจากสัดส่วนต่อยอดขายของรอบฐาน (ถ้าไม่มียอดขายใช้จำนวนวันแทน) */
  function forecast(base, plan, cfg = {}) {
    const baseDays = base.start && base.end ? Math.round((Date.parse(base.end) - Date.parse(base.start)) / DAY) + 1 : 0;
    const days = base.end && plan.date ? Math.round((Date.parse(plan.date) - Date.parse(base.end)) / DAY) : 0;
    if (!(days > 0)) return { error: 'date' };
    const s0 = base.sale > 0 ? base.sale : 0, s1 = plan.sale > 0 ? plan.sale : 0, bySale = s0 > 0 && s1 > 0;
    const k = bySale ? s1 / s0 : days / baseDays, recvOf = plan.recv || {};
    const key = (g, n) => g.toLowerCase() + '|' + n, byKey = new Map(), byName = new Map();
    for (const c of plan.count) { byKey.set(key(c.group, c.item), c); byName.set(c.item, c); }
    const used = new Set(), rows = [];
    const add = (i, c) => {
      const isNew = !i, typed = recvOf[(i || c).item], counted = c?.count != null;
      const open = i ? i.close : 0, price = c && c.count > 0 && c.value > 0 ? c.value / c.count : i ? i.price : 0;
      const theo = i ? i.theo * k : 0, avg = i ? Math.max(0, i.actual) * k : 0;
      // Item ที่ไม่มีในรายงาน: ถือว่าของที่นับได้คือของที่เพิ่งรับเข้า จนกว่าจะแก้
      const recv = typed ?? (isNew && counted ? c.count : 0);
      const actual = counted ? open + recv - c.count : avg, close = counted ? c.count : open + recv - actual;
      const flag = isNew ? 'new' : !counted ? (avg > 0 ? 'uncounted' : '')
        : actual < -1e-6 ? 'recv'
        : typed == null && avg >= 1 && avg * price >= 200 && actual < avg * .3 ? 'low'
        : actual > avg * 3 && (actual - avg) * price >= 500 ? 'high' : '';
      rows.push({ group: i ? i.group : c.group, item: (i || c).item, unit: i ? i.unit : c.unit, price, open, recv, close, actual, theo, avg, flag, typed: typed != null, counted,
        guess: flag === 'recv' || flag === 'low' ? Math.max(0, close - open + avg) : null, base: i });
    };
    for (const i of base.items) {
      const c = byKey.get(key(i.group, i.item)) || byName.get(i.item);
      if (c) used.add(c);
      add(i, c);
    }
    const matched = used.size;
    for (const c of plan.count) if (!used.has(c) && c.count != null) add(null, c);

    const start = addDays(base.end, 1), baseWaste = base.waste ?? sum(base.items, i => i.usage * i.price);
    const waste = plan.waste ?? baseWaste * k;
    const dayRec = { center: base.center, start, end: plan.date, sale: s1 || null, waste,
      items: rows.map(r => ({ group: r.group, item: r.item, unit: r.unit, price: r.price, open: r.open, recv: r.recv, trans: 0, prod: 0, actual: r.actual, theo: r.theo, usage: 0, close: r.close, vari: r.actual - r.theo })) };
    const sumRec = { center: base.center, start: base.start, end: plan.date, sale: bySale ? s0 + s1 : null, waste: baseWaste + waste,
      items: rows.map(r => { const b = r.base || { open: 0, recv: 0, trans: 0, prod: 0, actual: 0, theo: 0, usage: 0, vari: 0 };
        return { group: r.group, item: r.item, unit: r.unit, price: r.price, open: b.open, recv: b.recv + r.recv, trans: b.trans, prod: b.prod, actual: b.actual + r.actual, theo: b.theo + r.theo, usage: b.usage, close: r.close, vari: b.vari + r.actual - r.theo }; }) };
    const day = analyze(dayRec, cfg), total = analyze(sumRec, cfg);
    rows.forEach((r, n) => { r.bucket = day.items[n].bucket; r.useB = day.items[n].useB; r.varB = day.items[n].varB; r.noRecipe = r.base ? r.base.theo === 0 && r.base.actual !== 0 : true; });
    // ถ้ายังไม่ใส่ Receive ต้นทุนจะต่ำกว่าจริง: ส่วนที่ขาดประเมินจากอัตราการใช้ของรอบฐาน
    const missing = rows.filter(r => r.flag === 'recv');
    return { rows, day, total, now: analyze(base, cfg), start, days, bySale, matched, wasteGuess: plan.waste == null,
      missing, missingB: sum(missing.filter(r => r.bucket !== 'none'), r => (r.avg - r.actual) * r.price), dayRec, sumRec };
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

  const pack = r => ({ ...r, items: r.items.map(i => FIELDS.map(f => i[f])) });
  const unpack = r => ({ ...r, items: (r.items || []).map(a => Object.fromEntries(FIELDS.map((f, k) => [f, a[k]]))) });

  return { FIELDS, LABEL, TARGETS, num, dates, parseSheet, parseBook, parseCount, parseMix, weekSplit, forecast, addDays, analyze, rule, itemKey, pack, unpack };
})();
if (typeof module !== 'undefined') module.exports = COGS;
