const test = require('node:test'), assert = require('node:assert'), F = require('../forms.js');
const texts = (k, s) => F.ops(k, s).filter(o => o.t).map(o => o.t), at = (k, s, t) => F.ops(k, s).filter(o => o.t === t);
test('เงิน: รับลูกน้ำ เลขไทย เศษสตางค์ และไม่รับสิ่งที่ไม่ใช่ตัวเลข', () => {
  for (const [a, b] of [['1,234.5', 123450], ['๙๙', 9900], ['0.29', 29], ['1.005', 101], ['.5', 50], ['12.', 1200], [' 7 ', 700]]) assert.equal(F.money(a), b, a);
  for (const a of ['', null, 'abc', '12a', '-5', '1.2.3', '.', '1e5']) assert.equal(F.money(a), null, String(a));
  assert.equal(F.show(123450), '1,234.50'); assert.equal(F.show(5), '0.05'); assert.equal(F.show(0), '0'); assert.equal(F.show(-31300), '-313'); assert.equal(F.show(20010), '200.10'); assert.equal(F.show(-5), '-0.05'); assert.equal(F.show(null), '');
});
test('ตัวหนังสือ: อ่านจำนวนเงินไทยถูก', () => {
  for (const [n, t] of [[0, ''], [100, 'หนึ่งบาทถ้วน'], [1100, 'สิบเอ็ดบาทถ้วน'], [2100, 'ยี่สิบเอ็ดบาทถ้วน'], [10100, 'หนึ่งร้อยเอ็ดบาทถ้วน'], [2000, 'ยี่สิบบาทถ้วน'], [134950, 'หนึ่งพันสามร้อยสี่สิบเก้าบาทห้าสิบสตางค์'], [25, 'ยี่สิบห้าสตางค์'], [1, 'หนึ่งสตางค์'], [100000000, 'หนึ่งล้านบาทถ้วน'], [100000100, 'หนึ่งล้านเอ็ดบาทถ้วน'], [1200000000, 'สิบสองล้านบาทถ้วน'], [2150000011, 'ยี่สิบเอ็ดล้านห้าแสนบาทสิบเอ็ดสตางค์']]) assert.equal(F.words(n), t, String(n));
});
test('วันที่เป็น พ.ศ.', () => { assert.equal(F.day('2026-12-31').long, '31 ธ.ค. 2569'); assert.equal(F.day('2027-01-05').short, '05/01/70'); assert.equal(F.day(''), null); });
test('ใบเบิกเงินสดย่อย: ช่องวันที่ 6 ช่อง ยอดรวม และใบล่างอยู่คนละตำแหน่ง', () => {
  const s = { f: { code: '123', date: '2026-12-31' }, rows: [{ t: 'ค่า ก', a: '100.50' }, {}, { t: 'ค่า ข', a: '20' }] };
  assert.deepEqual(texts('cash', [s]).slice(0, 9), ['1', '2', '3', '3', '1', '1', '2', '6', '9']);
  assert.ok(texts('cash', [s]).includes('( หนึ่งร้อยยี่สิบบาทห้าสิบสตางค์ )')); assert.equal(F.total('cash', s), 12050);
  const [a, b] = at('cash', [s, s], 'ค่า ก'); assert.equal(Math.round(b.y - a.y), F.KINDS.cash.two); assert.equal(at('cash', [s, null], 'ค่า ก').length, 1);
});
test('ยอดที่ไม่มีเศษสตางค์ไม่ใส่ 00 ทุกฟอร์ม', () => {
  for (const k of Object.keys(F.KINDS)) {
    const t = a => texts(k, [{ f: { open: '1000' }, rows: [{ t: 'ก', a }] }]); assert.ok(t('200').includes('200') && !t('200').some(x => /(^|\.)00$/.test(x)), k); assert.ok(t('200.05').some(x => x === '05' || x === '200.05'), k);
  }
});
test('แถวว่างไม่กินลำดับ และไม่เกินจำนวนแถวของฟอร์ม', () => {
  for (const [k, v] of Object.entries(F.KINDS)) { const s = { f: {}, rows: [{ d: '2026-12-01' }, ...Array.from({ length: 40 }, (_, i) => ({ t: 'x' + i, a: '1' }))] }; assert.equal(texts(k, [s]).filter(t => /^x\d+$/.test(t)).length, v.max, k); assert.equal(at(k, [s], 'x0').length, 1); }
});
test('ใบคุมเงินสดย่อย: ยอดคงเหลือไล่ลงทุกแถว ไม่ใส่เงินตั้งต้นก็ไม่มีช่องคงเหลือ', () => {
  const rows = [{ t: 'ก', a: '100' }, { t: 'ข', a: '50.25' }], t = texts('ctrl', [{ f: { open: '1,000' }, rows }]);
  for (const x of ['900', '849', '75', '150', '25']) assert.ok(t.includes(x), x); assert.ok(!texts('ctrl', [{ f: {}, rows }]).includes('849'));
});
test('พาหนะและเอกสารแนบ: ติ๊กตรงกล่อง ใส่จำนวนฉบับแล้วติ๊กให้เอง', () => {
  const r = F.ops('ride', [{ f: { xe0: 'รถสองแถว' }, on: { e2: true, e0: true }, rows: [] }]).filter(o => o.tick); assert.deepEqual(r.map(o => o.tick.slice(0, 2)), [[1978, 1256], [1516, 1388]]);
  assert.ok(!texts('ride', [{ f: { xe0: 'รถสองแถว' }, on: {}, rows: [] }]).includes('รถสองแถว')); assert.equal(F.ops('prq', [{ f: { xinv: '2' }, rows: [] }]).filter(o => o.tick).length, 1);
});
test('ทุกข้อความอยู่ในกระดาษ และข้อความยาวไม่ล้นช่อง', () => {
  const g = { font: '', measureText(t) { return { width: t.length * parseInt(this.font.slice(4)) * .5 }; } }, long = 'ค่าอุปกรณ์ทำความสะอาด '.repeat(4);
  for (const [k, v] of Object.entries(F.KINDS)) {
    const f = Object.fromEntries([...v.fields, ...(v.more || []), ...v.sign].map(x => [x[0], x[2] === 'date' ? '2026-12-31' : x[2] === 'money' ? '99999' : long])), on = {}, row = Object.fromEntries(v.cols.map(x => [x[0], x[2] === 'date' ? '2026-12-31' : x[2] === 'money' ? '9999999.99' : long]));
    for (const o of F.ops(k, [{ f, on, rows: Array(v.max).fill(row) }, v.two ? { f, on, rows: Array(v.max).fill(row) } : null])) for (const l of F.lay(g, o)) { assert.ok(l.y > 0 && l.y < F.H && l.x > 0 && l.x < F.W); if (o.h) assert.ok(Math.abs(l.y - o.y) < o.h / 2, k + ' หลุดแถว'); }
  }
});
test('PDF: หน้าเดียว A4 และตาราง xref ชี้ถูกตำแหน่ง', () => {
  const b = Buffer.from(F.pdf(Uint8Array.from([255, 216, 255, 217]), 10, 14)), s = b.toString('latin1'); assert.ok(s.startsWith('%PDF-1.4') && s.trimEnd().endsWith('%%EOF') && s.includes('/MediaBox[0 0 595.276 841.89]'));
  const x = +/startxref\n(\d+)/.exec(s)[1]; assert.equal(s.slice(x, x + 4), 'xref'); [...s.slice(x).matchAll(/^(\d{10}) 00000 n/gm)].forEach((m, i) => assert.equal(s.slice(+m[1], +m[1] + 7), `${i + 1} 0 obj`)); assert.equal(+/\/Length (\d+)>>\nstream\n\xff/.exec(s)[1], 4);
});
test('ภาพฟอร์มเปิดได้ด้วยกุญแจที่ถูกเท่านั้น', async () => {
  const iv = new Uint8Array(12), d = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await F.aes('โฟลเดอร์สมมติ', 'encrypt'), Uint8Array.from([1, 2, 3]))), p = [iv, d].map(u => Buffer.from(u).toString('base64'));
  assert.deepEqual([...await F.unlock('โฟลเดอร์สมมติ', p)], [1, 2, 3]); await assert.rejects(F.unlock('อื่น', p));
});
