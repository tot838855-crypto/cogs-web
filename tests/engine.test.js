// ข้อมูลทั้งหมดในไฟล์นี้เป็นตัวเลขสมมติ
const test = require('node:test'), assert = require('node:assert/strict');
const COGS = require('../engine.js');

const HEAD = COGS.FIELDS.map(f => COGS.LABEL[f]);
const row = (group, item, price, actual, theo) => [group, item, 'EA', price, 0, actual, 0, 0, actual, theo, 0, 0, actual - theo];
const base = () => [
  [], ['myInventory Status All Items by Cost Center'], ['Business Dates', '1/1/2026 - 1/7/2026'], HEAD, ['สาขาทดสอบ'],
  row('Cleaning Supplies', 'น้ำยา', 10, 5, 0), row('Drinks', 'น้ำ', 5, 20, 18),
  row('Packaging material', 'กล่อง', 2, 100, 90), row('Packaging supplies', 'สติกเกอร์', 1, 50, 0),
  row('Protein', 'ไก่', 100, 12, 10), row('Supplies Used', 'กระดาษ', 3, 10, 0),
  ['Note: There may have been Item Groups optionally excluded from this report.'],
];
const run = (rows, cfg) => { const p = COGS.parseBook([{ name: 's', rows }], 'f'); return COGS.analyze({ ...p.records[0], sale: 10000 }, cfg); };
const baht = a => Object.fromEntries(a.lines.map(l => [l.key, l.baht]));
const near = (a, b, d = 0.005) => assert.ok(Math.abs(a - b) <= d, `${a} ≠ ${b}`);
const before = (rows, group, r) => { rows.splice(rows.findIndex(x => x[0] === group), 0, r); return rows; };

test('แยก Food, Paper, Variance ถูกกลุ่ม', () => {
  assert.deepEqual(baht(run(base())), { food: 1380, paper: 250, total: 1630, waste: 0, variance: 280 });
});

test('เพิ่ม Item แล้วยอดเข้าถูกช่อง', () => {
  const r = before(before(base(), 'Protein', row('Protein', 'ไก่ใหม่', 10, 3, 1)), 'Packaging material', row('Packaging material', 'ถุงใหม่', 1, 40, 30));
  assert.deepEqual(baht(run(r)), { food: 1410, paper: 290, total: 1700, waste: 0, variance: 310 });
});

test('ลบ Item แล้วกลุ่มอื่นไม่เลื่อน', () => {
  assert.equal(baht(run(base().filter(r => r[1] !== 'น้ำยา'))).paper, 250);
});

test('เพิ่ม 1,000 Item และสลับแถว', () => {
  const r = base(), add = Array.from({ length: 1000 }, (_, i) => row('Sauce', 'ซอส ' + i, 1, 2, 1));
  r.splice(5, r.length - 6, ...[...r.slice(5, -1), ...add].reverse());
  assert.deepEqual(baht(run(r)), { food: 3380, paper: 250, total: 3630, waste: 0, variance: 1280 });
});

test('กลุ่มใหม่ถูกนับ แจ้งเตือน และเปลี่ยนประเภทได้', () => {
  const r = before(base(), 'Protein', row('Bakery', 'ขนมปัง', 10, 3, 2)), a = run(r);
  assert.equal(baht(a).food, 1410); assert.equal(a.checks.newGroup.length, 1);
  assert.equal(baht(run(r, { groups: { bakery: { bucket: 'paper', inVar: false } } })).paper, 280);
});

test('หลายสาขาในไฟล์เดียวแยกกัน', () => {
  const r = base(); r.splice(-1, 0, ['สาขาสอง'], row('Sauce', 'ซอส', 10, 2, 1));
  assert.deepEqual(COGS.parseBook([{ name: 's', rows: r }], 'f').records.map(x => [x.center, x.items.length]), [['สาขาทดสอบ', 6], ['สาขาสอง', 1]]);
});

test('เฉลี่ยใช้ต่อวัน = Actual ÷ จำนวนวันในรายงาน', () => {
  const a = run(base()), i = a.items.find(x => x.item === 'ไก่');
  assert.equal(a.days, 7); assert.equal(i.day, 12 / 7);
});

test('พอใช้อีก = Closing ÷ เฉลี่ยใช้/วัน', () => {
  const left = (actual, close) => COGS.analyze({ start: '2026-01-01', end: '2026-01-10', items: [{ group: 'Protein', item: 'x', price: 1, open: 0, recv: 0, trans: 0, prod: 0, actual, theo: 0, usage: 0, close, vari: actual }] }).items[0].left;
  assert.equal(left(20, 9), 4.5); assert.equal(left(20, -3), 0); assert.equal(left(0, 9), null);
});

/* ---------- COG ล่วงหน้า ---------- */
const CH = ['', '', '', 'Item No.', 'Item', 'Unit', 'Count Qty', 'Count', 'Count Value', 'Already Counted'];
const cRow = (item, unit, qty, count, value) => ['', '', '', item ? '1001' : '', item, unit, qty, count, value, ''];
const cGroup = g => ['', '', g, '', '', '', '', '', '', ''];
const COUNT = () => [CH, ['', 'Unassigned', '', '', '', '', '', '', '', ''],
  cGroup('Protein'), cRow('ไก่', 'BAG(5 kg)', 2, '', ''), cRow('', 'KG', 2, 12, 1200),
  cGroup('Packaging material'), cRow('กล่อง', 'EA', 250, 250, 500),
  cGroup('Produce'), cRow('ผัก', 'KG', 10, 10, 100)];
const it = (group, item, price, actual, theo, close) => ({ group, item, unit: 'KG', price, open: 0, recv: actual + close, trans: 0, prod: 0, actual, theo, usage: 0, close, vari: actual - theo });
const BASE = () => ({ center: 'สาขาทดสอบ', start: '2026-01-01', end: '2026-01-07', sale: 70000, waste: 700,
  items: [it('Protein', 'ไก่', 100, 70, 63, 20), it('Packaging material', 'กล่อง', 2, 700, 0, 300), it('Produce', 'ผัก', 10, 140, 140, 5), it('Supplies Used', 'กระดาษ', 3, 0, 0, 9)] });
test('ไฟล์นับ: Item ที่นับหลายหน่วยใช้ยอดรวมบรรทัดสุดท้าย', () => {
  const c = COGS.parseCount(COUNT());
  assert.deepEqual(c.map(x => [x.group, x.item, x.unit, x.count, x.value]), [['Protein', 'ไก่', 'KG', 12, 1200], ['Packaging material', 'กล่อง', 'EA', 250, 500], ['Produce', 'ผัก', 'KG', 10, 100]]);
  const twice = [...COUNT(), ['', 'ห้องเย็น', '', '', '', '', '', '', '', ''], cGroup('Protein'), cRow('ไก่', 'KG', 3, 3, 300)];
  assert.equal(COGS.parseCount(twice).find(x => x.item === 'ไก่').count, 15);
});

// รายงาน 1–8 ที่ยังไม่ลงยอดนับของวันที่ 8: ผักเข้าเพิ่ม 25 ในวันที่ 8
const NOW = () => { const b = BASE(); b.end = '2026-01-08'; const v = b.items[2]; v.recv += 25; v.close += 25; return b; };
const cnt = () => COGS.parseCount(COUNT()), R = (f, n) => f.rows.find(r => r.item === n);
const checkDay = f => { assert.equal(R(f, 'ไก่').day, 8); assert.equal(R(f, 'กล่อง').day, 50); assert.equal(R(f, 'ผัก').day, 20); near(f.day.line.food.baht, 1000); near(f.day.line.paper.baht, 100); };

test('COG ล่วงหน้า: วันนี้วันเดียวกับ 1–วันนี้ จากสองไฟล์', () => {
  const f = COGS.today(NOW(), cnt(), { money: { day: { sale: 10000, waste: 100 }, total: { sale: 80000, waste: 800 } } });
  assert.equal(f.posted, false); assert.equal(f.from, '2026-01-08'); assert.equal(f.span, 1); checkDay(f);
  near(f.day.line.total.pct, 11); near(f.day.line.waste.pct, 1);
  assert.equal(R(f, 'ไก่').use, 78); near(f.total.line.total.baht, 10900); near(f.total.line.total.pct, 13.625); near(f.total.line.waste.pct, 1);
  assert.equal(f.total.line.variance, undefined); assert.ok(f.day.lines.every(l => l.key !== 'variance'));
});

test('COG ล่วงหน้า: Theoretical ไม่มีผลกับตัวเลข', () => {
  const r = NOW(); for (const i of r.items) i.theo = 0; const m = { money: { day: { sale: 10000 }, total: { sale: 80000 } } };
  assert.deepEqual(COGS.today(r, cnt(), m).total.lines, COGS.today(NOW(), cnt(), m).total.lines);
});

test('COG ล่วงหน้า: รายงานลงยอดนับของวันนี้แล้ว แยกวันเดียวด้วยยอดที่จำไว้หรือรายงานวันก่อน', () => {
  const a = COGS.today(NOW(), cnt()), done = COGS.counted(NOW(), cnt()), f = COGS.today(done, cnt());
  assert.equal(f.posted, true); assert.equal(f.day, null); near(f.total.line.total.baht, 10900);
  checkDay(COGS.today(done, cnt(), { sys: a.sys })); checkDay(COGS.today(done, cnt(), { prev: BASE() }));
  const gap = BASE(); gap.end = '2026-01-06'; const g = COGS.today(done, cnt(), { prev: gap }); assert.equal(g.span, 2); assert.equal(g.from, '2026-01-07');
});

test('COG ล่วงหน้า: วันที่ 1 วันเดียวกับสะสมคือยอดเดียวกัน', () => {
  const r = COGS.counted(NOW(), cnt()); r.start = r.end; const f = COGS.today(r, cnt());
  near(f.day.line.total.baht, f.total.line.total.baht);
});

test('COG ล่วงหน้า: ระบบยังไม่ลงแม้แต่ยอดนับของเมื่อวาน ใช้รายงานเมื่อวานที่นับแล้วหัก', () => {
  const yest = BASE(), r = NOW(); for (const i of r.items) { i.close += i.actual * .1; i.actual *= .9; i.vari = i.actual - i.theo; }
  checkDay(COGS.today(r, cnt(), { prev: yest }));
});

test('COG ล่วงหน้า: นับได้มากกว่าของที่มี และ Item ที่ไม่อยู่ในไฟล์นับ ต้องขึ้นให้ตรวจ', () => {
  const r = BASE(); r.end = '2026-01-08'; const c = cnt(); c.find(x => x.item === 'ผัก').count = 30;
  const f = COGS.today(r, c); assert.equal(R(f, 'ผัก').day, -25); assert.equal(R(f, 'ผัก').dayFlag, 'neg');
  const g = COGS.today(NOW(), cnt().filter(x => x.item !== 'กล่อง')); assert.equal(R(g, 'กล่อง').dayFlag, 'miss'); assert.equal(R(g, 'กล่อง').use, 700);
  assert.deepEqual(COGS.today(NOW(), [...cnt(), { group: 'x', item: 'ของร้านอื่น', unit: 'EA', count: 3, value: 3 }]).extra.map(x => x.item), ['ของร้านอื่น']);
});

test('COG ล่วงหน้า: ยังไม่รู้ Waste ไม่แสดงเป็นศูนย์', () => {
  const f = COGS.today(NOW(), cnt(), { money: { day: { sale: 10000 }, total: {} } });
  assert.equal(f.day.line.waste.baht, null); assert.equal(f.day.line.waste.pct, null); assert.equal(f.total.line.total.pct, null);
});

test('รายงานปกติไม่ถูกอ่านเป็นไฟล์นับ และไฟล์นับไม่ถูกอ่านเป็นรายงาน', () => {
  assert.equal(COGS.parseCount(base()), null);
  assert.equal(COGS.parseBook([{ name: 's', rows: COUNT() }], 'f').records.length, 0);
});

test('ปรับราย Item: ค่าราย Item ชนะค่าของกลุ่ม', () => {
  assert.deepEqual(baht(run(base(), { items: { ไก่: { bucket: 'none', inVar: false } } })), { food: 180, paper: 250, total: 430, waste: 0, variance: 80 });
  const a = run(base(), { items: { สติกเกอร์: { bucket: 'food' } } });
  assert.deepEqual(baht(a), { food: 1430, paper: 200, total: 1630, waste: 0, variance: 280 });
  assert.equal(a.items.filter(i => i.set).length, 1); assert.equal(a.groups.reduce((t, g) => t + g.useB, 0), 1630);
});

test('ปรับราย Item มีผลกับ COG ล่วงหน้า', () => {
  const cfg = { items: { [COGS.itemKey('ไก่')]: { bucket: 'none' } } }, A = COGS.today(NOW(), cnt()), B = COGS.today(NOW(), cnt(), {}, cfg);
  near(B.total.line.total.baht, A.total.line.total.baht - 7800); near(B.day.line.total.baht, A.day.line.total.baht - 800);
});

// ---------- กรอกยอดนับในเว็บ ----------
const PK = (item, code, qty, base, count) => [['', '', '', '1', item, code, qty, '', '', ''], ['', '', '', '', '', 'KG(kg/kg)', base, count, count * 10, '']];
test('ไฟล์นับ: จำลังและแพ็คที่นับแยกไว้', () => {
  const c = COGS.parseCount([CH, cGroup('Produce'), ...PK('มันฝรั่ง', 'CTN_15kg', 24, 105.93, 465.93), ...PK('ปีก', 'PAC_2kg/pack/18ea', 8, 17, 33), ...PK('แปลก', 'CTN_50kg', 9, 1, 20), cRow('ผัก', 'KG', 5, 5, 50)]);
  assert.deepEqual(c.map(x => [x.item, x.count, x.packs]), [['มันฝรั่ง', 465.93, [['CTN', 15, 24]]], ['ปีก', 33, [['PAC', 2, 8]]], ['แปลก', 20, undefined], ['ผัก', 5, undefined]]);
});

test('ใบนับ: รายการที่ต้องนับ หน่วยลัง และของที่ไม่ต้องนับ', () => {
  const r = { ...BASE(), items: [it('Produce', 'Farm Frites', 100, 50, 0, 30), it('Drinks', 'น้ำ(1x12)', 5, 24, 0, 12), it('Drinks', 'หมดแล้ว', 5, 0, 0, 0), it('Supplies Used', 'กระดาษ', 3, 0, 0, 9)] };
  r.items[1].unit = 'BT(bt/ea)'; const s = COGS.countSheet(r), of = n => s.find(x => x.item === n);
  assert.deepEqual([of('Farm Frites').packs, of('น้ำ(1x12)').packs, of('หมดแล้ว').packs], [[['CTN', 15]], [['PAC', 12]], []]);
  assert.deepEqual(s.filter(x => x.extra).map(x => x.item), ['กระดาษ']); assert.deepEqual(s.filter(x => x.none).map(x => x.item), ['หมดแล้ว']);
  // ลำดับและหน่วยตามที่นับครั้งก่อน
  const k = COGS.countSheet(r, [[{ item: 'หมดแล้ว', count: 0 }, { item: 'น้ำ(1x12)', count: 5, packs: [['PAC', 6, 1]] }]]);
  assert.deepEqual(k.filter(x => x.group === 'Drinks').map(x => x.item), ['หมดแล้ว', 'น้ำ(1x12)']); assert.deepEqual(k.find(x => x.item === 'น้ำ(1x12)').packs, [['PAC', 6]]);
  // วันแรกของเดือน ยังไม่มียอดใช้: ไม่ซ่อนรายการไหน
  assert.equal(COGS.countSheet({ ...r, items: r.items.map(i => ({ ...i, actual: 0, theo: 0 })) }).some(x => x.extra), false);
});

test('ใบนับ: กรอกแล้วได้ยอดเดียวกับไฟล์ Closing และเปิดกลับมาแก้ได้', () => {
  const rows = COGS.countSheet(NOW()), vals = { 'ไก่': [12], 'กล่อง': [250], 'ผัก': [10] }, list = COGS.countList(rows, vals);
  assert.deepEqual(list.map(c => [c.group, c.item, c.count, c.value]), cnt().map(c => [c.group, c.item, c.count, c.value]));
  checkDay(COGS.today(NOW(), list)); assert.deepEqual(COGS.countVals(rows, list), vals);
  const f = [{ group: 'Produce', item: 'Farm Frites', unit: 'KG', price: 95, packs: [['CTN', 15]], none: false, extra: false }], v = { 'Farm Frites': [105.93, 24] }, l = COGS.countList(f, v);
  assert.equal(l[0].count, 465.93); assert.deepEqual(COGS.countVals(f, l), v); assert.deepEqual(COGS.countVals(f, [{ item: 'Farm Frites', count: 40 }]), { 'Farm Frites': [40, null] });
});

test('ใบนับ: ไม่กรอกไม่ใช่ศูนย์ ยกเว้นของที่ไม่มีอยู่แล้ว', () => {
  const row = (item, none, extra) => ({ group: 'g', item, unit: 'EA', price: 1, packs: [], none, extra }), rows = [row('ก', false, false), row('ข', true, false), row('ค', true, true), row('ง', false, false)];
  assert.deepEqual(COGS.countList(rows, { 'ง': [0] }).map(c => [c.item, c.count]), [['ข', 0], ['ง', 0]]);
});
