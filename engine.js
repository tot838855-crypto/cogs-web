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
  function rule(group, cfg) {
    const k = text(group).toLowerCase(), own = cfg?.groups?.[k];
    const base = /packag|paper|บรรจุ/.test(k) ? { bucket: 'paper', inVar: true }
      : /clean|supplies used|ทำความสะอาด/.test(k) ? { bucket: 'food', inVar: false }
      : { bucket: 'food', inVar: true };
    return { ...base, ...own, isNew: !KNOWN.includes(k) && !own };
  }

  const sum = (a, f) => a.reduce((t, x) => t + f(x), 0);

  function analyze(rec, cfg = {}, others = []) {
    const targets = { ...TARGETS, ...cfg.targets };
    const seen = new Set(others.flatMap(o => o.items.map(i => i.item)));
    // จำนวนวันในรายงาน นับทั้งวันแรกและวันสุดท้าย
    const d = rec.start && rec.end ? Math.round((Date.parse(rec.end) - Date.parse(rec.start)) / 864e5) + 1 : 0, days = d > 0 ? d : null;
    const items = rec.items.map(i => {
      const ru = rule(i.group, cfg), varB = i.price * i.vari, theoB = i.theo * i.price;
      return { ...i, ...ru, varB, theoB, useB: varB + theoB, wasteB: i.usage * i.price, day: days ? i.actual / days : null,
        // ของคงเหลือพอใช้อีกกี่วัน: คิดได้เฉพาะ Item ที่มีการใช้
        left: days && i.actual > 0 ? Math.max(0, i.close) / (i.actual / days) : null,
        noRecipe: i.theo === 0 && i.actual !== 0, fresh: seen.size > 0 && !seen.has(i.item) };
    });
    const inVar = items.filter(i => i.inVar);
    const paper = sum(items.filter(i => i.bucket === 'paper'), i => i.useB);
    const total = sum(items, i => i.useB);
    const wasteAuto = sum(items, i => i.wasteB);
    const baht = { food: total - paper, paper, total, waste: rec.waste ?? wasteAuto, variance: sum(inVar, i => i.varB) };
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
      if (!gm.has(i.group)) gm.set(i.group, { group: i.group, bucket: i.bucket, inVar: i.inVar, isNew: i.isNew, n: 0, useB: 0, theoB: 0, varB: 0 });
      const g = gm.get(i.group); g.n++; g.useB += i.useB; g.theoB += i.theoB; g.varB += i.varB;
    }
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

  const pack = r => ({ ...r, items: r.items.map(i => FIELDS.map(f => i[f])) });
  const unpack = r => ({ ...r, items: (r.items || []).map(a => Object.fromEntries(FIELDS.map((f, k) => [f, a[k]]))) });

  return { FIELDS, LABEL, TARGETS, num, dates, parseSheet, parseBook, analyze, rule, pack, unpack };
})();
if (typeof module !== 'undefined') module.exports = COGS;
