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
const plan = (count, recv = {}, more = {}) => COGS.forecast(BASE(), { date: '2026-01-08', sale: 10000, waste: null, count: COGS.parseCount(count), recv, ...more });
const R = (f, n) => f.rows.find(r => r.item === n);

test('ไฟล์นับ: Item ที่นับหลายหน่วยใช้ยอดรวมบรรทัดสุดท้าย', () => {
  const c = COGS.parseCount(COUNT());
  assert.deepEqual(c.map(x => [x.group, x.item, x.unit, x.count, x.value]), [['Protein', 'ไก่', 'KG', 12, 1200], ['Packaging material', 'กล่อง', 'EA', 250, 500], ['Produce', 'ผัก', 'KG', 10, 100]]);
  const twice = [...COUNT(), ['', 'ห้องเย็น', '', '', '', '', '', '', '', ''], cGroup('Protein'), cRow('ไก่', 'KG', 3, 3, 300)];
  assert.equal(COGS.parseCount(twice).find(x => x.item === 'ไก่').count, 15);
});

test('COG ล่วงหน้า: นับได้มากกว่ายอดยกมาต้องเตือนให้ใส่ Receive', () => {
  const f = plan(COUNT());
  assert.deepEqual(f.missing.map(r => r.item), ['ผัก']);
  assert.equal(R(f, 'ผัก').actual, -5); assert.equal(R(f, 'ผัก').guess, 25); assert.equal(f.missingB, 250);
});

test('COG ล่วงหน้า: ใส่ Receive แล้วยอดวันใหม่และยอดสะสมถูก', () => {
  const f = plan(COUNT(), { ผัก: 25 });
  assert.equal(f.missing.length, 0);
  assert.equal(R(f, 'ไก่').actual, 8); assert.ok(Math.abs(R(f, 'ไก่').theo - 9) < 1e-9);
  assert.ok(Math.abs(f.day.line.food.baht - 1000) < 1e-9); assert.ok(Math.abs(f.day.line.paper.baht - 100) < 1e-9);
  assert.ok(Math.abs(f.day.line.total.pct - 11) < 1e-9); assert.ok(Math.abs(f.day.line.waste.baht - 100) < 1e-9);
  assert.ok(Math.abs(f.day.line.variance.baht) < 1e-9);
  assert.ok(Math.abs(f.total.line.total.baht - 10900) < 1e-9); assert.ok(Math.abs(f.total.line.total.pct - 13.625) < 1e-9);
});

test('COG ล่วงหน้า: ไม่มียอดขายใช้จำนวนวัน และวันที่ต้องอยู่หลังรอบฐาน', () => {
  const f = plan(COUNT(), {}, { sale: null, date: '2026-01-09' });
  assert.equal(f.bySale, false); assert.equal(f.days, 2); assert.ok(Math.abs(R(f, 'ไก่').theo - 18) < 1e-9); assert.equal(f.day.line.total.pct, null);
  assert.equal(plan(COUNT(), {}, { date: '2026-01-07' }).error, 'date');
});

test('COG ล่วงหน้า: Item ใหม่ในกลุ่มใหม่ และ Item ที่ไม่ได้นับ', () => {
  const f = plan([...COUNT().filter(r => r[4] !== 'กล่อง'), cGroup('Bakery'), cRow('ขนมปัง', 'EA', 30, 30, 150)], { ผัก: 25, ขนมปัง: 40 });
  assert.equal(f.rows.length, 5);
  const n = R(f, 'ขนมปัง'); assert.deepEqual([n.group, n.price, n.actual, n.useB, n.flag], ['Bakery', 5, 10, 50, 'new']);
  assert.ok(Math.abs(f.day.line.food.baht - 1050) < 1e-9);
  assert.equal(R(f, 'กล่อง').flag, 'uncounted'); assert.ok(Math.abs(R(f, 'กล่อง').actual - 100) < 1e-9); // ใช้ค่าเฉลี่ย
  assert.equal(R(f, 'กระดาษ').flag, ''); assert.equal(R(f, 'กระดาษ').actual, 0);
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
