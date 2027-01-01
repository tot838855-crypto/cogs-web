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
const B = (no, a, x = {}) => ({ id: 'b' + no + (x.k || ''), k: x.k || 'cash', s: { f: { no, date: x.d || '2026-12-01', ...x.f }, on: {}, rows: x.rows || [{ t: 'ค่า ' + no, a }] } });
test('แฟ้ม: หนึ่งบิลหนึ่งแถว เรียงเลขที่น้อยไปมาก รวมทุกบิล', () => {
  const b = F.book([B('10', '100'), B('2', '50.25'), B('', '1'), B('๓', '30', { k: 'ride' }), B('1', '20')], { f: { open: '1000' }, rows: [{ t: 'บิลเขียนมือ', a: '5', ref: '4' }, {}] });
  assert.deepEqual(b.list.map(r => r.ref), ['1', '2', '๓', '4', '10', '']); assert.equal(b.total, 20625); assert.equal(b.pages.length, 1);
  const t = texts('ctrl', b.pages); for (const x of ['206', '25', '980', '793', '75']) assert.ok(t.includes(x), x);
  assert.deepEqual(F.book([B('PC-0010/2569', '1'), B('PC-0009/2569', '1')], { f: {}, rows: [] }).list.map(r => r.ref), ['PC-0009/2569', 'PC-0010/2569']);
  assert.deepEqual(F.book([], { f: {}, rows: [] }).pages.map(p => p.rows.length), [0]);
});
test('ใบคุม: ลำดับที่คือเลขที่ของใบย่อย ช่องอ้างถึงเว้นว่าง', () => {
  const b = F.book([B('10', '1', { rows: [{ t: 'ก', a: '1', ref: 'อ้าง1' }] }), B(' ๓ ', '2', { k: 'ride' }), B('', '3')], { f: {}, rows: [{ t: 'ข', a: '4', ref: '5' }, { d: '2026-12-01', ref: '11' }] });
  assert.equal(b.list.length, 4); const o = F.ops('ctrl', b.pages).filter(x => x.t && x.y > 880 && x.y < 2880); assert.deepEqual(o.filter(x => x.x < 230).map(x => x.t), ['3', '5', '10']);
  assert.equal(o.filter(x => x.x > 1530 && x.x < 1690).length, 0); assert.ok(!texts('ctrl', b.pages).includes('อ้าง1'));
});
test('PRQ อยู่ในแฟ้มได้แต่ไม่นับเป็นบิลในใบคุม และวันที่เป็น วว/ดด/ปปปป', () => {
  const q = B('', '0', { k: 'prq', d: '2026-01-20', f: { pay: 'ผู้รับตัวอย่าง', s1d: '2026-01-20' }, rows: [{ t: 'ชำระค่าเงินสดย่อย', br: 'AAA', a: '924' }] }), b = F.book([B('1', '900'), q, B('2', '24')], { f: {}, rows: [] });
  assert.deepEqual(b.list.map(r => r.ref), ['1', '2']); assert.equal(b.total, 92400); assert.equal(F.bill(q).a, '924'); assert.ok(F.FILED.includes('prq'));
  const t = texts('prq', [q.s]); assert.equal(t.filter(x => x === '20/01/2569').length, 2); assert.equal(t.filter(x => x === '924').length, 2); assert.ok(t.includes('เก้าร้อยยี่สิบสี่บาทถ้วน') && t.includes('AAA'));
  assert.equal(F.dmy(''), '');
});
test('แฟ้ม: บิลที่มีหลายรายการรวมเป็นแถวเดียว', () => {
  const r = F.bill(B('7', '', { rows: [{ t: 'น้ำแข็ง', a: '100', gl: '5210', sub: '1' }, {}, { t: 'ถุง', a: '50.5', gl: '5210', sub: '2' }] })); assert.deepEqual([r.t, r.a, r.gl, r.sub, r.ref], ['น้ำแข็ง, ถุง', '150.50', '5210', '1, 2', '7']);
  assert.equal(F.bill(B('8', '', { k: 'ride', f: { from: 'ก', to: 'ข' }, rows: [{ a: '40' }] })).t, 'ค่าพาหนะ ก - ข');
  const long = F.bill(B('9', '', { rows: Array.from({ length: 6 }, (_, i) => ({ t: 'ค่าอุปกรณ์สำนักงานชิ้นที่ ' + i, a: '1' })) })); assert.ok(long.t.length < 100 && / และอีก \d รายการ$/.test(long.t)); assert.equal(long.a, '6');
});
test('แฟ้ม: เกิน 31 บิลขึ้นแผ่นใหม่ ลำดับและยอดต่อเนื่อง', () => {
  const b = F.book(Array.from({ length: 70 }, (_, i) => B(String(70 - i), '10')), { f: { open: '1000' }, rows: [] }); assert.deepEqual(b.pages.map(p => p.rows.length), [31, 31, 8]); assert.equal(b.total, 70000);
  const t = texts('ctrl', [b.pages[1]]); assert.ok(t.includes('32') && t.includes('62') && t.includes('620') && t.includes('380')); assert.ok(texts('ctrl', [b.pages[2]]).filter(x => x === '700').length === 1 && texts('ctrl', [b.pages[2]]).includes('300'));
});
test('เลขที่ถัดไป', () => { for (const [a, b] of [['1', '2'], ['9', '10'], ['0099', '0100'], ['PC-0012/2569', 'PC-0013/2569'], ['2569/007', '2569/008'], ['๙', '10'], ['', ''], ['ก', '']]) assert.equal(F.nextNo(a), b, a); });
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
test('PDF: A4 ภาพละหน้า และตาราง xref ชี้ถูกตำแหน่ง', () => {
  const b = Buffer.from(F.pdf([Uint8Array.from([255, 216, 255, 217]), Uint8Array.from([255, 216, 255, 217])], 10, 14)), s = b.toString('latin1'); assert.ok(s.startsWith('%PDF-1.4') && s.trimEnd().endsWith('%%EOF') && s.split('/MediaBox[0 0 595.276 841.89]').length === 3 && s.includes('/Count 2'));
  const x = +/startxref\n(\d+)/.exec(s)[1]; assert.equal(s.slice(x, x + 4), 'xref'); [...s.slice(x).matchAll(/^(\d{10}) 00000 n/gm)].forEach((m, i) => assert.equal(s.slice(+m[1], +m[1] + 7), `${i + 1} 0 obj`)); assert.equal(+/\/Length (\d+)>>\nstream\n\xff/.exec(s)[1], 4);
});
test('ภาพฟอร์มเปิดได้ด้วยกุญแจที่ถูกเท่านั้น', async () => {
  const iv = new Uint8Array(12), d = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await F.aes('โฟลเดอร์สมมติ', 'encrypt'), Uint8Array.from([1, 2, 3]))), p = [iv, d].map(u => Buffer.from(u).toString('base64'));
  assert.deepEqual([...await F.unlock('โฟลเดอร์สมมติ', p)], [1, 2, 3]); await assert.rejects(F.unlock('อื่น', p));
});
const LONG = 'ค่าจัดส่งไก่สดจากร้าน สาขาหนึ่ง มายังร้าน สาขาสองตึกใหม่ชั้นล่าง', line = (k, s) => F.ops(k, s).filter(o => o.h);
test('รายการยาวขึ้นแถวใหม่ ตัวไม่ซ้อนในแถวเดียว และรายการถัดไปเลื่อนลง', () => {
  for (const [k, size, step] of [['cash', 40, 71], ['ride', 46, 117], ['ctrl', 36, 64]]) {
    const o = line(k, [{ f: {}, rows: [{ t: LONG, a: '10' }, { t: 'สั้น', a: '20' }] }]); assert.equal(o.length, 3, k); assert.equal(o[0].t + ' ' + o[1].t, LONG, k); assert.ok(o[0].s >= size * .83, k);
    for (const [a, b] of [[0, 1], [1, 2]]) assert.ok(Math.abs(o[b].y - o[a].y - step) < 4, k + ' ห่างหนึ่งแถว'); assert.equal(at(k, [{ f: {}, rows: [{ t: LONG, a: '10' }, { t: 'สั้น', a: '20' }] }], '20')[0].y, o[2].y, k + ' ยอดตรงแถวแรกของรายการ');
  }
  assert.equal(line('ctrl', [{ f: {}, rows: [{ t: 'ค่าน้ำแข็ง', a: '1' }] }])[0].s, 36);
});
test('แถวไม่พอ: ไม่มีรายการหาย ไม่เกินแถวของฟอร์ม ข้อความครบทุกตัว', () => {
  for (const k of ['cash', 'ride', 'ctrl', 'prq']) for (let n = 1; n <= F.KINDS[k].max; n++) {
    const a = F.place(Array.from({ length: n }, (_, i) => ({ t: LONG.repeat(i % 3 + 1) })), k); assert.equal(a.length, n); assert.ok(a[n - 1].i + a[n - 1].a.length <= F.KINDS[k].max, k + n);
    a.forEach((x, i) => { assert.equal(x.a.join('').replace(/ /g, ''), LONG.repeat(i % 3 + 1).replace(/ /g, '')); if (i) assert.equal(x.i, a[i - 1].i + a[i - 1].a.length); });
  }
});
test('ใบคุม: ชื่อยาวกินหลายแถว ขึ้นแผ่นใหม่โดยไม่ผ่าบิล ยอดยังครบ', () => {
  const b = F.book(Array.from({ length: 40 }, (_, i) => B(String(i + 1), '10', { rows: [{ t: LONG, a: '10' }] })), { f: { open: '1000' }, rows: [] }), n = F.place([{ t: LONG }], 'ctrl')[0].a.length;
  assert.equal(n, 2); assert.deepEqual(b.pages.map(p => p.rows.length), [15, 15, 10]); assert.deepEqual(b.pages.map(p => p.before), [0, 15000, 30000]); assert.equal(b.total, 40000); assert.ok(texts('ctrl', [b.pages[2]]).includes('400') && texts('ctrl', [b.pages[2]]).includes('600'));
});
test('ตัดแถว: ไม้ยมกไม่ขึ้นต้นแถว วงเล็บไม่ค้าง คำเดียวยาวมากไม่ค้างโปรแกรม', () => {
  for (let i = 1; i < 30; i++) { const { a } = F.wrap('ก'.repeat(i) + ' ของใช้ต่าง ๆ (ถุงมือ) และอื่น ๆ (ผ้าเช็ดโต๊ะ) สำหรับร้าน', 300, 36); for (const x of a) assert.ok(!/^[ๆ)]/.test(x) && !/\($/.test(x), x); }
  assert.deepEqual(F.wrap('x'.repeat(200), 300, 36).a.length, 1); assert.deepEqual(F.wrap('', 300, 36).a, ['']);
});
