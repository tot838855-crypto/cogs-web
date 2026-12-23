// ค่ากลางที่ทุกเครื่องโหลด: ไฟล์ต้องอ่านได้ และมีเฉพาะค่าที่เว็บรู้จัก
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
test('settings.json ใช้ได้', () => {
  const x = JSON.parse(fs.readFileSync(path.join(__dirname, '../settings.json'), 'utf8'));
  assert.deepEqual(Object.keys(x).sort(), ['groups', 'items']);
  for (const [k, v] of [...Object.entries(x.groups), ...Object.entries(x.items)]) {
    assert.ok(k.trim() && Object.keys(v).length && Object.keys(v).every(f => f === 'bucket' || f === 'inVar'), k);
    if ('bucket' in v) assert.ok(['food', 'paper', 'none'].includes(v.bucket), k);
    if ('inVar' in v) assert.equal(typeof v.inVar, 'boolean', k);
  }
});
