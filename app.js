{
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const nf = d => new Intl.NumberFormat('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const N0 = nf(0), N2 = nf(2), N3 = nf(3);
const sign = s => s.replace(/^-(?=[0.,]*$)/, '').replace('-', '−');
const b0 = v => sign(N0.format(v)), b2 = v => sign(N2.format(v)), q3 = v => sign(N3.format(v));
const qty = v => sign(new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(v));
const pc = v => v == null ? '–' : sign(N2.format(v)) + '%';
const MON = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const NAME = { food: 'Food (วัตถุดิบ)', paper: 'Paper (บรรจุภัณฑ์)', total: 'COG รวม', waste: 'Waste (ของเสีย)', variance: 'Variance' };

const recs = new Map();
let cfg = { targets: {}, groups: {} };
let cur = null, scope = 'recipe', sort = { k: null, dir: 1 }, A = null, downloads = null;

function span(r) {
  if (!r.start) return r.source || 'ไม่ระบุวันที่';
  const [a, b] = [r.start, r.end].map(d => d.split('-').map(Number));
  const y = a[0] === b[0] ? '' : ' ' + a[0], m = a[1] === b[1] && !y ? '' : ' ' + MON[a[1] - 1];
  return r.start === r.end ? `${b[2]} ${MON[b[1] - 1]} ${b[0]}` : `${a[2]}${m}${y}–${b[2]} ${MON[b[1] - 1]} ${b[0]}`;
}
const byDate = (a, b) => (b.end || '').localeCompare(a.end || '') || (a.start || '').localeCompare(b.start || '') || a.center.localeCompare(b.center);
const rec = () => recs.get(cur);
// "Item ใหม่" = ไม่เคยอยู่ในรอบอื่นของสาขาเดียวกันที่จบก่อนรอบนี้
const analyze = r => COGS.analyze(r, cfg, [...recs.values()].filter(o => o.id !== r.id && o.center === r.center && (o.end || '') < (r.end || '')));

/* ---------- ที่เก็บข้อมูล: db ของหน้านี้ หรือเบราว์เซอร์ถ้าใช้ db ไม่ได้ ---------- */
const store = {
  db: null, local: false, ready: false, waiting: new Map(), chain: new Map(), dirty: new Set(), typing: new Set(),
  held(p) { return this.dirty.has(p) || this.typing.has(p); },
  say(t) { $('saved').textContent = t; },
  readLocal() {
    try { const d = JSON.parse(localStorage.getItem('cogs-web:v1') || 'null'); if (d) { d.recs.forEach(r => recs.set(r.id, COGS.unpack(r))); cfg = { targets: {}, groups: {}, ...d.cfg }; } } catch {}
  },
  writeLocal() {
    try { localStorage.setItem('cogs-web:v1', JSON.stringify({ recs: [...recs.values()].map(COGS.pack), cfg })); this.say('บันทึกไว้ในเบราว์เซอร์นี้'); }
    catch { this.say('เบราว์เซอร์นี้ไม่ให้บันทึกข้อมูล ผลจะหายเมื่อปิดหน้า'); }
  },
  // เขียนทีละครั้งต่อหนึ่งเอกสาร และเขียนค่าล่าสุดเสมอ
  write(path, body) {
    if (this.local) return this.writeLocal();
    if (!this.ready) { this.waiting.set(path, body); return; }
    this.dirty.add(path); this.say('กำลังบันทึก…');
    const run = (this.chain.get(path) || Promise.resolve()).then(async () => {
      const v = body(); if (v) await this.db.doc(path).set(v); else await this.db.doc(path).delete();
    }).then(() => { if (this.chain.get(path) === run) { this.dirty.delete(path); this.chain.delete(path); if (!this.dirty.size) this.say('บันทึกแล้ว'); } },
      e => { if (this.chain.get(path) === run) { this.dirty.delete(path); this.chain.delete(path); }
        this.say(e?.code === 'quota_exceeded' ? 'พื้นที่เก็บเต็ม ลบรอบเก่าก่อนแล้วลองใหม่' : e?.code === 'invalid_argument' ? 'บันทึกไม่ได้ บัญชีนี้ดูได้อย่างเดียวหรือไฟล์ใหญ่เกินไป' : 'บันทึกไม่สำเร็จ แก้ตัวเลขอีกครั้งเพื่อลองใหม่'); });
    this.chain.set(path, run);
  },
  saveRec(id) { this.write('periods/' + id, () => recs.has(id) ? COGS.pack(recs.get(id)) : null); },
  saveCfg() { this.write('config/main', () => cfg); },
  async start(done) {
    let use = null;
    try { use = window.claude?.use && await Promise.race([window.claude.use('db'), new Promise(r => setTimeout(r, 12000, null))]); } catch {}
    if (!use) { this.local = this.ready = true; const mine = new Map(recs); this.readLocal(); mine.forEach((r, k) => recs.set(k, r)); if (mine.size) this.writeLocal(); return done(); }
    this.db = use;
    let gotP = false, gotC = false;
    const slow = setTimeout(() => { $('loading').textContent = 'ยังเชื่อมต่อข้อมูลที่บันทึกไว้ไม่ได้ อัปโหลดไฟล์เพื่อวิเคราะห์ได้ก่อน'; if (rec()) this.say('ยังเชื่อมต่อที่เก็บข้อมูลไม่ได้ ผลนี้ยังไม่ถูกบันทึก'); }, 10000);
    const check = () => { if (gotP && gotC && !this.ready) { clearTimeout(slow); this.ready = true; const w = [...this.waiting]; this.waiting.clear(); w.forEach(([p, b]) => this.write(p, b)); } };
    const fail = () => { clearTimeout(slow); $('loading').textContent = ''; this.say('เชื่อมต่อที่เก็บข้อมูลไม่ได้ ผลจะหายเมื่อปิดหน้า'); done(); };
    use.collection('periods').onSnapshot(s => {
      const live = new Set();
      s.docs.forEach(d => {
        live.add(d.id);
        const path = 'periods/' + d.id, r = COGS.unpack(d.data());
        if (this.waiting.has(path)) { // อัปโหลดก่อนข้อมูลเดิมจะโหลดเสร็จ: เก็บยอดขายที่เคยกรอกไว้
          const m = recs.get(d.id); if (m) { m.sale ??= r.sale; m.waste ??= r.waste; }
        } else if (!this.held(path)) recs.set(d.id, r);
      });
      if (!s.metadata.fromCache) {
        for (const id of [...recs.keys()]) if (!live.has(id) && !this.held('periods/' + id) && !this.waiting.has('periods/' + id)) recs.delete(id);
        gotP = true; check();
      }
      done();
    }, fail);
    use.doc('config/main').onSnapshot(s => {
      if (s.exists && !this.held('config/main') && !this.waiting.has('config/main')) { const d = s.data(); cfg = { targets: { ...d.targets }, groups: { ...d.groups } }; }
      if (!s.metadata.fromCache) { gotC = true; check(); }
      done();
    }, fail);
  },
};

/* ---------- อ่านไฟล์ ---------- */
function notice(t, bad) { const n = $('notice'); n.hidden = !t; n.className = bad ? 'bad' : ''; n.textContent = t || ''; }
async function readFiles(files) {
  if (!files.length) return;
  if (!window.XLSX) return notice('ตัวอ่าน Excel ยังโหลดไม่เสร็จ ตรวจอินเทอร์เน็ตแล้วลองอีกครั้ง', true);
  notice('กำลังอ่านไฟล์…');
  const got = [], bad = [];
  for (const f of files) {
    try {
      const wb = XLSX.read(await f.arrayBuffer(), { type: 'array', cellDates: false });
      const sheets = wb.SheetNames.map(name => ({ name, rows: XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: null }) }));
      const p = COGS.parseBook(sheets, f.name);
      got.push(...p.records);
      if (!p.records.length) {
        const m = p.errors.find(e => e.missing);
        bad.push(m ? `${f.name}: ขาดคอลัมน์ ${m.missing.join(', ')}` : `${f.name}: ไม่พบหัวตาราง "Item Group Name" ใช้ไฟล์ All Items Status by Cost Center`);
      }
    } catch { bad.push(`${f.name}: เปิดไฟล์ไม่ได้ ไฟล์อาจเสียหรือไม่ใช่ Excel`); }
  }
  for (const r of got) {
    const old = recs.get(r.id);
    if (old) { r.sale ??= old.sale; r.waste ??= old.waste; }
    recs.set(r.id, r); store.saveRec(r.id);
  }
  if (got.length) cur = [...got].sort(byDate)[0].id;
  const ok = got.length === 1 ? `อ่านแล้ว ${got[0].items.length} รายการ · ${span(got[0])}` : got.length ? `อ่านแล้ว ${got.length} รอบ เลือกดูได้จากช่องด้านบน` : '';
  notice([ok, ...bad].filter(Boolean).join('\n'), bad.length > 0);
  render();
  if (got.length === 1 && !rec().sale) $('sale').focus({ preventScroll: true });
}

/* ---------- แสดงผล ---------- */
function render() {
  if (!recs.has(cur)) cur = [...recs.values()].sort(byDate)[0]?.id ?? null;
  const r = rec(), on = !!r;
  $('empty').hidden = on; $('top').hidden = $('main').hidden = $('pickBox').hidden = !on;
  if (!on) { A = null; if (store.ready || store.local) $('loading').textContent = ''; return; }
  A = analyze(r);
  const all = [...recs.values()].sort(byDate), many = new Set(all.map(x => x.center)).size > 1;
  $('period').innerHTML = all.map(x => `<option value="${esc(x.id)}"${x.id === cur ? ' selected' : ''}>${esc(span(x) + (many ? ' · ' + x.center : ''))}</option>`).join('');
  hero(r); tops(); checks(); groups(); filters(); list(); compare(all.filter(x => x.center === r.center));
}

function hero(r) {
  const t = A.line.total, v = A.line.variance;
  $('where').textContent = [r.center, span(r), `${r.items.length} รายการ`].filter(Boolean).join(' · ');
  $('headline').textContent = t.pct == null ? `ต้นทุนรวม ${b0(t.baht)} บาท ใส่ยอดขายเพื่อดูเป็น %`
    : t.over ? `COG ${pc(t.pct)} เกินเป้า ${N2.format(t.pct - t.target)} จุด`
    : `COG ${pc(t.pct)} อยู่ในเป้า ${t.target}%`;
  $('lead').textContent = [
    t.over ? `ส่วนที่เกินคิดเป็นเงินราว ${b0(t.gapBaht)} บาท` : '',
    A.noRecipeB > 0 && v.baht > 0 && A.noRecipeB / v.baht > .25
      ? `Variance ${b0(v.baht)} บาท มาจาก Item ที่ไม่มีสูตรตัดสต๊อก ${b0(A.noRecipeB)} บาท${A.sale ? ` ถ้าไม่นับส่วนนี้ Variance เหลือ ${pc(A.recipeVarB / A.sale * 100)}` : ''}` : '',
  ].filter(Boolean).join(' · ');
  $('lines').innerHTML = `<div class="ln hd"><span>รายการ</span><span>บาท</span><span>% ยอดขาย</span><span>เทียบเป้า</span><span>เป้า</span><span>ส่วนต่าง (บาท)</span></div>` + A.lines.map(l => {
    const w = l.ratio == null ? 0 : Math.min(l.ratio / 2, 1) * 100;
    const gap = l.pct == null ? '–' : l.over ? `เกิน ${b0(l.gapBaht)}` : `เหลือ ${b0(-l.gapBaht)}`;
    return `<div class="ln ${l.key}"><span>${NAME[l.key]}</span><span class="bt">${b2(l.baht)}<span class="only"> บาท</span></span><b class="pc">${pc(l.pct)}</b>
      <span class="track${l.over ? ' over' : ''}" role="img" aria-label="${l.ratio == null ? 'ยังไม่มียอดขาย' : `${N2.format(l.ratio)} เท่าของเป้า`}"><i style="width:${w}%"></i></span>
      <span class="tg">${l.target}%</span><span class="gap ${l.pct == null ? '' : l.over ? 'over' : 'ok'}">${gap}<small>${l.ratio == null ? '' : `${N2.format(l.ratio)} เท่าของเป้า<span class="only"> ${l.target}%</span>`}</small></span></div>`;
  }).join('');
  const put = (el, v) => { if (document.activeElement !== el) el.value = v == null ? '' : N2.format(v); };
  put($('sale'), r.sale); put($('waste'), r.waste ?? A.wasteAuto);
  $('sale').classList.toggle('need', !A.sale);
  $('wasteNote').innerHTML = r.waste == null ? 'Waste นี้คำนวณจากไฟล์ (Usage Quantity × ราคา) พิมพ์ทับได้ถ้ามียอดจริงจากระบบ'
    : `จากไฟล์คำนวณได้ ${b2(A.wasteAuto)} <button type="button" id="wasteAuto">ใช้ยอดนี้</button>`;
  if (!$('targets').children.length) $('targets').innerHTML = Object.keys(COGS.TARGETS).map(k => `<label for="t-${k}">${NAME[k]}<input id="t-${k}" data-t="${k}" inputmode="decimal" autocomplete="off"></label>`).join('');
  document.querySelectorAll('[data-t]').forEach(e => { if (document.activeElement !== e) e.value = A.targets[e.dataset.t]; });
}

const useText = i => `ใช้จริง ${qty(i.actual)} · ตามสูตร ${qty(i.theo)} ${esc(i.unit.split('(')[0])}`;
function tops() {
  const pool = A.items.filter(i => i.inVar && Math.abs(i.varB) >= 1 && (scope === 'all' || !i.noRecipe));
  const over = pool.filter(i => i.varB > 0).sort((a, b) => b.varB - a.varB), under = pool.filter(i => i.varB < 0).sort((a, b) => a.varB - b.varB);
  const max = Math.max(1, ...pool.map(i => Math.abs(i.varB))), tot = a => a.reduce((t, i) => t + i.varB, 0);
  const col = (title, a, u) => `<div><h3><span>${title}</span><span class="${u ? 'u' : 'o'}">${b0(tot(a))} บาท</span></h3>${a.slice(0, 8).map(i =>
    `<div class="it"><span>${esc(i.item)}${i.noRecipe ? '<span class="tag">ไม่มีสูตร</span>' : ''}</span><b class="${u ? 'u' : 'o'}">${b0(i.varB)}</b><small>${useText(i)}</small><i class="${u ? 'u' : ''}" style="width:${Math.max(.6, Math.abs(i.varB) / max * 100)}%"></i></div>`).join('') || '<p class="none">ไม่มีรายการ</p>'}</div>`;
  $('tops').innerHTML = col('ใช้เกินสูตร', over) + col('ใช้ต่ำกว่าสูตร', under, true);
  $('varNote').textContent = scope === 'recipe' ? 'บาท = (ใช้จริง − ตามสูตร) × ราคา ไม่รวม Item ที่ไม่มีสูตร เพราะยอดทั้งก้อนจะกลายเป็น Variance' : 'บาท = (ใช้จริง − ตามสูตร) × ราคา รวม Item ที่ไม่มีสูตรด้วย';
  document.querySelectorAll('[data-scope]').forEach(b => b.setAttribute('aria-pressed', b.dataset.scope === scope));
}

const CHECKS = [
  ['newGroup', 'กลุ่มใหม่ที่ยังไม่ได้จัดประเภท', 'นับเป็นวัตถุดิบและรวมใน Variance ไว้ก่อน ตรวจประเภทในตารางกลุ่มสินค้าด้านล่าง', g => [g.group, b2(g.useB) + ' บาท']],
  ['fresh', 'Item ใหม่ที่ไม่เคยอยู่ในรอบก่อน', 'รวมในทุกยอดแล้ว ตรวจว่าราคาและสูตรถูกผูกครบ', i => [i.item, b2(i.useB) + ' บาท']],
  ['noRecipe', 'ใช้จริงแต่ไม่มีสูตรตัดสต๊อก (Theoretical = 0)', 'ต้นทุนทั้งก้อนกลายเป็น Variance ผูกสูตรในระบบก่อน แล้วค่อยไล่หาของที่หายจริง', i => [i.item, b2(i.varB) + ' บาท']],
  ['negative', 'ยอดใช้จริงติดลบ', 'นับปลายงวดได้มากกว่าของที่มี มักเกิดจากนับผิด หน่วยผิด หรือยังไม่คีย์รับของ', i => [i.item, `${qty(i.actual)} · ${b2(i.useB)} บาท`]],
  ['noUse', 'มียอดตามสูตรแต่ไม่มียอดใช้จริง', 'อาจยังไม่ได้นับ หรือสูตรผูกผิดรายการ', i => [i.item, `ตามสูตร ${q3(i.theo)}`]],
  ['noPrice', 'ราคาเป็น 0 แต่มีการใช้', 'ต้นทุนของรายการนี้หายไปจาก COG', i => [i.item, `ใช้ ${qty(i.actual)}`]],
  ['balance', 'ยอดคงเหลือไม่ลงตัว', 'เปิด + รับ + โอน + ผลิต − ใช้จริง ไม่เท่ากับยอดปิดในไฟล์', i => [i.item, `ปิด ${qty(i.close)}`]],
  ['varBad', 'Variance ในไฟล์ไม่เท่ากับ ใช้จริง − ตามสูตร', 'ใช้ตัวเลข Variance จากไฟล์ตามเดิม', i => [i.item, qty(i.vari)]],
  ['dup', 'ชื่อ Item ซ้ำในกลุ่มเดียวกัน', 'ทุกแถวถูกรวมในยอด ตรวจว่าไม่ได้นับซ้ำ', i => [i.item, b2(i.useB) + ' บาท']],
];
const opened = new Set(['newGroup']);
function checks() {
  const on = CHECKS.filter(c => A.checks[c[0]].length);
  $('checks').innerHTML = on.map(([k, t, d, f]) => {
    const a = A.checks[k], money = k === 'noRecipe' ? `${a.length} รายการ · ${b0(A.noRecipeB)} บาท` : `${a.length} ${k === 'newGroup' ? 'กลุ่ม' : 'รายการ'}`;
    return `<details data-c="${k}"${opened.has(k) ? ' open' : ''}><summary>${t}<span>${money}</span></summary><p>${d}</p><ul>${a.map(x => { const [n, v] = f(x); return `<li><span>${esc(n)}</span><b>${esc(v)}</b></li>`; }).join('')}</ul></details>`;
  }).join('') + (on.length ? '' : '<p class="ok">ไม่พบข้อมูลผิดปกติในรอบนี้</p>');
}

function groups() {
  const max = Math.max(1, ...A.groups.map(g => g.useB)), p = v => A.sale ? pc(v / A.sale * 100) : '–', T = A.line;
  $('groups').innerHTML = `<thead><tr><th class="l">กลุ่ม</th><th class="l">ประเภท</th><th>นับใน Variance</th><th>Item</th><th>ใช้จริง (บาท)</th><th>% ยอดขาย</th><th>ตามสูตร (บาท)</th><th>Variance (บาท)</th></tr></thead><tbody>${A.groups.map((g, i) => {
    const k = esc(g.group.toLowerCase());
    return `<tr><td class="l">${esc(g.group)}${g.isNew ? '<span class="tag">กลุ่มใหม่</span>' : ''}</td>
    <td class="l"><select id="gb${i}" data-g="${k}" aria-label="ประเภทของ ${esc(g.group)}"><option value="food"${g.bucket === 'food' ? ' selected' : ''}>Food</option><option value="paper"${g.bucket === 'paper' ? ' selected' : ''}>Paper</option></select></td>
    <td><input type="checkbox" id="gv${i}" data-gv="${k}"${g.inVar ? ' checked' : ''} aria-label="นับ ${esc(g.group)} ใน Variance"></td><td>${g.n}</td>
    <td><span class="cell"><span>${b2(g.useB)}</span><i style="width:${Math.max(0, g.useB) / max * 100}%"></i></span></td><td>${p(g.useB)}</td><td>${b2(g.theoB)}</td><td class="${g.inVar && Math.abs(g.varB) >= 1 ? g.varB > 0 ? 'o' : 'u' : 'none'}">${b2(g.varB)}</td></tr>`;
  }).join('')}</tbody><tfoot><tr><td class="l">รวม</td><td></td><td></td><td>${A.items.length}</td><td><span class="cell"><span>${b2(T.total.baht)}</span></span></td><td>${p(T.total.baht)}</td><td>${b2(A.items.reduce((t, i) => t + i.theoB, 0))}</td><td>${b2(T.variance.baht)}</td></tr></tfoot>`;
}

function filters() {
  const v = $('fg').value;
  $('fg').innerHTML = '<option value="">ทุกกลุ่ม</option>' + [...new Set(A.items.map(i => i.group))].map(g => `<option>${esc(g)}</option>`).join('');
  $('fg').value = v; if ($('fg').selectedIndex < 0) $('fg').value = '';
}
const COLS = [
  ['item', 'Item', 'nm l'], ['group', 'กลุ่ม', 'l g'], ['unit', 'หน่วย', 'l g'], ['price', 'ราคา'], ['open', 'Opening'], ['recv', 'Receipt'], ['trans', 'Transfer'], ['prod', 'Production'],
  ['actual', 'Actual'], ['theo', 'Theoretical'], ['usage', 'Usage'], ['close', 'Closing'], ['vari', 'Variance'], ['varB', 'Var. (บาท)', 'c'], ['theoB', 'Theo. (บาท)', 'c'], ['useB', 'Use (บาท)', 'c'],
];
const VIEW = { all: () => true, used: i => i.actual || i.theo, over: i => i.varB > 0, under: i => i.varB < 0, norecipe: i => i.noRecipe, fresh: i => i.fresh };
function list() {
  const q = $('q').value.trim().toLowerCase(), g = $('fg').value, f = VIEW[$('fv').value];
  const a = A.items.filter(i => (!q || i.item.toLowerCase().includes(q)) && (!g || i.group === g) && f(i));
  if (sort.k) a.sort((x, y) => (typeof x[sort.k] === 'string' ? x[sort.k].localeCompare(y[sort.k], 'th') : x[sort.k] - y[sort.k]) * sort.dir);
  $('count').textContent = `${a.length} จาก ${A.items.length} รายการ · ใช้จริง ${b2(a.reduce((t, i) => t + i.useB, 0))} บาท`;
  $('list').className = a.length <= 300 ? 'pin' : '';
  $('list').innerHTML = `<thead><tr>${COLS.map(([k, t, c]) => `<th class="${c || ''}" aria-sort="${sort.k === k ? sort.dir > 0 ? 'ascending' : 'descending' : 'none'}"><button type="button" data-k="${k}">${t}${sort.k === k ? sort.dir > 0 ? ' ↑' : ' ↓' : ''}</button></th>`).join('')}</tr></thead><tbody>${a.map(i => `<tr>${COLS.map(([k, , c]) => {
    if (k === 'item') return `<td class="nm l">${esc(i.item)}${i.fresh ? '<span class="tag">ใหม่</span>' : ''}</td>`;
    if (typeof i[k] === 'string') return `<td class="${c}">${esc(i[k])}</td>`;
    const money = k.length > 3 && k.endsWith('B') || k === 'useB', hot = k === 'varB' && Math.abs(i.varB) >= 1 ? i.varB > 0 ? ' o' : ' u' : '';
    return `<td class="${(c || '') + hot + (i[k] ? '' : ' none')}">${money ? b2(i[k]) : q3(i[k])}</td>`;
  }).join('')}</tr>`).join('') || `<tr><td class="l" colspan="${COLS.length}">ไม่พบรายการที่ตรงกับตัวกรอง</td></tr>`}</tbody>`;
}

function compare(all) {
  $('cmpNote').textContent = all.length > 1 ? 'กดชื่อรอบเพื่อเปิดดู รอบที่ช่วงวันที่ซ้อนกันนับแยกกัน'
    : 'มีรอบเดียว อัปโหลดไฟล์รอบอื่นเพิ่มได้ หรือดาวน์โหลด Google Sheet เดิมทั้งเล่มเป็น .xlsx แล้วลากมาวาง ระบบจะแยกทุกแท็บเป็นรอบ พร้อมดึง Sale และ Waste ให้';
  $('compare').innerHTML = `<thead><tr><th class="l">รอบ</th><th>Item</th><th>ยอดขาย</th><th>Food</th><th>Paper</th><th>COG รวม</th><th>Waste</th><th>Variance</th></tr></thead><tbody>${all.map(r => {
    const a = r.id === cur ? A : analyze(r), c = k => { const l = a.line[k]; return `<td class="${l.over ? 'o' : ''}">${l.pct == null ? b0(l.baht) + ' บาท' : pc(l.pct)}</td>`; };
    return `<tr class="${r.id === cur ? 'on' : ''}"><td class="l"><button type="button" data-open="${esc(r.id)}">${esc(span(r))}</button></td><td>${r.items.length}</td><td>${r.sale ? b2(r.sale) : 'ยังไม่ใส่'}</td>${['food', 'paper', 'total', 'waste', 'variance'].map(c).join('')}</tr>`;
  }).join('')}</tbody>`;
  $('xlsxAll').hidden = !downloads || all.length < 2;
}

/* ---------- การกดและพิมพ์ ---------- */
$('file').addEventListener('change', e => { const f = [...e.target.files]; e.target.value = ''; readFiles(f); });
let depth = 0;
const hasFile = e => [...e.dataTransfer?.types || []].includes('Files');
addEventListener('dragenter', e => { if (hasFile(e)) { depth++; $('over').hidden = false; } });
addEventListener('dragleave', e => { if (hasFile(e) && --depth <= 0) { depth = 0; $('over').hidden = true; } });
addEventListener('dragover', e => { if (hasFile(e)) e.preventDefault(); });
addEventListener('drop', e => { if (!hasFile(e)) return; e.preventDefault(); depth = 0; $('over').hidden = true; readFiles([...e.dataTransfer.files]); });

function open(id) { cur = id; notice(''); document.activeElement?.blur?.(); render(); }
$('period').addEventListener('change', e => open(e.target.value));
$('compare').addEventListener('click', e => { const b = e.target.closest('[data-open]'); if (b) { open(b.dataset.open); scrollTo({ top: 0 }); } });

$('inputs').addEventListener('submit', e => e.preventDefault());
$('inputs').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('input')) { e.preventDefault(); e.target.blur(); } });
const timers = {};
const later = (path, fn) => { store.typing.add(path); clearTimeout(timers[path]); timers[path] = setTimeout(() => { fn(); store.typing.delete(path); }, 700); };
$('inputs').addEventListener('input', e => {
  const el = e.target, raw = el.value.trim(), v = COGS.num(raw);
  if (el.id === 'sale' || el.id === 'waste') {
    const r = rec(); r[el.id] = raw === '' ? null : v; if (el.id === 'sale' && !(v > 0)) r.sale = null;
    const id = r.id; later('periods/' + id, () => store.saveRec(id));
  } else if (el.dataset.t) {
    if (raw === '' || !(v >= 0)) delete cfg.targets[el.dataset.t]; else cfg.targets[el.dataset.t] = v;
    later('config/main', () => store.saveCfg());
  } else return;
  render();
});
$('inputs').addEventListener('focusout', () => setTimeout(() => A && hero(rec())));
$('inputs').addEventListener('click', e => { if (e.target.id === 'wasteAuto') { rec().waste = null; store.saveRec(cur); render(); } });

$('groups').addEventListener('change', e => {
  const k = e.target.dataset.g ?? e.target.dataset.gv, tr = e.target.closest('tr'); if (k == null) return;
  cfg.groups[k] = { bucket: tr.querySelector('select').value, inVar: tr.querySelector('input').checked };
  store.saveCfg(); const id = e.target.id; render(); $(id)?.focus({ preventScroll: true });
});
document.querySelector('.seg').addEventListener('click', e => { if (e.target.dataset.scope) { scope = e.target.dataset.scope; tops(); } });
$('checks').addEventListener('toggle', e => { const c = e.target.dataset.c; if (c) opened[e.target.open ? 'add' : 'delete'](c); }, true);
$('q').addEventListener('input', list); $('fg').addEventListener('change', list); $('fv').addEventListener('change', list);
$('list').addEventListener('click', e => {
  const k = e.target.closest('[data-k]')?.dataset.k; if (!k) return;
  const first = ['item', 'group', 'unit'].includes(k) ? 1 : -1;
  sort = sort.k !== k ? { k, dir: first } : sort.dir === first ? { k, dir: -first } : { k: null, dir: 1 };
  list(); document.querySelector(`#list [data-k=${k}]`).focus({ preventScroll: true });
});

const flash = (b, t) => { const o = b.dataset.o ??= b.textContent; b.textContent = t; clearTimeout(b._t); b._t = setTimeout(() => b.textContent = o, 2200); };
$('copy').addEventListener('click', async e => {
  const r = rec(), b = e.currentTarget;
  const over = A.items.filter(i => i.inVar && !i.noRecipe && i.varB > 0).sort((x, y) => y.varB - x.varB).slice(0, 5);
  const t = [`COGS ${r.center} ${span(r)}`, `Sale ${A.sale ? b2(A.sale) : 'ยังไม่ใส่'}`,
    ...A.lines.map(l => `${NAME[l.key]}: ${b2(l.baht)}${l.pct == null ? '' : ` = ${pc(l.pct)} (เป้า ${l.target}%)${l.over ? ' เกินเป้า' : ''}`}`),
    ...(over.length ? ['', 'ใช้เกินสูตรมากสุด', ...over.map((i, n) => `${n + 1}. ${i.item} +${b0(i.varB)} บาท`)] : [])].join('\n');
  try { await navigator.clipboard.writeText(t); flash(b, 'คัดลอกแล้ว'); } catch { flash(b, 'คัดลอกไม่ได้'); }
});

let excel;
const loadExcel = () => excel ??= new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/exceljs.min.js'; s.onload = () => ok(window.ExcelJS); s.onerror = () => { excel = null; no(); }; document.head.append(s); });
async function save(b, rs, name) {
  flash(b, 'กำลังสร้างไฟล์…');
  try {
    const data = await COGS_XLSX.build(await loadExcel(), rs.map(r => ({ rec: r, a: analyze(r) })));
    await downloads.save({ filename: name, data: new Blob([data]) }); flash(b, 'ดาวน์โหลดแล้ว');
  } catch (e) { flash(b, e?.code === 'declined' ? 'ยกเลิกแล้ว' : 'ดาวน์โหลดไม่สำเร็จ'); }
}
$('xlsx').addEventListener('click', e => { const r = rec(); save(e.currentTarget, [r], `COGS_${r.start ? r.start + '_' + r.end : 'report'}.xlsx`); });
$('xlsxAll').addEventListener('click', e => save(e.currentTarget, [...recs.values()].filter(r => r.center === rec().center).sort(byDate), 'COGS_ทุกรอบ.xlsx'));

let sure = 0;
$('del').addEventListener('click', e => {
  const b = e.currentTarget;
  if (Date.now() > sure) { sure = Date.now() + 4000; b.textContent = `กดอีกครั้งเพื่อลบ ${span(rec())}`; setTimeout(() => { if (Date.now() >= sure) b.textContent = 'ลบรอบที่เปิดอยู่'; }, 4100); return; }
  sure = 0; b.textContent = 'ลบรอบที่เปิดอยู่';
  const id = cur; clearTimeout(timers['periods/' + id]); store.typing.delete('periods/' + id); recs.delete(id); store.saveRec(id); render(); scrollTo({ top: 0 });
});
addEventListener('claude:export', e => A && e.detail.setRows('#list', A.items.map(i => Object.fromEntries(COLS.map(([k, t]) => [t, i[k]])))));

const boot = d => {
  if (d?.cur) cur = d.cur; if (d?.scope) scope = d.scope; if (d?.sort) sort = d.sort;
  if (d?.q) $('q').value = d.q; if (d?.fv) $('fv').value = d.fv;
  store.start(() => { const f = document.activeElement?.id; render(); if (f && document.activeElement?.id !== f) $(f)?.focus({ preventScroll: true }); });
  // นอก Claude ใช้การดาวน์โหลดของเบราว์เซอร์ตามปกติ
  const plain = { save: async ({ filename, data }) => { const a = document.createElement('a'); a.href = URL.createObjectURL(data); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000); } };
  (window.claude?.use ? window.claude.use('downloads') : Promise.resolve(plain)).then(x => { downloads = x; $('xlsx').hidden = !x; if (A) compare([...recs.values()].filter(r => r.center === rec().center).sort(byDate)); }).catch(() => {});
};
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ cur, scope, sort, q: $('q').value, fv: $('fv').value }));
if (hot?.ready) hot.ready(boot); else boot(hot?.data);
}
