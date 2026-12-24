// ข้อมูลทั้งหมดในไฟล์นี้เป็นตัวอย่างสมมติ
const test = require('node:test'), assert = require('node:assert/strict'), path = require('path'), fs = require('fs');
const S = require(fs.existsSync(path.join(__dirname, '../files.js')) ? '../files.js' : '../site/files.js');
const A = n => 'id'.padEnd(20, 'x') + n, row = (id, name, to = `https://drive.google.com/file/d/${id}/view?usp=drive_web`) => `<div class="flip-entry" id="entry-${id}" tabindex="0"><div class="flip-entry-info"><a href="${to}" target="_blank"><div class="flip-entry-title">${name}</div></a></div><div class="flip-entry-last-modified"><div>Nov 1</div></div></div>`;
const page = (...r) => `<html><title>x</title><div class="flip-entries">${r.join('')}</div></html>`;
const BASE = { dir: 'd', cats: [['Forms', [[A(1), 'ใบหนึ่ง', 'one form.pdf'], [A(2), 'ใบสอง', 'two form.xlsx']], 'form|chart'], ['Specs', [[A(3), 'สเปคสาม', 'three.pdf']], 'spec']] };
const L = (...f) => ({ files: f.map(([n, name, cat = '', kind = '', d = '']) => [A(n), name, cat, kind, d]) }), T = '2026-12-24', flat = m => m.cats.map(([c, a]) => [c, a.map(f => f[1])]);
test('อ่านหน้ารายการของโฟลเดอร์', () => {
  const r = S.parse(page(row(A(1), 'A &amp; B &#39;x&#39;.pdf'), row(A(2), 'Sub', `https://drive.google.com/drive/folders/${A(2)}`), row(A(3), 'Note', `https://docs.google.com/document/d/${A(3)}/edit`)));
  assert.deepEqual(r, [{ id: A(1), name: "A & B 'x'.pdf", kind: '' }, { id: A(2), name: 'Sub', kind: 'dir' }, { id: A(3), name: 'Note', kind: 'document' }]);
  assert.deepEqual(S.parse(page()), []); assert.equal(S.parse('<html>Sign in</html>'), null);
});
test('รับได้ทั้งลิงก์และรหัสโฟลเดอร์', () => { for (const s of [`https://drive.google.com/drive/folders/${A(9)}?usp=sharing`, ` ${A(9)}\n`, `https://drive.google.com/drive/u/0/folders/${A(9)}`]) assert.equal(S.dirId(s), A(9)); for (const s of ['', null, undefined, 'https://example.com/', 'abc']) assert.equal(S.dirId(s), ''); });
test('เข้ารหัสด้วยรหัสโฟลเดอร์', async () => {
  const t = await S.seal('folder-a', L([1, 'secret.pdf'])); assert.ok(!/secret|idxx/.test(t)); assert.deepEqual(await S.open('folder-a', t), L([1, 'secret.pdf']));
  assert.equal(await S.open('folder-b', t), null); for (const x of ['', '{}', 'null', '404: Not Found']) assert.equal(await S.open('folder-a', x), null);
  assert.equal(await S.open('folder-a', await S.seal('folder-a', { files: [[1, 2]] })), null);
});
test('วันที่เห็นครั้งแรก', () => {
  const now = L([1, 'a'], [2, 'b']).files; assert.deepEqual(S.since(now, null, T).map(f => f[4]), ['', '']);
  assert.deepEqual(S.since(now, L([1, 'a', '', '', '2026-12-01']), T).map(f => f[4]), ['2026-12-01', T]);
});
test('ไฟล์ใหม่เข้าหมวดเอง ไม่แน่ใจไปอยู่ เพิ่มใหม่', () => {
  const all = [[1, 'one form.pdf'], [2, 'two form.xlsx'], [3, 'three.pdf']];
  assert.equal(S.merge(BASE, null, T), BASE); assert.equal(S.merge(BASE, { files: [] }, T), BASE);
  assert.deepEqual(flat(S.merge(BASE, L(...all), T)), flat(BASE));
  const m = S.merge(BASE, L(...all, [4, 'Daily_form (1).pdf', '', '', T], [5, 'menu.jpg', '', '', T], [6, 'spec chart.pdf']), T);
  assert.deepEqual(flat(m), [['เพิ่มใหม่', ['menu', 'spec chart']], ['Forms', ['Daily form', 'ใบหนึ่ง', 'ใบสอง']], ['Specs', ['สเปคสาม']]]);
  assert.equal(m.cats[1][1][0][4], true); assert.equal(m.cats[0][1][1][4], false);
  assert.equal(S.merge(BASE, L([4, 'x', '', '', '2026-12-10']), T).cats[0][1][0][4], false);
});
test('ลบ เปลี่ยนชื่อ แทนที่ และย้ายเข้าโฟลเดอร์ย่อย', () => {
  assert.deepEqual(flat(S.merge(BASE, L([1, 'one form.pdf'], [3, 'three.pdf']), T)), [['Forms', ['ใบหนึ่ง']], ['Specs', ['สเปคสาม']]]);
  assert.deepEqual(flat(S.merge(BASE, L([1, 'New name.pdf'], [2, 'two form.xlsx'], [3, 'three.pdf']), T))[0][1], ['New name', 'ใบสอง']);
  const r = S.merge(BASE, L([9, 'One form (1).pdf', '', '', T], [2, 'two form.xlsx'], [3, 'three.pdf']), T); assert.deepEqual(r.cats[0][1][0], [A(9), 'ใบหนึ่ง', 'One form (1).pdf', '', true]);
  assert.deepEqual(flat(S.merge(BASE, L([1, 'one form.pdf'], [2, 'two form.xlsx', 'Promo'], [3, 'three.pdf'], [7, 'form z.pdf', 'Promo']), T)), [['Forms', ['ใบหนึ่ง']], ['Specs', ['สเปคสาม']], ['Promo', ['ใบสอง', 'form z']]]);
});
test('ลิงก์และชนิดไฟล์', () => {
  assert.match(S.links([A(1), 'x', 'x.pdf', '']).show, /drive\.google\.com\/file\/d\/idx+1\/preview$/); assert.match(S.links([A(1), 'x', 'x', 'spreadsheets']).get, /spreadsheets\/d\/idx+1\/export\?format=xlsx$/);
  assert.deepEqual([['', '', 'a.PDF'], ['', '', 'b.xlsx'], ['', '', 'c.jpeg'], ['', '', 'd', 'document'], ['', '', 'ไม่มีนามสกุล']].map(S.kindOf), ['PDF', 'Excel', 'รูปภาพ', 'เอกสาร', 'ไฟล์']);
});
