// Top by Flavour / Top by Protein: ข้อมูลสมมติทั้งหมด ตรวจว่าหาค่าจากชื่อ ไม่ขึ้นกับตำแหน่ง
const test = require('node:test'), assert = require('node:assert/strict');
const COGS = require('../engine.js');
const HEAD = ['Name', 'Quantity Sold', 'Gross Sales Before Discounts', 'Sales Net VAT'];
const FLAV = [['3 Smoky Boneless', 10, 0, 0], ['3 Smoky Tenders', 4, 0, 0], ['3 Smoky Wings ', 6, 0, 0], ['4 Smoky Boneless', 5, 0, 0], ['4 Smoky Wings', 3, 0, 0], ['5 Smoky  Tenders', 2, 0, 0],
  ['3 Sweet Rub Boneless', 40, 0, 0], ['3 Sweet Rub  Tenders', 20, 0, 0], ['4 Sweet Rub Wings', 10, 0, 0]];
const FOOD = [['Total', 999, 9, 9], ['Food', 500, 9, 9], ['Boneless', 60, 9, 9], ['6pc Boneless Combo', 20, 9, 9], ['6pc Boneless', 40, 9, 9],
  ['Classics', 30, 9, 9], ['6pc Wings', 30, 9, 9], ['Tenders', 10, 9, 9], ['3pc Tenders', 10, 9, 9]];
const MODS = f => [['Modifiers', 100, 0, 0], ['Modifiers', 100, 0, 0], ...f];
const TOP = [['Business Dates', '2/1/2026 - 2/28/2026'], ['Locations', 'Demo'], ['Name', 'Amount'], ['Boneless', 77777], ['Name', 'Count', 'Amount'], ['Tenders', 5, 88888]];
const file = (food = FOOD, mods = MODS(FLAV)) => [...TOP, [], ['Boneless', 123456, ''], [], HEAD, ...food, ...mods, [], ['Tender Types'], ['Name', 'Amount'], ['Classics', 4444]];
const look = m => [Object.fromEntries(m.flavours.map(f => [f.name, f.qty]).sort()), m.flavourTotal, m.proteins.map(p => p.qty), m.proteinTotal];
const WANT = [{ Smoky: 30, 'Sweet Rub': 70 }, 100, [60, 30, 10], 100];

test('รวมตามชื่อ: รสชาติทุกขนาดและทุกโปรตีน โปรตีนใช้ยอดกลุ่ม', () => {
  const m = COGS.parseMix(file(), 'a.xlsx');
  assert.deepEqual(look(m), WANT); assert.deepEqual([m.center, m.start, m.end, m.missing.length], ['Demo', '2026-02-01', '2026-02-28', 0]);
});
test('ขยับแถว ขยับคอลัมน์ สลับลำดับแถวและคอลัมน์ ผลเท่าเดิม', () => {
  const down = [...Array(37).fill([]), ...file()], right = file().map(r => [null, null, null, ...r]);
  const swap = file().map(r => r.length === 4 ? [r[2], r[3], r[1], 'x', r[0]] : r);
  const order = file([...FOOD].reverse(), [...MODS(FLAV)].reverse()), extra = file([...FOOD.slice(0, 3), ['New Meal', 7, 9, 9], ...FOOD.slice(3)]);
  for (const x of [down, right, swap, order, extra]) assert.deepEqual(look(COGS.parseMix(x, 'a')), WANT);
});
test('ไฟล์เดียวกันที่ขยับตำแหน่งยังเป็นรอบเดียวกัน อัปซ้ำจึงแทนที่ ไม่ซ้อน', () => {
  assert.equal(COGS.parseMix(file(), 'a').id, COGS.parseMix(file().map(r => [null, ...r]), 'b').id);
});
test('รสใหม่ รสที่หายไป และขนาดใหม่ นับให้เอง', () => {
  const m = COGS.parseMix(file(FOOD, MODS([...FLAV.slice(0, 6), ['3 Mystery Heat Boneless', 50, 0, 0], ['10 Mystery Heat Wings', 20, 0, 0]])), 'a');
  assert.deepEqual(look(m)[0], { Smoky: 30, 'Mystery Heat': 70 });
});
test('หัวตารางซ้ำกลางรายการ (ขึ้นหน้าใหม่) ไม่ทำให้ยอดหายหรือซ้ำ', () => {
  const f = file(), at = f.findIndex(r => r[0] === '6pc Wings');
  assert.deepEqual(look(COGS.parseMix([...f.slice(0, at), [], HEAD, ...f.slice(at)], 'a')), WANT);
  const g = file(FOOD, MODS(FLAV)), i = g.findIndex(r => r[0] === 'Modifiers') + 1; // ตัดหน้าระหว่างกลุ่มใหญ่กับกลุ่มย่อยที่ชื่อเดียวกัน
  assert.deepEqual(look(COGS.parseMix([...g.slice(0, i), [], HEAD, ...g.slice(i)], 'a')), WANT);
});
test('ไม่มีแถว Modifiers ใช้ผลรวมของรส และบอกโปรตีนที่ไม่พบ', () => {
  const m = COGS.parseMix(file(FOOD.filter(r => !/Tenders/.test(r[0])), FLAV), 'a');
  assert.equal(m.flavourTotal, 100); assert.deepEqual(m.missing, ['Tenders']); assert.equal(m.proteinTotal, 90);
});
test('ตัวเลขที่เป็นข้อความมีจุลภาคอ่านได้ และไฟล์อื่นไม่ถูกเข้าใจผิด', () => {
  assert.equal(COGS.parseMix([HEAD, ['Boneless', '1,250'], ['3 Smoky Boneless', '1,000']], 'a').proteins[0].qty, 1250);
  assert.equal(COGS.parseMix([['Item Group Name', 'Item', 'Closing Price'], ['Sauce', '3 Smoky Boneless', 5]], 'a'), null);
  assert.equal(COGS.parseMix([['Name', 'Amount'], ['Boneless', 5]], 'a'), null);
});
test('ของที่ขายต่อวัน แยกไซซ์จากชื่อ ไม่ปนกับของชื่อคล้ายกัน', () => {
  const day = (...a) => COGS.parseMix(file([...FOOD, ...a.map(([n, q]) => [n, q, 0, 0])]), 'a').sides.map(s => [s.name, s.qty]);
  assert.deepEqual(day(['Dips', 99], ['Ranch', 25], ['Ranch Lg', 3], ['Chz Sauce Reg', 11], ['Blue Cheese', 1], ['Coleslaw', 4], ['Voodoo Fries', 8]), [['Ranch R', 25], ['Ranch L', 3], ['Coleslaw', 4], ['Cheese', 11]]);
  assert.deepEqual(day(['Coleslaw', 4], ['RANCH REG', 2]), [['Ranch R', 2], ['Ranch L', null], ['Coleslaw', 4], ['Cheese', null]]);
  assert.deepEqual(day(['Cheese Sauce Lg', 5], ['Cole Slaw (L)', 6], ['Ranch (R)', 1], ['Ranch L', 2], ['Nacho Cheese', 7]), [['Ranch R', 1], ['Ranch L', 2], ['Coleslaw', null], ['Coleslaw L', 6], ['Cheese', 7], ['Cheese L', 5]]);
});
test('แบ่ง จ.–พฤ. กับ ศ.–อา. ตามยอดขายรายวัน รวมกลับได้ยอดเดิม', () => {
  const day = (a, b, f) => { const o = []; for (let d = a; d <= b; d = COGS.addDays(d, 1)) { const w = new Date(d).getUTCDay(), v = f(d, w >= 1 && w <= 4); if (v != null) o.push([d, v]); } return o; };
  const A = '2026-02-02', Z = '2026-02-15'; // จันทร์ ถึง อาทิตย์ สองสัปดาห์
  const w = COGS.weekSplit(A, Z, day(A, Z, (_, k) => k ? 100 : 200)); assert.deepEqual(w.n, [8, 6]); assert.equal(w.real, false);
  assert.ok(Math.abs(w.per[1] / w.per[0] - 2) < 1e-9); assert.ok(Math.abs(w.per[0] * 8 + w.per[1] * 6 - 1) < 1e-9);
  const miss = COGS.weekSplit(A, Z, day(A, Z, (d, k) => d === '2026-02-06' ? null : k ? 100 : 200)); assert.ok(Math.abs(miss.per[1] - w.per[1]) < 1e-9);
  assert.equal(COGS.weekSplit(A, Z, day(A, Z, (_, k) => k ? 100 : null)), null); for (const x of [undefined, []]) assert.equal(COGS.weekSplit(A, Z, x), null);
  assert.deepEqual(COGS.weekSplit(A, '2026-02-05'), { n: [4, 0], per: [1 / 4, null], real: true }); assert.deepEqual(COGS.weekSplit('2026-02-06', '2026-02-08').per, [null, 1 / 3]);
  assert.equal(COGS.weekSplit(null, Z), null); assert.equal(COGS.weekSplit(Z, A), null);
});
