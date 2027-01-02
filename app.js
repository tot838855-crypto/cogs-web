{
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const nf = d => new Intl.NumberFormat('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const N0 = nf(0), N2 = nf(2), N3 = nf(3);
const sign = s => s.replace(/^-(?=[0.,]*$)/, '').replace('-', '−');
const b0 = v => sign(N0.format(v)), b2 = v => sign(N2.format(v)), q3 = v => sign(N3.format(v));
const qty = v => sign(new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(v));
const pc = v => v == null ? '–' : sign(N2.format(v)) + '%';
const glide = () => matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth';
const MON = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const SUB = { food: ['Food', 'วัตถุดิบ'], paper: ['Paper', 'บรรจุภัณฑ์'], total: ['COG รวม', 'Food + Paper'], waste: ['Waste', 'ของเสีย'], variance: ['Variance', 'ต่างจากระบบตัด'] };
const NAME = { food: 'Food (วัตถุดิบ)', paper: 'Paper (บรรจุภัณฑ์)', total: 'COG รวม', waste: 'Waste (ของเสีย)', variance: 'Variance' };

const recs = new Map();
let cfg = { targets: {}, groups: {}, items: {} };
let cur = null, rankN = 10, scope = 'recipe', sort = { k: null, dir: 1 }, A = null, downloads = null;

function span(r) {
  if (!r.start) return r.source || 'ไม่ระบุวันที่';
  const [a, b] = [r.start, r.end].map(d => d.split('-').map(Number));
  const y = a[0] === b[0] ? '' : ' ' + a[0], m = a[1] === b[1] && !y ? '' : ' ' + MON[a[1] - 1];
  return r.start === r.end ? `${b[2]} ${MON[b[1] - 1]} ${b[0]}` : `${a[2]}${m}${y}–${b[2]} ${MON[b[1] - 1]} ${b[0]}`;
}
const byDate = (a, b) => (b.end || '').localeCompare(a.end || '') || (a.start || '').localeCompare(b.start || '') || a.center.localeCompare(b.center);
const rec = () => recs.get(cur);
// "Item ใหม่" = ไม่เคยอยู่ในรอบอื่นของสาขาเดียวกันที่จบก่อนรอบนี้
const mates = r => [...recs.values()].filter(o => o.id !== r.id && o.center === r.center);
const analyze = (r, olds = mates(r)) => Object.assign(COGS.analyze(r, cfg, mates(r).filter(o => (o.end || '') < (r.end || '')), olds), { draft: isDraft() });

/* ---------- ค่ากลางของทุกสาขา ---------- */
// กด "เสร็จ" แล้วค่าไปอยู่ที่เก็บกลาง ทุกเครื่องโหลดจากที่เดียวกัน ค่าที่ยังส่งไม่ได้เป็นฉบับร่างและมีป้ายบอก
const KEPT = 'cogs-web:shared', SPOT = window.claude ? null : SHARE.place(location.hostname, location.pathname);
let shared = null, vault = null, sharedAt = 0, sharedTs = '', sharedBad = false; // shared null = ยังไม่รู้ค่ากลาง, vault = กุญแจที่เข้ารหัสไว้
let packed = null, book = null; // รายชื่อ Item ของทุกร้าน: packed = เข้ารหัสอยู่, book = เปิดแล้ว (เฉพาะตอนปลดล็อก)
const clone = x => JSON.parse(JSON.stringify(x));
function tidy(x) { // เหลือเฉพาะค่าที่ใช้ได้และต่างจากค่าตั้งต้น เรียงชื่อเสมอ จึงเทียบกันตรง ๆ ได้
  const all = (m, keep) => Object.fromEntries(Object.entries(m || {}).map(([k, v]) => { const o = {}; if (['food', 'paper', 'none'].includes(v?.bucket)) o.bucket = v.bucket; if (typeof v?.inVar === 'boolean') o.inVar = v.inVar; return [COGS.itemKey(k), o]; })
    .filter(([k, v]) => Object.keys(v).length && keep(k, v)).sort(([a], [b]) => a < b ? -1 : 1));
  return { groups: all(x?.groups, (k, v) => { const d = COGS.rule(k, {}); return d.isNew || ('bucket' in v && v.bucket !== d.bucket) || ('inVar' in v && v.inVar !== d.inVar); }), items: all(x?.items, () => true) };
}
const sameAs = x => JSON.stringify(tidy(x));
const isDraft = () => !!shared && sameAs(cfg) !== sameAs(shared);
// คืนค่า true ถ้าตัวเลขของเครื่องนี้เปลี่ยน
function adopt(x) {
  shared = tidy(x); sharedBad = false; const k = sameAs(shared); if (cfg.base === k) return false;
  const moved = sameAs(cfg) !== k, own = moved && cfg.base === undefined;
  if (own) try { localStorage.setItem('cogs-web:own-before', JSON.stringify({ groups: cfg.groups, items: cfg.items })); } catch {} // ค่าที่เครื่องนี้เคยปรับเอง เก็บสำเนาไว้
  cfg.base = k; cfg.groups = clone(shared.groups); cfg.items = clone(shared.items); store.saveCfg();
  if (moved && recs.size) notice('ใช้ค่ากลางล่าสุดของทุกสาขาแล้ว ค่าที่ปรับไว้ในเครื่องนี้ถูกแทนที่');
  return moved;
}
const sharedKept = () => { try { return JSON.parse(localStorage.getItem(KEPT) || 'null'); } catch { return null; } };
// รับค่ากลางที่อ่านหรือเขียนได้ ข้ามถ้าเก่ากว่าที่มีอยู่
function take(x) {
  if (x.at && x.at < sharedTs) return false;
  sharedTs = x.at || sharedTs; vault = x.key || null; packed = x.list || packed; const first = !shared || sharedBad, was = isDraft();
  try { localStorage.setItem(KEPT, JSON.stringify({ groups: x.groups, items: x.items, key: x.key, list: packed, at: x.at })); } catch {}
  const moved = adopt(x); return moved || first || was !== isDraft();
}
async function loadShared() {
  if (!SPOT || $('adj').open || free) return; sharedAt = Date.now();
  try { const x = await SHARE.read(SPOT); if ($('adj').open || free) { sharedAt = 0; return; } if (take(x)) render(); }
  catch { if (!sharedBad) { sharedBad = true; render(); } }
}
const recheck = ms => { if (!document.hidden && Date.now() - sharedAt > ms) loadShared(); };
addEventListener('visibilitychange', () => recheck(30e3)); setInterval(() => recheck(280e3), 60e3);
// รวมชื่อ Item จากทุกไฟล์ในเครื่องนี้เข้าไปในรายชื่อ คืนจำนวนที่ยังไม่เคยมี
const addLocal = b => { let n = 0; for (const r of recs.values()) for (const i of r.items) if (SHARE.note(b, COGS.itemKey(i.item), i.item, i.group, [r.center])) n++; return n; };
const openList = async x => { try { return SHARE.bookRead(await SHARE.unseal(x, secret), COGS.itemKey); } catch { return new Map(); } };
// ส่งค่าที่แก้ให้ทุกสาขา: อ่านค่าล่าสุดก่อน แล้วใส่เฉพาะที่เครื่องนี้แก้ พร้อมชื่อ Item ที่ยังไม่มีในรายชื่อรวม
async function publish() {
  const pass = secret, token = await SHARE.unseal(vault, pass), now = await SHARE.read(SPOT, token), t = tidy(now), all = now.list ? await openList(now.list) : new Map(), had = SHARE.bookText(all);
  for (const [k, e] of book || (packed ? await openList(packed) : [])) SHARE.note(all, k, e.item, e.group, e.at);
  addLocal(all); const words = SHARE.bookText(all), x = { ...tidy(SHARE.merge(shared, tidy(cfg), t)), key: now.key, list: now.list };
  if (words !== had) { x.list = await SHARE.seal(words, pass, now.key); if (SHARE.text(x).length > 6e4) x.list = now.list; }
  else if (!isDraft()) return take(now);
  take(await SHARE.write(SPOT, token, x)); book = all;
}
const WHY = { key: 'กุญแจใช้ไม่ได้แล้ว ต้องใส่กุญแจใหม่', busy: 'ระบบไม่ว่าง รอสักครู่แล้วกดเสร็จอีกครั้ง', broken: 'ที่เก็บค่ากลางเสียหาย แจ้งผู้ดูแลเว็บ', offline: 'ส่งไม่สำเร็จ ตรวจอินเทอร์เน็ตแล้วกดเสร็จอีกครั้ง' };

/* ---------- ที่เก็บข้อมูล: db ของหน้านี้ หรือเบราว์เซอร์ถ้าใช้ db ไม่ได้ ---------- */
const store = {
  db: null, local: false, ready: false, waiting: new Map(), chain: new Map(), dirty: new Set(), typing: new Set(),
  held(p) { return this.dirty.has(p) || this.typing.has(p); },
  say(t) { $('saved').textContent = t; },
  readLocal() {
    try { const d = JSON.parse(localStorage.getItem('cogs-web:v1') || 'null'); if (d) { d.recs.forEach(r => recs.set(r.id, COGS.unpack(r))); cfg = { targets: {}, groups: {}, items: {}, ...d.cfg }; } } catch {}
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
    if (!use) { this.local = this.ready = true; const mine = new Map(recs); this.readLocal(); mine.forEach((r, k) => recs.set(k, r)); if (mine.size) this.writeLocal(); const kept = SPOT && sharedKept(); if (kept) take(kept); return done(); }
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
      if (s.exists && !this.held('config/main') && !this.waiting.has('config/main')) { const d = s.data(); cfg = { base: d.base, targets: { ...d.targets }, groups: { ...d.groups }, items: { ...d.items } }; }
      if (!s.metadata.fromCache) { gotC = true; check(); }
      done();
    }, fail);
  },
};

/* ---------- อ่านไฟล์ ---------- */
function notice(t, bad) { const n = $('notice'); n.hidden = !t; n.classList.toggle('bad', !!bad); n.textContent = t || ''; }
async function readFiles(files) {
  if (!files.length) return;
  if (!window.XLSX) return notice('ตัวอ่าน Excel ยังโหลดไม่เสร็จ ตรวจอินเทอร์เน็ตแล้วลองอีกครั้ง', true);
  notice('กำลังอ่านไฟล์…');
  const got = [], bad = [], sold = [];
  for (const f of files) {
    try {
      const wb = XLSX.read(await f.arrayBuffer(), { type: 'array', cellDates: false });
      const sheets = wb.SheetNames.map(name => ({ name, rows: XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: null }) }));
      const p = COGS.parseBook(sheets, f.name);
      got.push(...p.records);
      const c = p.records.length ? null : sheets.map(x => COGS.parseCount(x.rows)).find(Boolean);
      const mx = p.records.length || c ? [] : sheets.map(x => COGS.parseMix(x.rows, sheets.length > 1 ? `${f.name} › ${x.name}` : f.name)).filter(Boolean);
      if (c) pending = { count: c, file: f.name, at: Date.now() };
      else if (mx.length) sold.push(...mx);
      else if (!p.records.length) {
        const m = p.errors.find(e => e.missing);
        bad.push(m ? `${f.name}: ขาดคอลัมน์ ${m.missing.join(', ')}` : `${f.name}: ไม่พบหัวตาราง "Item Group Name" ใช้ไฟล์ All Items Status by Cost Center ไฟล์นับสต็อก InventoryDetails หรือรายงานขายที่มีหัวตาราง Name กับ Quantity Sold`);
      }
    } catch { bad.push(`${f.name}: เปิดไฟล์ไม่ได้ ไฟล์อาจเสียหรือไม่ใช่ Excel`); }
  }
  const live = !!pending || /^#(plan|order)$/.test(location.hash);
  for (const r of got) {
    const cut = clip(r, live ? closeDay() : dataDay()), p = plans[r.id];
    if (cut && !live) keepBase(r.id); else if (p?.base) { delete p.base; savePlans(); }
    const old = recs.get(r.id);
    if (old) for (const k of ['sale', 'waste']) if (r[k] == null) { r[k] = old[k]; if (old.auto?.[k]) (r.auto ??= {})[k] = 1; }
    if (old?.tk && !r.tk) r.tk = old.tk;
    recs.set(r.id, r); store.saveRec(r.id); upAt.set(r.id, Date.now());
  }
  // เพิ่มรายงานวันก่อนไว้หักให้เหลือวันเดียว: หน้า COG ล่วงหน้ายังอยู่ที่วันเดิม
  const top = [...got].sort(byDate)[0], stay = location.hash === '#plan' && !pending && pairOf(rec()) && top?.center === rec().center && top.end < rec().end;
  if (top && !stay) cur = top.id;
  for (const m of sold) { if (mixes[m.id]?.week) m.week = mixes[m.id].week; mixes[m.id] = m; weeks.delete(m.id); }
  if (sold.length) { mixCur = [...sold].sort(byDate)[0].id; saveMix(); }
  const cnt = pending;
  if (cnt && location.hash === '#order' && orderBase()) cur = orderBase().id;
  const ok = got.length === 1 ? `อ่านแล้ว ${got[0].items.length} รายการ · ${span(got[0])}${got[0].till ? `\nไฟล์เลือกช่วงไว้ถึง ${short(got[0].till)} เว็บคิดถึงวันล่าสุดให้` : ''}` : got.length ? `อ่านแล้ว ${got.length} รอบ เลือกดูได้จากช่องด้านบน` : '';
  attach(got);
  if (cnt) {
    if (!rec()) bad.push(`ได้ไฟล์ Closing ${cnt.count.length} รายการแล้ว วางรายงาน All Items Status วันที่ 1 ถึงวันนี้เพิ่มอีกไฟล์`);
    else {
      const names = new Set(rec().items.map(i => i.item)), hit = cnt.count.filter(c => names.has(c.item)).length;
      if (hit < cnt.count.length / 2) bad.push(`ไฟล์ Closing มีชื่อ Item ตรงกับรอบ ${span(rec())} แค่ ${hit} จาก ${cnt.count.length} รายการ อาจเป็นไฟล์ของสาขาอื่น`);
    }
    if (!/^#(plan|order)$/.test(location.hash)) location.hash = '#plan';
  } else if (sold.length && !got.length) location.hash = '#mix';
  else if (got.length && /^#(mix|files)$/.test(location.hash)) location.hash = '';
  const pr = pairOf(rec()), wt = waitOf(rec()), okC = !cnt || !rec() ? '' : pr && pr.at === cnt.at ? `อ่านไฟล์ Closing แล้ว ${cnt.count.length} รายการ · คู่กับ All Items ${span(rec())}`
    : wt ? `อ่านไฟล์ Closing แล้ว ${cnt.count.length} รายการ · นับ ${one(wt.date)} ${location.hash === '#order' ? 'ถ้าเป็นวันอื่น แก้วันที่ได้ด้านล่าง' : `อัปโหลด All Items ที่ถึงวันที่ ${short(wt.date)} เพิ่มอีกไฟล์`}` : '';
  const okM = sold.length ? `อ่านรายงานขายแล้ว · ${sold.map(span).join(', ')}` : '';
  notice([ok, okC, okM, ...bad].filter(Boolean).join('\n'), bad.length > 0);
  render();
  if (location.hash === '#order' || !matchMedia('(hover:hover) and (pointer:fine)').matches) return; // จอสัมผัส: คีย์บอร์ดจะเด้งบังผล
  if (cnt && rec()) { if (pr && !pr.sale && !link) $('pSale').focus({ preventScroll: true }); }
  else if (got.length === 1 && !rec().sale && !link && !$('top').hidden) $('sale').focus({ preventScroll: true });
}

/* ---------- แสดงผล ---------- */
// ver เปลี่ยนทุกครั้งที่ข้อมูลเปลี่ยน แท็บที่วาดไว้แล้วและข้อมูลยังเหมือนเดิม แค่เปิดกลับมา ไม่วาดซ้ำ
let ver = 0; const drawn = {};
const marks = () => { const h = location.hash, on = { '#plan': 'tab2', '#mix': 'tab3', '#files': 'tab4', '#order': 'tab5' }[h] || 'tab1'; for (const id of ['tab1', 'tab2', 'tab3', 'tab4', 'tab5']) id === on ? $(id).setAttribute('aria-current', 'page') : $(id).removeAttribute('aria-current'); };
// ให้ปุ่มเริ่มเด้งก่อนหนึ่งเฟรม แล้วค่อยทำงานหนัก
const soon = f => { let ran = 0; const go = () => ran++ || f(); requestAnimationFrame(() => setTimeout(go)); setTimeout(go, 120); };
// กดปุ่มในแถบเลือก: ย้ายแผ่นที่เลือกทันที แล้วค่อยวาดตาราง
const pick = (b, work) => { for (const x of b.parentNode.children) x.setAttribute('aria-pressed', x === b); soon(work); };
function render(same) {
  if (same !== true) ver++;
  trim(); if (!recs.has(cur)) cur = [...recs.values()].sort(byDate)[0]?.id ?? null;
  attach();
  const files = location.hash === '#files'; $('fmain').hidden = !files; document.body.classList.toggle('atFiles', files);
  if (files) { for (const id of ['empty', 'foot', 'pickBox', 'top', 'main', 'mmain', 'omain', 'ptop', 'pmain']) $(id).hidden = true; document.body.classList.remove('blank'); marks(); return shelfPage(); }
  const mix = location.hash === '#mix', m = mix ? mixRec() : null, order = location.hash === '#order';
  const r = rec(), on = !!r, plan = location.hash === '#plan', p = plan && on ? pairOf(r) : null, show = mix ? !!m : plan ? !!p : on;
  $('empty').hidden = show; $('foot').hidden = !show; $('pickBox').hidden = mix ? !m : !on;
  $('mmain').hidden = !m; $('omain').hidden = !(order && on); $('top').hidden = $('main').hidden = plan || mix || order || !on; $('ptop').hidden = $('pmain').hidden = !p;
  document.body.classList.toggle('blank', !show); emptyText(plan, r, mix, order);
  marks();
  document.querySelectorAll('.keep').forEach(e => e.hidden = !store.local);
  $('footT').textContent = order ? 'ยอดที่พิมพ์และรายการที่สั่งแล้วเก็บอยู่ในเบราว์เซอร์นี้เท่านั้น ใช้เครื่องเดิมทุกครั้งที่สั่งของ' : mix ? 'รายงานขายเก็บอยู่ในเบราว์เซอร์นี้เท่านั้น เปิดในเครื่องอื่นให้อัปโหลดไฟล์เดิมอีกครั้ง' : 'ไฟล์และยอดขายเก็บอยู่ในเบราว์เซอร์นี้เท่านั้น ถ้าจะย้ายเครื่อง ให้ดาวน์โหลด Excel แล้วอัปโหลดในเครื่องใหม่';
  if (mix) { if (m || store.ready || store.local) $('loading').textContent = ''; if (m) mixPage(m); return; }
  if (!on) { A = null; if (store.ready || store.local) $('loading').textContent = ''; return; }
  syncSheet(r, p);
  if (drawn.a !== ver) { A = analyze(r); drawn.a = ver; }
  const all = [...recs.values()].sort(byDate), many = new Set(all.map(x => x.center)).size > 1;
  $('period').innerHTML = all.map(x => `<option value="${esc(x.id)}"${x.id === cur ? ' selected' : ''}>${esc(span(x) + (many ? ' · ' + x.center : ''))}</option>`).join('');
  if (order) { $('loading').textContent = ''; return orderPage(); }
  if (plan) { $('loading').textContent = ''; if (p && drawn.plan !== ver) { planPage(r, p); drawn.plan = ver; } return; }
  const rounds = JSON.stringify(orders[r.center]?.rounds ?? {}); // แก้รอบส่งในแท็บสั่งของแล้ว Lead Time เปลี่ยนตาม
  if (drawn.main === ver) { if (drawn.rounds !== rounds) { drawn.rounds = rounds; list(); } return; }
  drawn.main = ver; drawn.rounds = rounds;
  if ($('adj').open) { adjWas = COGS.analyze(r, { ...cfg, ...before() }); adjSum(); }
  hero(r); summary(r); month(r); tops(); checks(); groups(); filters(); list(); compare(all.filter(x => x.center === r.center));
}

function hero(r) {
  const t = A.line.total, v = A.line.variance;
  $('where').textContent = [r.center, span(r), `${r.items.length} รายการ`, ownText(A)].filter(Boolean).join(' · ');
  $('headline').innerHTML = (t.pct == null ? [`ต้นทุนรวม ${b0(t.baht)} บาท`, 'ใส่ยอดขายเพื่อดูเป็น %']
    : [`COG ${pc(t.pct)}`, t.over ? `เกินเป้า ${N2.format(t.pct - t.target)} จุด` : `อยู่ในเป้า ${t.target}%`]).map(x => `<span class="nb">${x}</span>`).join(' ');
  $('lead').textContent = [
    t.over ? `ส่วนที่เกินคิดเป็นเงินราว ${b0(t.gapBaht)} บาท` : '',
    A.noRecipeB > 0 && v.baht > 0 && A.noRecipeB / v.baht > .25
      ? `Variance ${b0(v.baht)} บาท มาจาก Item ที่ไม่ตัดสต็อก ${b0(A.noRecipeB)} บาท${A.sale ? ` ถ้าไม่นับส่วนนี้ Variance เหลือ ${pc(A.recipeVarB / A.sale * 100)}` : ''}` : '',
  ].filter(Boolean).join(' · ');
  plate($('plate'), A.line); $('lines').innerHTML = linesHTML(A.lines);
  const put = (el, v) => { if (document.activeElement !== el) el.value = v == null ? '' : N2.format(v); };
  put($('sale'), r.sale); put($('waste'), r.waste ?? A.wasteAuto);
  $('sale').classList.toggle('need', !A.sale);
  const file = Math.round(A.wasteAuto * 100) / 100;
  $('wasteNote').innerHTML = [...sheetNote(r, sheetOf(r)), r.waste == null ? 'Waste นี้คำนวณจากไฟล์ (Usage Quantity × ราคา) พิมพ์ทับได้ถ้ามียอดจริงจากระบบ'
    : r.waste === file ? '' : `Waste จากไฟล์คำนวณได้ ${b2(file)} <button type="button" id="wasteAuto">ใช้ยอดนี้</button>`].filter(Boolean).map(x => `<span>${x}</span>`).join('');
  sheetForm();
  if (!$('targets').children.length) $('targets').innerHTML = Object.keys(COGS.TARGETS).map(k => `<label for="t-${k}">${NAME[k]}<input id="t-${k}" data-t="${k}" inputmode="decimal" autocomplete="off"></label>`).join('');
  document.querySelectorAll('[data-t]').forEach(e => { if (document.activeElement !== e) e.value = A.targets[e.dataset.t]; });
}

// จาน = ยอดขาย 100% ส่วนที่ระบายสีคือต้นทุน ขีดคือเป้า COG
function plate(svg, { food: f, paper: p, total: t }) {
  const q = c => svg.querySelector('.' + c), cut = v => Math.min(100, Math.max(0, v || 0));
  const a = cut(f.pct), b = cut(a + cut(p.pct)) - a, set = (c, from, len) => { const s = q(c).style; s.strokeDasharray = `${len} ${100 - len}`; s.strokeDashoffset = -from; s.opacity = len ? 1 : 0; };
  set('aFood', 0, a); set('aPaper', a, b);
  q('tick').setAttribute('transform', `rotate(${cut(t.target) * 3.6})`);
  q('tickT').textContent = `เป้า ${t.target}%`;
  q('plPct').textContent = t.pct == null ? '–' : pc(t.pct); q('plPct').setAttribute('class', 'plPct' + (t.pct == null ? '' : t.over ? ' over' : ' ok'));
  q('plSplit').style.display = t.pct == null ? 'none' : ''; q('plF').textContent = 'Food ' + sign(N0.format(f.pct || 0)) + '%'; q('plP').textContent = 'Paper ' + sign(N0.format(p.pct || 0)) + '%';
  svg.setAttribute('aria-label', t.pct == null ? 'ยังไม่มียอดขาย จึงยังไม่มีสัดส่วนต้นทุน' : `ต้นทุน ${pc(t.pct)} ของยอดขาย เป้า ${t.target}%`);
}

// แต่ละแถบมีสเกลของตัวเอง ขีดคือเป้า จึงไม่มีแถบไหนล้นหรือถูกตัด
const linesHTML = lines => lines.map(l => {
  const max = Math.max(l.target, l.pct || 0) * 1.15 || 1, w = l.pct == null ? 0 : Math.max(0, l.pct) / max * 100;
  const gap = l.pct == null ? '' : l.over ? `เกิน ${b0(l.gapBaht)} บาท` : `เหลือ ${b0(-l.gapBaht)} บาท`;
  return `<div class="ln ${l.key}"><h2>${SUB[l.key][0]} <small>${SUB[l.key][1]}</small></h2><b class="pc">${pc(l.pct)}</b><span class="bt">${l.baht == null ? 'ยังไม่ใส่' : `${b2(l.baht)} บาท`}</span>
    <span class="track${l.over ? ' over' : ''}" role="img" aria-label="${l.ratio == null ? 'ยังไม่มียอดขาย' : `${N2.format(l.ratio)} เท่าของเป้า`}"><i style="width:${w}%"></i><u style="left:${l.target / max * 100}%"></u></span>
    <span class="gap ${l.pct == null ? '' : l.over ? 'over' : 'ok'}"><span>เป้า ${l.target}%</span><span>${gap}</span></span></div>`;
}).join('');

// ตารางหน้าตาเดียวกับช่องสรุปใน Google Sheet ชื่อแถวตรงกับไฟล์ Excel ที่ดาวน์โหลด
const ROW = { food: 'Cog (Food)', paper: 'Paper', total: 'Cog', waste: 'Waste', variance: 'Variance' };
const mark = l => l.pct == null ? '' : l.over ? 'over' : 'ok', saleL = r => A.sale && r.auto?.to && r.auto.sale ? `Sale ถึง ${short(r.auto.to)}` : 'Sale';
function summary(r) {
  $('sumNote').textContent = [r.center, span(r), ownText(A)].filter(Boolean).join(' · ');
  $('sumSale').textContent = A.sale ? b2(A.sale) : 'ยังไม่ใส่'; $('sumSaleL').textContent = saleL(r);
  $('sum').innerHTML = `<thead><tr><th><span class="sr">รายการ</span></th><th scope="col">Actual Baht</th><th scope="col">Actual%</th><th scope="col">Target</th></tr></thead><tbody>${A.lines.map(l =>
    `<tr class="${l.key}"><th scope="row">${ROW[l.key]}</th><td>${b2(l.baht)}</td><td><span class="${mark(l)}">${pc(l.pct)}</span></td><td>${l.target}%</td></tr>`).join('')}</tbody>`;
}

/* ---------- สรุปเดือนและค่าแรง (COL) ---------- */
// staff['ร้าน|2026-12'] = {full, part, fullB, partB, all, fullR, partR} เก็บแยกร้านแยกเดือนในเบราว์เซอร์นี้
const MONTHS = ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'];
let staff = {};
try { staff = JSON.parse(localStorage.getItem('cogs-web:staff') || '{}') || {}; } catch {}
const staffKey = r => r.center + '|' + r.end.slice(0, 7), cash = v => v % 1 ? b2(v) : b0(v);
const days2 = r => { const [a, b] = [r.start, r.end].map(d => d.split('-').map(Number)); return `${a[2]} ${MON[a[1] - 1]}${a[0] === b[0] ? '' : ' ' + a[0]} – ${b[2]} ${MON[b[1] - 1]}`; };
// ค่าแรงต่อคนที่แก้ไว้ใช้ตั้งแต่เดือนนั้นไป เดือนก่อนหน้าไม่เปลี่ยนตาม ไม่เคยแก้ = ค่าตั้งต้น
function payOf(r, own = true) {
  const at = staffKey(r), pay = { ...COGS.PAY };
  for (const id of Object.keys(staff).sort()) if (id.slice(0, -7) === r.center + '|' && (id < at || own && id === at)) for (const k in pay) pay[k] = staff[id][k + 'R'] ?? pay[k];
  return pay;
}
const mKey = r => r.end.slice(0, 7);

/* ตารางกะ: ros['ร้าน'] = {id, lead: ผู้จัดการที่ไม่อยู่ในตาราง, tabs: ชื่อแท็บที่เคยเจอ, m: {'2026-12': ผลที่ดึงไว้}, fix: {'2026-12': ยอดที่แก้เองทับตาราง}}
   อยู่ในเบราว์เซอร์นี้เท่านั้น เชื่อมและเปลี่ยนได้เมื่อใส่รหัส ร้านที่ไม่ได้เชื่อมใส่จำนวนคนเองเหมือนเดิม */
let ros = {}; const rosAt = new Map(); // ร้าน|เดือน → {busy, e} ของรอบนี้ ดึงครั้งเดียวต่อการเปิดเว็บ
try { ros = JSON.parse(localStorage.getItem('cogs-web:roster') || '{}') || {}; } catch {}
const rosSave = () => { try { localStorage.setItem('cogs-web:roster', JSON.stringify(ros)); } catch {} };
function rosOf(r) { const c = ros[r.center], m = c?.m?.[mKey(r)], sum = i => Math.round(m.part.reduce((t, p) => t + p[i], 0) * 100) / 100; return m ? { ...m, full: m.full + c.lead, hours: sum(1), meals: sum(2) } : null; }
async function rosRead(r, c) {
  const R = COGS.payRound(r.end), x = await ROSTER.reader(c.id, SALES.web, c.tabs)(R.start, R.end); if (!x) return false;
  const { tabs, ...m } = x; c.tabs = { ...c.tabs, ...tabs }; c.m = { ...c.m, [mKey(r)]: m }; return true;
}
async function rosPull(r) {
  const c = ros[r.center], k = staffKey(r); if (!c || rosAt.has(k)) return; const s = { busy: true }; rosAt.set(k, s);
  try { if (!await rosRead(r, c)) s.e = 'none'; else if (ros[r.center] === c) rosSave(); } catch (e) { s.e = e.code || 'closed'; }
  s.busy = false; if (rosAt.get(k) === s && A && staffKey(rec()) === k) month(rec());
}
const edits = r => (rosOf(r) ? ros[r.center].fix?.[mKey(r)] : staff[staffKey(r)]) || {}; // ยอดที่พิมพ์เองของโหมดที่ใช้อยู่
const laborOf = r => COGS.labor(edits(r), payOf(r), rosOf(r));
function rosSay(r, R) {
  const s = rosAt.get(staffKey(r)); if (!ros[r.center]) return ''; if (!R && s?.busy) return 'กำลังดึงตารางกะ…';
  const why = { none: 'ไม่พบตารางกะของรอบนี้', offline: 'ไม่มีอินเทอร์เน็ต ดึงตารางกะไม่ได้' }[s?.e] || (s?.e ? 'เปิดตารางกะไม่ได้ ตรวจว่าลิงก์ยังเปิดให้ดูได้' : '');
  return [why && why + (R ? ' ใช้ที่ดึงไว้ล่าสุด' : ' ใส่จำนวนคนเองได้'), R?.gap.length ? `ไม่พบตารางกะ ${R.gap.map(g => span({ start: g[0], end: g[1] })).join(', ')}` : '', R?.to ? `ตารางกะมีถึง ${short(R.to)}` : '',
    R?.bad.length ? `เวลาไม่ครบ ยังไม่นับ: ${R.bad.map(b => `${b[0]} ${short(b[1])}`).join(', ')}` : ''].filter(Boolean).map(esc).join('<br>');
}

function monthRows(r) {
  const L = laborOf(r), to = rosOf(r)?.to, t = r.tk, rate = v => v == null || !A.sale ? null : v / A.sale * 100;
  const why = t ? '' : !link ? 'ใส่ชื่อสาขาด้านบน เว็บดึงให้เอง' : sheetOf(r)?.busy ? 'กำลังดึง…' : 'ยังไม่มียอดของช่วงนี้', gone = t?.no ? ` ไม่มีวันที่ ${t.no}` : '';
  const cost = (k, name, th) => ({ k, name, th, baht: A.line[k].baht == null ? '' : b2(A.line[k].baht), v: pc(A.line[k].pct), c: mark(A.line[k]) });
  return [{ k: 'sales', name: 'Sales', th: r.auto?.to && r.auto.sale ? `ยอดขายถึง ${short(r.auto.to)}` : 'ยอดขาย', v: A.sale ? b2(A.sale) : 'ยังไม่ใส่' },
    { k: 'tc', name: 'TC', th: why || 'จำนวนบิล' + gone, v: t ? b0(t.tc) : '–' }, { k: 'ta', name: 'TA', th: why || 'ยอดต่อบิล', v: t?.ta ? b2(t.ta) : '–' },
    cost('waste', 'Waste', 'ของเสีย'), cost('total', 'COG', 'ต้นทุน Food + Paper'),
    { k: 'col', name: 'COL', th: L.total == null ? 'ใส่จำนวนพนักงานหรือยอดเงิน' : `ค่าแรงรอบ ${days2(COGS.payRound(r.end)).replace(/ \d{4}/, '')}${to ? ` (PT ถึง ${short(to)})` : ''}`, baht: L.total == null ? '' : cash(L.total), v: pc(rate(L.total)) }];
}
const monthName = r => `${MONTHS[+r.end.slice(5, 7) - 1]} ${r.end.slice(0, 4)}`;
function month(r) {
  const on = !!r.start && r.start.slice(0, 7) === r.end.slice(0, 7); $('mon').hidden = !on; if (!on) return; // ไฟล์คร่อมเดือนไม่รู้ว่าเป็นค่าแรงของเดือนไหน
  rosPull(r);
  const s = edits(r), T = rosOf(r), pay = payOf(r), L = COGS.labor(s, pay, T), R = COGS.payRound(r.end), n = { full: s.full ?? T?.full, part: s.part }, rows = monthRows(r), put = (id, v, f) => { const e = $(id); if (document.activeElement !== e) e.value = v == null ? '' : f(v); };
  $('monH').textContent = monthName(r); $('monWhen').textContent = `รอบเดือน ${span(r)} · ${r.center}`;
  $('monT').innerHTML = rows.map(x => `<tr class="${x.k}"><th scope="row">${x.name}<small>${x.k === 'col' ? esc(x.th).replace(/\d.*?(?= \(|$)/, '<span class="nb">$&</span>') : esc(x.th)}</small></th><td class="b">${x.baht ? x.baht + ' บาท' : ''}</td><td class="v ${x.c || ''}">${x.v}</td></tr>`).join('');
  $('staffWhen').textContent = `รอบ ${days2(R)} ${R.end.slice(0, 4)}`;
  put('sFullR', pay.full, cash); put('sPartR', pay.part, cash); put('sHourR', pay.hour, cash); put('sMealR', pay.meal, cash); put('sFull', n.full, String); put('sPart', n.part, String); put('sFullB', L.full, cash); put('sPartB', L.part, cash); put('sAll', L.total, cash);
  for (const b of $('staffBox').querySelectorAll('[data-d="-1"]')) b.disabled = !n[b.dataset.k];
  for (const [id, on] of [['rateP', !T], ['stepP', !T], ['rateH', T], ['sHours', T], ['rosT', T?.part.length]]) $(id).hidden = !on;
  if (T) {
    $('sHours').textContent = `${qty(T.hours)} ชม. · ${T.part.length} คน`;
    $('rosT').innerHTML = `<thead><tr><th scope="col">ชื่อ</th><th scope="col">ชม.</th><th scope="col">ครบ 8 ชม.</th><th scope="col">บาท</th></tr></thead><tbody>${T.part.map(([who, h, d]) => `<tr><th scope="row">${esc(who)}</th><td>${qty(h)}</td><td>${d} วัน</td><td>${cash(Math.round((h * pay.hour + d * pay.meal) * 100) / 100)}</td></tr>`).join('')}</tbody>`;
  }
  $('rosOpen').innerHTML = KEYHOLE + 'ตารางกะ'; $('rosOpen').setAttribute('aria-label', `ตารางกะ${ros[r.center] ? ' เชื่อมแล้ว' : ''} ต้องใส่รหัส`);
  $('staffBox').classList.toggle('off', L.typed === 'all');
  const back = T ? 'กลับไปใช้ตารางกะ' : s.full == null && s.part == null ? 'ล้างยอดที่พิมพ์' : 'กลับไปคิดจากจำนวนคน';
  const say = [L.typed ? `${{ all: 'ใช้ยอดรวมที่พิมพ์', row: 'ใช้ยอดเงินที่พิมพ์', count: 'ใช้จำนวนคนที่แก้เอง' }[L.typed]} <button type="button" id="staffBack">${back}</button>` : '', rosSay(r, T)].filter(Boolean).join('<br>');
  if ($('staffNote').dataset.n !== say) { $('staffNote').dataset.n = say; $('staffNote').innerHTML = say; }
}
// ช่องที่แก้ล่าสุดชนะ: แก้จำนวนคนหรือค่าแรงต่อคนทิ้งยอดที่พิมพ์ของแถวนั้น แก้แถวไหนทิ้งยอดรวมที่พิมพ์ (ยังไม่ใส่จำนวนคน แก้ค่าแรงต่อคนแล้วยอดที่พิมพ์ยังอยู่)
function staffSet(k, v) {
  const r = rec(), id = staffKey(r), T = rosOf(r), rate = /R$/.test(k), who = /^(hour|meal)R$/.test(k) ? 'part' : k.replace(/[BR]$/, ''), pay = payOf(r), base = { ...staff[id] }, s = T ? { ...edits(r) } : base;
  if (k === 'all') s.all = v === COGS.labor({ ...s, all: null }, pay, T).sum ? null : v;
  else if (rate) { base[k] = v === payOf(r, false)[k.slice(0, -1)] ? null : v; if (T || s[who] != null) s.all = s[who + 'B'] = null; }
  else { s.all = null; s[who + 'B'] = null; if (k === who) s[k] = v === T?.[who] ? null : v; else if (v !== COGS.labor(s, pay, T)[who]) s[k] = v; }
  const keep = (at, key, x) => { for (const f in x) if (x[f] == null) delete x[f]; if (Object.keys(x).length) at[key] = x; else delete at[key]; };
  keep(staff, id, base); if (T) { keep(ros[r.center].fix ||= {}, mKey(r), s); rosSave(); }
  try { localStorage.setItem('cogs-web:staff', JSON.stringify(staff)); } catch {}
  month(r);
}
$('staffBox').addEventListener('input', e => {
  const k = e.target.dataset.k, raw = e.target.value.trim(), v = COGS.num(raw); if (!k) return;
  staffSet(k, !/\d/.test(raw) || v < 0 ? null : /^(full|part)$/.test(k) ? Math.min(999, Math.round(v)) : k === 'mealR' ? Math.min(999999, Math.round(v * 100) / 100) : /R$/.test(k) ? Math.min(999999, Math.round(v * 100) / 100) || null : Math.round(v * 100) / 100);
});
$('staffBox').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('input')) { e.preventDefault(); e.target.blur(); } });
$('staffBox').addEventListener('focusout', () => setTimeout(() => A && month(rec())));
$('staffBox').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.id === 'staffBack') { const r = rec(), s = edits(r); if (rosOf(r)) { delete ros[r.center].fix[mKey(r)]; rosSave(); month(r); } else for (const k of ['full', 'part']) staffSet(k, s[k] ?? null); $('sFull').focus({ preventScroll: true }); return; }
  staffSet(b.dataset.k, Math.min(999, Math.max(0, (edits(rec())[b.dataset.k] ?? rosOf(rec())?.[b.dataset.k] ?? 0) + +b.dataset.d)));
});

const owned = a => a.items.filter(i => i.set).length, ownText = a => [owned(a) ? `ปรับแต่ง ${owned(a)} รายการ` : '', isDraft() ? 'ฉบับร่าง ยังไม่ตรงกับสาขาอื่น' : sharedBad ? (shared ? 'ยังตรวจค่ากลางล่าสุดไม่ได้' : 'โหลดค่ากลางไม่ได้ อาจไม่ตรงกับสาขาอื่น') : ''].filter(Boolean).join(' · ');
const useText = i => { // ส่วนต่างใช้ Variance Quantity ตัวเดียวกับที่คิดเป็นบาท
  const u = esc(i.unit.split('(')[0]), d = Math.abs(i.vari);
  return `<bdi>ใช้จริง ${qty(i.actual)} ·</bdi> <bdi>ระบบตัด ${qty(i.theo)} ${u} ·</bdi> <strong class="${i.varB > 0 ? 'o' : 'u'}">${i.varB > 0 ? 'หายไป' : 'เกิน'} ${d < .01 ? +d.toPrecision(1) : qty(d)} ${u}</strong>`;
};
function tops() {
  const adjT = owned(A) ? `ปรับแต่ง (${owned(A)})` : 'ปรับแต่ง', shut = !free;
  $('adjOpen').innerHTML = (shut ? KEYHOLE : '') + adjT; $('adjOpen').setAttribute('aria-label', shut ? adjT + ' ล็อกอยู่ ต้องใส่รหัส' : adjT);
  const pool = A.items.filter(i => i.inVar && Math.abs(i.varB) >= .005 && (scope === 'all' || !i.noRecipe));
  const over = pool.filter(i => i.varB > 0).sort((a, b) => b.varB - a.varB), under = pool.filter(i => i.varB < 0).sort((a, b) => a.varB - b.varB);
  const max = Math.max(1, ...pool.map(i => Math.abs(i.varB))), tot = a => a.reduce((t, i) => t + i.varB, 0);
  const amt = v => Math.abs(v) < 10 ? b2(v) : b0(v), ofSale = v => A.sale ? pc(v / A.sale * 100) : '';
  const col = (title, a, u) => {
    const top = rankN ? a.slice(0, rankN) : a, c = u ? 'u' : 'o';
    const sub = !a.length ? '' : top.length < a.length ? `${top.length} อันดับแรก รวม ${b0(tot(top))} บาท${A.sale ? ` (${ofSale(tot(top))})` : ''} จาก ${a.length} รายการ` : `แสดงครบ ${a.length} รายการ`;
    return `<div><h3><span>${title}</span><span class="${c}">${b0(tot(a))} บาท${A.sale ? `<small>${ofSale(tot(a))} ของยอดขาย</small>` : ''}</span></h3><p class="sub">${sub}</p>${top.length ? `<ol${top.length > 10 ? ' class="dense"' : ''}>${top.map((i, n) =>
      `<li class="it"><i class="${u ? 'u' : ''}"><s style="width:${Math.max(1.5, Math.abs(i.varB) / max * 100)}%"></s></i><em>${n + 1}</em><span>${esc(i.item)}${i.noRecipe ? '<span class="tag">ไม่ตัดสต็อก</span>' : ''}</span><b class="${c}">${amt(i.varB)}</b><small>${useText(i)}</small>${A.sale ? `<span class="pct ${c}">${ofSale(i.varB)}</span>` : ''}</li>`).join('')}</ol>` : '<p class="none">ไม่มีรายการ</p>'}</div>`;
  };
  $('tops').innerHTML = col('ของหาย', over) + col('ของเกิน', under, true);
  $('varNote').textContent = 'ของหาย = ใช้จริงมากกว่าระบบตัด · ของเกิน = ใช้จริงน้อยกว่าระบบตัด (ติดลบ) คิดเป็นบาทจากส่วนต่าง × ราคา ' + (A.sale ? 'และ % ของยอดขาย ' : 'ใส่ยอดขายเพื่อดูเป็น % ') + (scope === 'recipe' ? 'ไม่รวม Item ที่ไม่ตัดสต็อก เพราะยอดทั้งก้อนจะกลายเป็น Variance' : 'รวม Item ที่ไม่ตัดสต็อกด้วย');
  document.querySelectorAll('[data-scope]').forEach(b => b.setAttribute('aria-pressed', b.dataset.scope === scope));
  document.querySelectorAll('[data-n]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.n === rankN));
}

const CHECKS = [
  ['newGroup', 'กลุ่มใหม่ที่ยังไม่ได้จัดประเภท', 'นับเป็นวัตถุดิบและรวมใน Variance ไว้ก่อน ตรวจประเภทในตารางกลุ่มสินค้าด้านล่าง', g => [g.group, b2(g.useB) + ' บาท']],
  ['fresh', 'Item ใหม่ที่ไม่เคยอยู่ในรอบก่อน', 'รวมในทุกยอดแล้ว ตรวจว่าราคาและสูตรถูกผูกครบ', i => [i.item, b2(i.useB) + ' บาท']],
  ['noRecipe', 'ใช้จริงแต่ไม่ตัดสต็อก (Theoretical = 0)', 'ต้นทุนทั้งก้อนกลายเป็น Variance ผูกสูตรในระบบก่อน แล้วค่อยไล่หาของที่หายจริง', i => [i.item, b2(i.varB) + ' บาท']],
  ['negative', 'ยอดใช้จริงติดลบ', 'นับปลายงวดได้มากกว่าของที่มี มักเกิดจากนับผิด หน่วยผิด หรือยังไม่คีย์รับของ', i => [i.item, `${qty(i.actual)} · ${b2(i.useB)} บาท`]],
  ['noUse', 'มียอดระบบตัดแต่ไม่มียอดใช้จริง', 'อาจยังไม่ได้นับ หรือสูตรผูกผิดรายการ', i => [i.item, `ระบบตัด ${q3(i.theo)}`]],
  ['noPrice', 'ราคาเป็น 0 แต่มีการใช้', 'ต้นทุนของรายการนี้หายไปจาก COG', i => [i.item, `ใช้ ${qty(i.actual)}`]],
  ['balance', 'ยอดคงเหลือไม่ลงตัว', 'เปิด + รับ + โอน + ผลิต − ใช้จริง ไม่เท่ากับยอดปิดในไฟล์', i => [i.item, `ปิด ${qty(i.close)}`]],
  ['varBad', 'Variance ในไฟล์ไม่เท่ากับ ใช้จริง − ระบบตัด', 'ใช้ตัวเลข Variance จากไฟล์ตามเดิม', i => [i.item, qty(i.vari)]],
  ['dup', 'ชื่อ Item ซ้ำในกลุ่มเดียวกัน', 'ทุกแถวถูกรวมในยอด ตรวจว่าไม่ได้นับซ้ำ', i => [i.item, b2(i.useB) + ' บาท']],
];
const opened = new Set(['newGroup']);
function checks() {
  const on = CHECKS.filter(c => A.checks[c[0]].length);
  $('checks').innerHTML = on.map(([k, t, d, f]) => {
    const a = A.checks[k], sum = k === 'noRecipe' ? `รวม ${b0(A.noRecipeB)} บาท ` : '';
    return `<details data-c="${k}"${opened.has(k) ? ' open' : ''}><summary><b>${a.length}</b><span>${t}<small>${sum}${d}</small></span></summary><ul>${a.map(x => { const [n, v] = f(x); return `<li><span>${esc(n)}</span><b>${esc(v)}</b></li>`; }).join('')}</ul></details>`;
  }).join('') + (on.length ? '' : '<p class="ok">ไม่พบข้อมูลผิดปกติในรอบนี้</p>');
}

function groups() {
  const shut = !free, dis = shut ? ' disabled' : '', bar = $('gLock');
  bar.firstElementChild.innerHTML = (shut ? KEYHOLE + 'ประเภทและ Variance ล็อกอยู่' : 'ปลดล็อกแล้ว แก้ประเภทและ Variance ได้') + (isDraft() ? ' · ฉบับร่าง ยังไม่ตรงกับสาขาอื่น' : shared && !sharedBad ? ' · ใช้ค่าเดียวกันทุกสาขา' : ''); if (!sending) bar.lastElementChild.textContent = shut ? 'ใส่รหัส' : isDraft() && vault ? 'เสร็จ' : 'ล็อก';
  const max = Math.max(1, ...A.groups.map(g => g.useB)), p = v => A.sale ? pc(v / A.sale * 100) : '–', T = A.line;
  $('groups').innerHTML = `<thead><tr><th class="l">กลุ่ม</th><th class="l">ประเภท</th><th>นับใน Variance</th><th>Item</th><th>ใช้จริง (บาท)</th><th>% ยอดขาย</th><th>ระบบตัด (บาท)</th><th>Variance (บาท)</th></tr></thead><tbody>${A.groups.map((g, i) => {
    const k = esc(g.group.toLowerCase());
    return `<tr${g.useB || g.varB ? '' : ' class="idle"'}><td class="l">${esc(g.group)}${g.isNew ? '<span class="tag">กลุ่มใหม่</span>' : ''}${g.own ? `<span class="tag">ปรับราย Item ${g.own}</span>` : ''}</td>
    <td class="l"><select id="gb${i}"${dis} data-g="${k}" aria-label="ประเภทของ ${esc(g.group)}"><option value="food"${g.bucket === 'food' ? ' selected' : ''}>Food</option><option value="paper"${g.bucket === 'paper' ? ' selected' : ''}>Paper</option></select></td>
    <td><input type="checkbox" class="sw" id="gv${i}"${dis} data-gv="${k}"${g.inVar ? ' checked' : ''} aria-label="นับ ${esc(g.group)} ใน Variance"></td><td>${g.n}</td>
    <td><span class="cell"><span>${b2(g.useB)}</span><i class="${g.bucket}" style="width:${Math.max(0, g.useB) / max * 100}%"></i></span></td><td>${p(g.useB)}</td><td>${b2(g.theoB)}</td><td class="${g.counted && Math.abs(g.varB) >= 1 ? g.varB > 0 ? 'o' : 'u' : 'none'}">${b2(g.varB)}</td></tr>`;
  }).join('')}</tbody><tfoot><tr><td class="l">รวม</td><td></td><td></td><td>${A.items.length}</td><td><span class="cell"><span>${b2(T.total.baht)}</span></span></td><td>${p(T.total.baht)}</td><td>${b2(A.items.reduce((t, i) => t + i.theoB, 0))}</td><td>${b2(T.variance.baht)}</td></tr></tfoot>`;
}

function filters() {
  const v = $('fg').value;
  $('fg').innerHTML = '<option value="">ทุกกลุ่ม</option>' + [...new Set(A.items.map(i => i.group))].map(g => `<option>${esc(g)}</option>`).join('');
  $('fg').value = v; if ($('fg').selectedIndex < 0) $('fg').value = '';
}
const COLS = [
  ['item', 'Item', 'nm l'], ['day', 'เฉลี่ยใช้/วัน', 'd'], ['left', 'พอใช้อีก', 'd dl'], ['lead', 'Lead Time', 'd dl'], ['group', 'กลุ่ม', 'l g'], ['unit', 'หน่วย', 'l g'], ['price', 'ราคา'], ['open', 'Opening'], ['recv', 'Receipt'], ['trans', 'Transfer'], ['prod', 'Production'],
  ['actual', 'Actual'], ['theo', 'Theoretical'], ['usage', 'Usage'], ['close', 'Closing'], ['vari', 'Variance'], ['varB', 'Var. (บาท)', 'c c1'], ['theoB', 'Theo. (บาท)', 'c'], ['useB', 'Use (บาท)', 'c'],
];
const VIEW = { all: () => true, used: i => i.actual || i.theo, over: i => i.varB > 0, under: i => i.varB < 0, norecipe: i => i.noRecipe, fresh: i => i.fresh };
// Lead Time ใช้รอบส่งชุดเดียวกับแท็บสั่งของ เรียงลำดับด้วยค่ากลางของช่วง
const leadOf = (r, i) => ORDER.lead(i, orders[r.center]?.rounds);
function list() {
  const r = rec(); for (const i of A.items) { const l = i.leads = leadOf(r, i); i.lead = l && (l[0] + l[1]) / 2; }
  const q = $('q').value.trim().toLowerCase(), g = $('fg').value, f = VIEW[$('fv').value];
  const a = A.items.filter(i => (!q || i.item.toLowerCase().includes(q)) && (!g || i.group === g) && f(i));
  if (sort.k) a.sort((x, y) => (x[sort.k] == null) - (y[sort.k] == null) || (typeof x[sort.k] === 'string' ? x[sort.k].localeCompare(y[sort.k], 'th') : x[sort.k] - y[sort.k]) * sort.dir);
  $('count').textContent = `${a.length} จาก ${A.items.length} รายการ · ใช้จริง ${b2(a.reduce((t, i) => t + i.useB, 0))} บาท${A.days ? ` · เฉลี่ยใช้/วัน ${A.pace.files > 1 ? `รวมไฟล์เก่าตั้งแต่ ${short(A.pace.start)} ได้ ${A.pace.days} วัน` : `= Actual ÷ ${A.days} วัน`} · พอใช้อีก = Closing ÷ เฉลี่ยใช้/วัน นับต่อจากวันสุดท้ายของรอบ` : ''}`;
  $('list').className = a.length <= 300 ? 'pin' : '';
  $('list').innerHTML = `<thead><tr>${COLS.map(([k, t, c]) => `<th class="${c || ''}" aria-sort="${sort.k === k ? sort.dir > 0 ? 'ascending' : 'descending' : 'none'}"><button type="button" data-k="${k}">${t}${sort.k === k ? sort.dir > 0 ? ' ↑' : ' ↓' : ''}</button></th>`).join('')}</tr></thead><tbody>${a.map(i => `<tr>${COLS.map(([k, , c]) => {
    if (k === 'item') return `<td class="nm l">${esc(i.item)}${i.fresh ? '<span class="tag">ใหม่</span>' : ''}</td>`;
    if (k === 'day') return `<td class="d${i.day ? '' : ' none'}">${i.day == null ? '–' : q3(i.day)}${i.day ? ` <small>${esc(i.unit.split('(')[0])}</small>` : ''}</td>`;
    if (k === 'left') return `<td class="d dl${i.left == null ? ' none' : i.left ? '' : ' o'}">${i.left == null ? '–' : i.left ? `${sign(nf(1).format(i.left))} <small>วัน</small>` : 'หมด'}</td>`;
    if (k === 'lead') return `<td class="d dl${i.leads ? '' : ' none'}">${!i.leads ? '–' : i.leads[1] ? `${[...new Set(i.leads)].join('–')} <small>วัน</small>` : 'วันเดียวกัน'}</td>`;
    if (typeof i[k] === 'string') return `<td class="${c}">${esc(i[k])}</td>`;
    const money = k.length > 3 && k.endsWith('B') || k === 'useB', hot = k === 'varB' && Math.abs(i.varB) >= 1 ? i.varB > 0 ? ' o' : ' u' : '';
    return `<td class="${(c || '') + hot + (i[k] ? '' : ' none')}">${money ? b2(i[k]) : q3(i[k])}</td>`;
  }).join('')}</tr>`).join('') || `<tr><td class="l" colspan="${COLS.length}">ไม่พบรายการที่ตรงกับตัวกรอง</td></tr>`}</tbody>`;
}

function compare(all) {
  $('cmpNote').textContent = all.length > 1 ? 'กดชื่อรอบเพื่อเปิดดู รอบที่ช่วงวันที่ซ้อนกันนับแยกกัน'
    : 'มีรอบเดียว อัปโหลดไฟล์รอบอื่นเพิ่มได้ หรืออัปโหลดไฟล์ Excel ที่รวมหลายรอบไว้ในเล่มเดียว';
  $('compare').innerHTML = `<thead><tr><th class="l">รอบ</th><th>Item</th><th>ยอดขาย</th><th>Food</th><th>Paper</th><th>COG รวม</th><th>Waste</th><th>Variance</th></tr></thead><tbody>${all.map(r => {
    const a = r.id === cur ? A : analyze(r, []), c = k => { const l = a.line[k]; return `<td class="${l.over ? 'o' : ''}">${l.pct == null ? b0(l.baht) + ' บาท' : pc(l.pct)}${k === 'total' && l.pct != null ? `<span class="mini"><i style="width:${Math.min(100, Math.max(0, l.pct) / (l.target * 1.6) * 100)}%"></i><u></u></span>` : ''}</td>`; };
    return `<tr class="${r.id === cur ? 'on' : ''}"><td class="l"><button type="button" data-open="${esc(r.id)}">${esc(span(r))}</button></td><td>${r.items.length}</td><td>${r.sale ? b2(r.sale) : 'ยังไม่ใส่'}</td>${['food', 'paper', 'total', 'waste', 'variance'].map(c).join('')}</tr>`;
  }).join('')}</tbody>`;
  $('xlsxAll').hidden = !downloads || all.length < 2;
}

// ปุ่มลบ: ต้องกดสองครั้งภายใน 4 วินาที
function again(b, ask, act) {
  const o = b.dataset.o ??= b.textContent; clearTimeout(b._s);
  if (b.dataset.sure) { delete b.dataset.sure; b.textContent = o; return act(); }
  b.dataset.sure = 1; b.textContent = ask; b._s = setTimeout(() => { delete b.dataset.sure; b.textContent = o; }, 4000);
}

/* ---------- ยอดขายและ Waste จาก Google Sheet ---------- */
// link = {id, tab} เก็บในเบราว์เซอร์นี้ ยอดที่พิมพ์เองมาก่อนเสมอ ยอดที่มาจากชีตติดป้าย auto และเปลี่ยนตามชีต
const LINK = 'cogs-web:sheet';
let link = null, readSheet = null;
const sheetAt = new Map();
// sheetId มาจากลิงก์เชื่อมชีตเท่านั้น จำไว้แม้เลิกเชื่อม จะได้ใส่ตัวย่อสาขาแล้วกลับมาใช้ได้
let sheetId = null, dir = null, spots = {}; // dir = รายชื่อสาขาทั้งหมด (รู้หลังพิมพ์ชื่อสาขาถูก), spots = ชื่อร้านในไฟล์ → ตัวย่อที่พิมพ์ไว้
// เครื่องเดียวเปิดไฟล์ได้หลายสาขา แต่ละไฟล์ใช้ยอดของร้านตัวเอง ดูจากชื่อร้านในไฟล์ก่อน แล้วจึงดูที่พิมพ์ไว้
const dirOf = c => dir?.find(b => SALES.same(b.s, c)) || null;
const tabOf = c => !link ? '' : dirOf(c)?.t || spots[c] || (dir ? '' : link.tab);
function setLink(v) {
  ver++;
  if (v?.id && v.id !== sheetId) { dir = null; spots = {}; }
  sheetId = v?.id || sheetId; dir = v?.dir || dir; spots = v?.at || spots; link = sheetId && v?.tab ? { id: sheetId, tab: v.tab } : null;
  sheetAt.clear(); readSheet = link && SALES.reader(link.id, SALES.web);
  try { if (sheetId) localStorage.setItem(LINK, JSON.stringify({ id: sheetId, tab: link?.tab || '', ...(dir && { dir }), at: spots })); } catch {}
}
function sheetFor(center, start, end) {
  const tab = tabOf(center); if (!tab || !start || !end) return null;
  const k = [center, start, end].join('|'), mine = readSheet; let s = sheetAt.get(k);
  if (!s) {
    sheetAt.set(k, s = { busy: true, center, end, tab });
    mine(tab, center, start, end).then(t => { s.t = t; }, e => { s.e = e; }).then(() => { s.busy = false; if (mine === readSheet) sheetDone(); });
  }
  return s;
}
const sheetOf = r => sheetFor(r.center, r.start, r.end), sheetPlan = (r, p) => sheetFor(r.center, p.from || r.end, r.end);
// ไฟล์ทั้งเดือน: ยอดขายรายวันยังไม่ถึงวันสุดท้าย ก็ใช้ยอดถึงวันล่าสุดที่มี
const whole = o => !!o.till || !!o.start && o.start.endsWith('-01') && COGS.addDays(o.end, 1).endsWith('-01');
const fromSheet = (t, k, part) => !(t?.ready || part && t?.last) || (k === 'waste' && t.blank) ? null : t[k];
function fill(o, s) {
  if (!s?.t) return false; // กำลังโหลดหรือดึงไม่ได้: คงยอดเดิมไว้
  let changed = false;
  if ((o.auto?.sale || o.auto?.waste) && !o.auto.by) { o.auto.by = s.tab; changed = true; }
  for (const k of ['sale', 'waste']) {
    const v = fromSheet(s.t, k, whole(o)), auto = !!o.auto?.[k];
    if ((o[k] != null && !auto && o[k] !== v) || (o[k] ?? null) === v && auto === (v != null)) continue;
    o[k] = v; o.auto = { ...o.auto, [k]: v == null ? 0 : 1, by: s.tab }; changed = true;
  }
  const to = whole(o) && !s.t.ready && s.t.last || undefined; // ยอดที่ใส่ให้มีถึงวันไหน ถ้ายังไม่ถึงวันสุดท้าย
  if (o.auto && o.auto.to !== to) { if (to) o.auto.to = to; else delete o.auto.to; changed = true; }
  return changed;
}
// TC กับ TA ของรอบ เก็บคู่กับรายงาน เปิดตอนไม่มีเน็ตก็ยังเห็น
function fillTk(o, s) {
  if (!s?.t) return false;
  const t = s.t, v = t.tc && (t.ready || whole(o) && t.last) ? { tc: t.tc, ta: t.ta, by: s.tab, ...(t.noTc.length && { no: dayRuns(t.noTc) }) } : null;
  if (JSON.stringify(o.tk ?? null) === JSON.stringify(v)) return false;
  if (v) o.tk = v; else delete o.tk; return true;
}
// เปลี่ยนไปใช้ตัวย่อของสาขาอื่น: ทิ้งยอดที่ดึงมาจากสาขาเดิมก่อน ไม่ให้ค้างถ้าแท็บใหม่ดึงไม่ได้
function drop(o, tab) {
  const gone = !!o.tk && o.tk.by !== tab; if (gone) delete o.tk;
  if (!o.auto?.by) return gone;
  const now = SALES.codes(tab.toLowerCase()); if (SALES.codes(o.auto.by.toLowerCase()).some(c => now.includes(c))) return gone;
  for (const k of ['sale', 'waste']) if (o.auto[k]) o[k] = null;
  delete o.auto; return true;
}
function syncSheet(r, p) {
  if (!link) return;
  for (const x of recs.values()) { const d = drop(x, tabOf(x.center)), use = x === r || x.sale == null || x.auto?.sale; const a = use && fill(x, sheetOf(x)), b = use && fillTk(x, sheetOf(x)); if (a || b || d) { store.saveRec(x.id); ver++; } }
  if (p) { const d = drop(p, tabOf(r.center)); if (fill(p, sheetPlan(r, p)) || d) savePlans(); }
}
function sheetDone() {
  const f = document.activeElement?.id, p = pairOf(rec());
  if (p && !$('ptop').hidden) { ver++; syncSheet(rec(), p); planRefresh(); } else render();
  if (f && document.activeElement?.id !== f) $(f)?.focus({ preventScroll: true });
  const el = document.activeElement, o = el?.id === 'sale' || el?.id === 'pSaleT' ? rec() : el?.id === 'pSale' ? p : null;
  if (o?.auto?.sale && !el.value) el.value = N2.format(o.sale);
}
const dayRuns = a => a.reduce((o, d) => { const x = o.at(-1); if (x && COGS.addDays(x.end, 1) === d) x.end = d; else o.push({ start: d, end: d }); return o; }, []).map(x => span(x).replace(/ \d{4}$/, '')).join(', ');
const SHEET_ERR = {
  offline: () => 'ไม่มีอินเทอร์เน็ต ยังดึงยอดไม่ได้',
  tab: (e, s) => `ไม่พบยอดเดือน ${MON[e.m - 1]} ของสาขา ${s.tab} ตรวจชื่อสาขา`,
  year: e => `ยอดเดือน ${MON[e.m - 1]} มีวันในสัปดาห์ (Day) ไม่ตรงปฏิทิน อาจเป็นของปีอื่น จึงยังไม่ใส่ให้`,
  store: (e, s) => `ชื่อสาขาที่ใส่ไม่ตรงกับ ${s.center} (เป็นของ ${e.stores.join(', ')}) ใส่ชื่อของสาขานี้`,
  closed: () => 'เปิดยอดขายรายวันไม่ได้ ตรวจว่าต้นทางยังเปิดแชร์อยู่',
};
function sheetNote(o, s, strict) {
  if (!link) return [];
  const again = ' <button type="button" data-gs="again">ดึงใหม่</button>';
  if (!tabOf(rec().center)) return [`ยังไม่รู้ว่าไฟล์ของ ${esc(rec().center)} คือสาขาไหน พิมพ์ชื่อสาขาในช่องใส่ยอดขายอัตโนมัติ`];
  if (!s) return ['ไฟล์นี้ไม่มีช่วงวันที่ จึงใส่ยอดให้อัตโนมัติไม่ได้'];
  if (s.busy) return ['กำลังดึงยอดขาย…'];
  if (s.e) return [esc((SHEET_ERR[s.e.code] || SHEET_ERR.closed)(s.e, s)) + again];
  const t = s.t, out = [], part = !strict && !t.ready && !!t.last && whole(o), upto = part ? `ถึง ${short(t.last)} ` : '';
  if (!t.ready && !part) return [(t.last ? `ยอดขายรายวันมีถึง ${short(t.last)} ยังไม่ถึง ${short(s.end)} จึงยังไม่ใส่ให้` : 'ยังไม่มียอดขายรายวันของช่วงนี้') + again];
  const got = ['sale', 'waste'].filter(k => o.auto?.[k]);
  if (got.length) out.push(`ใส่${got.length > 1 ? 'ยอดขายและ Waste ' : got[0] === 'sale' ? 'ยอดขาย' : ' Waste '}${upto}ให้อัตโนมัติแล้ว${again}`);
  for (const k of ['sale', 'waste']) { const v = fromSheet(t, k, part); if (v != null && !o.auto?.[k]) out.push(`${k === 'sale' ? 'ยอดขาย' : 'Waste '}รายวัน${upto}รวมได้ ${b2(v)} <button type="button" data-gs="${k}">ใช้ยอดนี้</button>`); }
  const gone = part ? t.noSale.filter(d => d < t.last) : t.noSale; if (gone.length) out.push(`ไม่มียอดขายวันที่ ${dayRuns(gone)}`);
  if (t.noWaste.length) out.push(`ยังไม่ลง Waste วันที่ ${dayRuns(t.noWaste)}`);
  if (!t.mine && t.store) out.push(`ยอดนี้เป็นของ “${esc(t.store)}” ตรวจว่าเป็นสาขานี้`);
  return out;
}
function sheetForm() {
  const el = $('gsTab'), tab = tabOf(rec()?.center); if (document.activeElement !== el && !el.dataset.typed) el.value = tab;
  $('gsSum').textContent = tab ? `ใส่ยอดขายอัตโนมัติ (${tab})` : 'ใส่ยอดขายกับ Waste อัตโนมัติ';
  $('gsOff').hidden = !link; if (!$('gsGo').disabled) $('gsGo').textContent = tab ? 'บันทึก' : 'ดึงยอด';
}
$('gsTab').addEventListener('input', e => { e.target.dataset.typed = 1; });
$('gsTab').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); $('gsGo').click(); } });
$('gsGo').addEventListener('click', async () => {
  const el = $('gsTab'), b = $('gsGo'), typed = el.value.trim(), c = rec().center; if (b.disabled) return;
  if (!SALES.codes(typed).length) { notice('พิมพ์ชื่อสาขาก่อน', true); return el.focus(); }
  b.disabled = true; b.textContent = 'กำลังหา…'; let got = null;
  try { const hit = BRANCH.find(dir, typed); got = hit ? { hit } : await BRANCH.open(typed); } catch {}
  b.disabled = false; delete el.dataset.typed;
  // สาขาที่ยังไม่อยู่ในรายชื่อ: เครื่องที่เคยเชื่อมแล้วลองหาจากตัวย่อที่พิมพ์ตรง ๆ
  if (!got && !sheetId) { el.dataset.typed = 1; sheetForm(); notice(`ไม่พบสาขา “${typed}” ตรวจตัวสะกด หรือลองใช้ตัวย่อสาขา`, true); return el.focus(); }
  const tab = got ? got.hit.t : SALES.codes(typed.toUpperCase()).join(', ');
  el.blur(); notice(''); keepShelf(got); setLink({ id: got?.id, dir: got?.all, tab, at: { ...spots, [c]: tab } });
  if (tabOf(c) !== tab) notice(`ไฟล์นี้เป็นของ ${c} จึงใช้ยอดของสาขา ${tabOf(c)}`, true);
  render();
});
// เครื่องที่เชื่อมด้วยลิงก์แบบเดิม: เติมรายชื่อสาขาให้ ไฟล์ของสาขาอื่นจะได้ไม่ใช้ยอดผิดร้าน
async function learnDir() {
  if (!link || dir) return; const was = sheetId, got = await BRANCH.open(link.tab).catch(() => null);
  if (got && link && !dir && sheetId === was && got.id === was) { setLink({ ...link, dir: got.all }); if (A) render(); }
}
$('gsOff').addEventListener('click', () => {
  delete $('gsTab').dataset.typed; setLink(null); for (const r of recs.values()) if (r.auto || r.tk) { delete r.auto; delete r.tk; store.saveRec(r.id); }
  for (const p of Object.values(plans)) delete p.auto; savePlans(); render();
});
for (const id of ['inputs', 'pInputs']) $(id).addEventListener('click', e => {
  const k = e.target.dataset.gs; if (!k) return;
  if (k === 'again') setLink(link); else { const o = rec(); o[k] = null; if (o.auto) o.auto[k] = 0; }
  render();
});
// ลิงก์เชื่อม: …/#link=<รหัส>&branch=ABC (แบบเดิม #sheet=…&tab=… ยังใช้ได้) เปิดครั้งเดียวก็เชื่อมให้ ไม่ใส่ branch ก็ได้ แล้วค่อยพิมพ์ตัวย่อสาขาในหน้าเว็บ
function linkFromHash() {
  const q = new URLSearchParams(location.hash.slice(1)), raw = q.get('link') ?? q.get('sheet'); if (raw == null) return;
  const id = SALES.linkId(raw), tab = SALES.codes(q.get('branch') ?? q.get('tab')).join(', ') || link?.tab;
  history.replaceState(null, '', location.pathname + location.search);
  if (!id) return notice('ลิงก์เชื่อมไม่ครบ ขอลิงก์ใหม่จากคนที่ส่งให้', true);
  setLink({ id, tab }); $('gs').open = !tab;
  learnDir(); notice(tab ? `เชื่อมยอดขายรายวันแล้ว (${tab})\nเว็บจะใส่ยอดขายกับ Waste ตามวันที่ของไฟล์ให้เอง` : 'เชื่อมยอดขายรายวันแล้ว\nอัปโหลดไฟล์ แล้วพิมพ์ชื่อสาขาใต้ช่องยอดขาย');
}

/* ---------- แท็บ COG ล่วงหน้า ---------- */
// ใช้ 2 ไฟล์ของวันเดียวกัน: All Items วันที่ 1–วันนี้ กับ Closing ที่นับสิ้นวันนี้
// plans[id ของรายงาน] = {date, count, file, at, sale, waste, auto, from, sys} คู่ที่ครบแล้ว sale/waste เป็นของวันนี้วันเดียว
// plans['~ชื่อร้าน'] = {date, count, file, at} ไฟล์ Closing ที่ใหม่กว่ารายงาน รอรายงานของวันนั้น (หน้าสั่งของใช้ได้เลย)
let plans = {}, pending = null, F = null, pMode = '', pView = 'all', pRows = [];
try { plans = JSON.parse(localStorage.getItem('cogs-web:plan') || '{}') || {}; } catch {}
const savePlans = () => { try { localStorage.setItem('cogs-web:plan', JSON.stringify(plans)); } catch {} };
const one = d => span({ start: d, end: d }), short = d => one(d).replace(/ \d{4}$/, ''), brief = (a, b) => span({ start: a, end: b }).replace(/ \d{4}$/, '');
const pairOf = r => { const p = r && plans[r.id]; return p && r.start && p.date === r.end ? p : null; }, waitOf = r => r && plans['~' + r.center] || null;
// ไฟล์ Closing ไม่บอกวันที่: ก่อนบ่ายสามถือว่านับเมื่อคืน หลังจากนั้นคือของวันนี้
const closeDay = at => { const a = ORDER.now(at || Date.now()); return a.t < '15:00' ? ORDER.add(a.d, -1) : a.d; };
/* ไฟล์ที่เลือกช่วงเลยวันนี้ไป เช่น ทั้งเดือน 1–31 ตอนวันที่ 28: ข้อมูลจริงมีแค่ถึงวันล่าสุด จึงถือเป็นรายงาน 1–27 (till = วันสิ้นสุดเดิมในไฟล์)
   ก่อนสามทุ่มร้านยังไม่ปิด ยอดใช้จึงถึงเมื่อวาน */
const dataDay = () => { const a = ORDER.now(Date.now()); return a.t < '21:00' ? ORDER.add(a.d, -1) : a.d; };
function clip(r, day) {
  const now = ORDER.now(Date.now()).d; if (!r.start || !(r.end > now) || r.start > now) return false;
  r.till = r.end; r.end = day < r.start ? r.start : day; r.id = r.id.replace(/[^_]*$/, r.end); return true;
}
// ไฟล์ทั้งเดือนที่โหลดวันหลังมี Receive ของวันหลังปนมา คู่ที่คิด COG รายวันไว้แล้วจึงใช้รายงานชุดเดิมต่อ
function keepBase(id) { const p = plans[id], old = recs.get(id); if (p && old && !p.base) { p.base = COGS.pack(old).items; savePlans(); } }
const withBase = (r, p) => p.base ? { ...r, items: COGS.unpack({ items: p.base }).items } : r;
// รายงานทั้งเดือนที่เก็บไว้ก่อนมีการตัดวัน
function trim() {
  const got = r => r.items.reduce((t, i) => t + i.recv * i.price, 0);
  for (const r of [...recs.values()]) {
    const id = r.id, p = plans[id]; if (!clip(r, p?.at ? closeDay(p.at) : dataDay())) continue;
    const q = recs.get(r.id), keep = q && got(q) > got(r) ? q : r; // ชนกับรายงานที่มีอยู่: ใช้ฉบับที่รับของมามากกว่า = โหลดทีหลัง
    if (q) { const o = keep === q ? r : q; for (const k of ['sale', 'waste']) if (keep[k] == null && o[k] != null) { keep[k] = o[k]; if (o.auto?.[k]) keep.auto = { ...keep.auto, [k]: 1, by: o.auto.by }; } if (keep === r) keepBase(r.id); }
    recs.delete(id); store.saveRec(id); recs.set(r.id, keep); store.saveRec(r.id); if (cur === id) cur = r.id;
    if (p) { delete plans[id]; plans[r.id] ??= { count: p.count, file: p.file, at: p.at, date: r.end, sale: null, waste: null }; savePlans(); }
  }
}
const upAt = new Map(), justNow = t => Date.now() - (t || 0) < 18e5; // รายงานที่เพิ่งอัปโหลด
function settle(r, c) { const old = plans[r.id]; plans[r.id] = { sale: old?.sale ?? null, waste: old?.waste ?? null, ...(old?.auto && { auto: old.auto }), ...(old?.sys && { sys: old.sys }), ...(old?.from && { from: old.from }), ...(old?.base && { base: old.base }), count: c.count, file: c.file, at: c.at, date: r.end }; }
function recount(center, date) { const st = orders[center]?.stock; if (st) for (const n in st) if (st[n].d <= date) delete st[n]; } // นับใหม่ทั้งร้านแล้ว ยอดที่พิมพ์ก่อนหน้าไม่ใช้
function attach(got = []) {
  let hit = false; const plan = location.hash !== '#order';
  for (const r of recs.values()) { // แบบเดิมเก็บ Closing ของวันหลังไว้กับรายงานเก่า
    const p = plans[r.id], k = '~' + r.center; if (!p || !(p.date > r.end)) continue;
    if (!(plans[k]?.date >= p.date)) plans[k] = { count: p.count, file: p.file, at: p.at, date: p.date }; delete plans[r.id]; hit = true;
  }
  const r = rec();
  if (pending && r?.start && r.end) {
    const c = pending, d = closeDay(); pending = null; hit = true;
    if (r.end >= d || plan && (got.includes(r) || justNow(upAt.get(r.id)))) settle(r, c); else plans['~' + r.center] = { ...c, date: d };
    recount(r.center, r.end >= d ? r.end : d); pView = 'all';
  }
  for (const r of [...recs.values()].sort(byDate).filter((r, i, a) => r.end && a.findIndex(x => x.center === r.center) === i)) { // รายงานล่าสุดของแต่ละร้าน
    const k = '~' + r.center, w = plans[k]; if (!w) continue; const now = got.includes(r) && justNow(w.at);
    if (r.end === w.date || now && (r.end > w.date || plan)) settle(r, w); else if (r.end < w.date) continue;
    delete plans[k]; hit = true;
  }
  if (hit) savePlans();
}
function emptyText(plan, r, mix, order) {
  if (!$('ePlate')) { const c = $('plate').cloneNode(true); c.id = 'ePlate'; $('empty').append(c); plate(c, { food: {}, paper: {}, total: { pct: null, target: COGS.TARGETS.total } }); } // หน้าปัดว่าง รอไฟล์
  const nb = a => a.map(x => `<span class="nb">${esc(x)}</span>`).join(' ');
  $('ePlate').hidden = !!(mix || order); $('eTwo').hidden = !plan; $('eDrop').textContent = 'เลือกไฟล์ หรือลากมาวางที่นี่';
  if (mix) {
    $('eHead').innerHTML = nb(['วางรายงานขาย', 'แล้วดูว่าอะไรขายดี']); $('eLead').textContent = 'สรุป Top by Flavour และ Top by Protein พร้อมสัดส่วนให้จากไฟล์เดียว';
    $('eNote').textContent = 'รายงานขายจากระบบ (.xlsx, .xls, .csv) ที่มีหัวตาราง Name และ Quantity Sold'; return;
  }
  if (order) {
    $('eHead').innerHTML = nb(['วางไฟล์สต็อก', 'แล้วรู้ว่าต้องสั่งอะไร']); $('eLead').textContent = 'คำนวณจากของที่เหลือ ยอดใช้ต่อวัน และรอบส่งของแต่ละหมวด บอกทั้งจำนวนและเวลาตัดรอบ';
    $('eNote').textContent = 'All Items Status by Cost Center จาก myInventory (.xlsx, .xls, .csv) มีไฟล์ Closing ล่าสุดด้วยยิ่งแม่น'; return;
  }
  if (!plan) {
    $('eHead').innerHTML = nb(['วางไฟล์สต็อก', 'แล้วดู COG ได้ทันที']); $('eLead').textContent = 'รู้ว่าต้นทุนเกินเป้าเท่าไหร่ และรายการไหนของหายหรือของเกิน จากรายงานไฟล์เดียว';
    $('eNote').textContent = 'All Items Status by Cost Center จาก myInventory (.xlsx, .xls, .csv) เลือกหลายไฟล์พร้อมกันได้'; return;
  }
  const w = waitOf(r), c = r ? w : pending, all = r && !w, li = (ok, t, s) => `<li${ok ? ' class="ok"' : ''}><b>${esc(t)}</b><span>${s}</span></li>`, dated = r?.start && r.end;
  $('eHead').innerHTML = nb(c || all ? ['เหลืออีกไฟล์เดียว', 'ก็เห็น COG'] : ['วาง 2 ไฟล์', 'แล้วดู COG วันนี้']);
  $('eLead').textContent = r && !dated ? 'รายงานที่เปิดอยู่ไม่มีช่วงวันที่ ใช้คำนวณหน้านี้ไม่ได้ อัปโหลด All Items ที่มีวันที่' : 'ดูได้ทั้งวันนี้วันเดียว และตั้งแต่วันที่ 1 ถึงวันนี้ ไม่ต้องรอระบบตัดสต็อก';
  $('eNote').textContent = 'เลือกพร้อมกันสองไฟล์ได้ (.xlsx, .xls, .csv)';
  $('eTwo').innerHTML = (all && dated ? li(1, 'All Items Status by Cost Center', esc(`${span(r)} · ${r.center}`)) : li(0, 'All Items Status by Cost Center', w ? `ช่วง ${esc(brief(w.date.slice(0, 8) + '01', w.date))}` : 'ช่วงวันที่ 1 ถึงวันนี้'))
    + (c ? li(1, 'Closing (InventoryDetails)', `${c.count.length} รายการ${w ? ` · นับ ${esc(short(w.date))}` : ''}${w && dated ? ` <button type="button" class="btn" data-same>ไฟล์นี้นับวันที่ ${esc(short(r.end))}</button>` : ''}`) : li(0, 'Closing (InventoryDetails)', all && dated ? `นับสิ้นวันที่ ${esc(short(r.end))}` : 'นับสิ้นวันนี้'));
}
$('eTwo').addEventListener('click', e => { const r = rec(), w = waitOf(r); if (!('same' in e.target.dataset) || !w) return; settle(r, w); delete plans['~' + r.center]; savePlans(); notice(''); render(); });

// ยอดของวันแรกถึงวันก่อน from: จากยอดขายรายวัน หรือจากรายงานวันก่อนที่เคยใส่ยอดไว้
function earlier(r, from) {
  if (!(from > r.start)) return null; const last = COGS.addDays(from, -1), t = link && sheetOf(r)?.t;
  if (t && !t.ready && t.last === last) return { sale: t.sale, waste: t.blank ? null : t.waste };
  const q = [...recs.values()].find(x => x.center === r.center && x.start === r.start && x.end === last), m = q && money(q).total; return m?.sale > 0 ? m : null;
}
// รู้ยอดช่วงเดียวก็หาอีกช่วงให้: วันนี้ + ก่อนหน้า = 1–วันนี้ ค่าที่พิมพ์หรือดึงมาตรง ๆ มาก่อนเสมอ
function money(r) {
  const p = pairOf(r), from = p?.from || r.end, whole = from === r.start, was = earlier(r, from), r2 = v => Math.round(v * 100) / 100, day = {}, total = {};
  for (const k of ['sale', 'waste']) {
    const d = p?.[k] ?? null, t = r.auto?.to && r.auto[k] ? null : r[k] ?? null, b = was?.[k] ?? null;
    total[k] = t ?? (whole ? d : d != null && b != null ? r2(d + b) : null); day[k] = d ?? (whole ? t : t != null && b != null && t >= b ? r2(t - b) : null);
    if (k === 'sale') for (const o of [day, total]) if (!(o.sale > 0)) o.sale = null;
  }
  if (total.waste == null) { const auto = r.items.reduce((t, i) => t + i.usage * i.price, 0); if (auto > 0) total.waste = r2(auto); }
  return { day, total, was };
}
function planCalc(r, p) {
  const q = [...recs.values()].filter(x => x.center === r.center && x.start === r.start && x.end < r.end).sort(byDate)[0], c = pairOf(q), prev = q ? (c ? COGS.counted(withBase(q, c), c.count) : q) : null, own = withBase(r, p), run = m => COGS.today(own, p.count, { prev, sys: p.sys, money: m }, cfg);
  F = run({}); let save = false;
  if (F.sys && JSON.stringify(F.sys) !== JSON.stringify(p.sys)) { p.sys = F.sys; save = true; } // จำยอดก่อนระบบลงยอดนับ เผื่ออัปโหลดรายงานฉบับหลังลงแล้วทับ
  if (p.from !== F.from) { if ((p.from || r.end) !== F.from) { p.sale = p.waste = null; delete p.auto; } p.from = F.from; save = true; syncSheet(r, p); }
  if (save) savePlans();
  F.money = money(r); F = Object.assign(run(F.money), { money: F.money });
}
const pNow = () => pMode === 'total' || !F.day && pMode !== 'day' ? 'total' : 'day', near = v => v >= 20 ? Math.round(v) : Math.round(v * 100) / 100;
function planPage(r, p) { planCalc(r, p); planTop(r, p); planPick(); planTable(); }
function planTop(r, p) {
  const m = pNow(), S = F[m], M = F.money, dayT = brief(F.from, r.end), allT = brief(r.start, r.end), solo = F.days === 1, t = S?.line.total;
  $('pWhere').textContent = [r.center, `All Items ${allT}`, `Closing ${F.matched} รายการ`, ownText(F.total)].filter(Boolean).join(' · ');
  $('pMode').hidden = solo; $('pMode').innerHTML = [['day', `วันเดียว ${span({ start: F.from, end: r.end })}`], ['total', `สะสม ${span(r)}`]].filter(x => !solo || x[0] === 'day').map(([v, x]) => `<option value="${v}"${v === m ? ' selected' : ''}>${esc(v === 'day' && F.span > 1 ? x.replace('วันเดียว', `${F.span} วัน`) : x)}</option>`).join('');
  $('pHead').innerHTML = (!S ? ['ยังแยกวันเดียว', 'จากไฟล์นี้ไม่ได้'] : t.pct == null ? [`ใช้ของไป ${b0(t.baht)} บาท`, 'ใส่ยอดขายเพื่อดูเป็น %']
    : [`COG ${pc(t.pct)}`, t.over ? `เกินเป้า ${N2.format(t.pct - t.target)} จุด` : `อยู่ในเป้า ${t.target}%`]).map(x => `<span class="nb">${esc(x)}</span>`).join(' ');
  const yest = COGS.addDays(r.end, -1), old = m === 'total' && F.day && S.sale > M.day.sale && M.day.sale ? (t.baht - F.day.line.total.baht) / (S.sale - M.day.sale) * 100 : null;
  $('pLead').textContent = !S ? `All Items ชุดนี้รวมยอดนับของวันที่ ${short(r.end)} ไปแล้ว อัปโหลด All Items ${brief(r.start, yest)} เพิ่มอีกไฟล์ เว็บจะหักให้เหลือวันเดียว`
    : t.pct == null ? '' : `ใช้ของไป ${b0(t.baht)} บาท จากยอดขาย ${b0(S.sale)} บาท${old == null ? '' : ` ก่อนวันนี้อยู่ที่ ${pc(old)}`}`;
  // ของที่ทำให้ตัวเลขเพี้ยน: บอกผลต่อ COG และพาไปดูรายการ
  const key = m === 'day' ? 'dayFlag' : 'flag', neg = F.rows.filter(x => x[key] === 'neg' && x.bucket !== 'none'), negB = neg.reduce((s, x) => s - x[m === 'day' ? 'dayB' : 'useB'], 0), miss = F.rows.filter(x => x[key] === 'miss');
  const warn = !S ? [] : [negB >= 300 ? `มี ${neg.length} รายการนับได้มากกว่าของที่ควรเหลือ รวม ${b0(negB)} บาท COG จึงต่ำกว่าจริง ตรวจว่านับเกิน หรือ All Items ยังไม่รวมของที่เข้าวันนี้` : '',
    miss.length ? `มี ${miss.length} รายการไม่อยู่ในไฟล์ Closing จึงยังไม่รวมที่ใช้วันนี้` : '', F.extra.length ? `มี ${F.extra.length} รายการใน Closing ที่ไม่มีใน All Items ตรวจว่าเป็นไฟล์ของร้านเดียวกัน` : ''].filter(Boolean);
  $('pWarn').hidden = !warn.length; $('pWarn').innerHTML = `<div class="glass warn"><div>${warn.map(x => `<p>${esc(x)}</p>`).join('')}</div>${neg.length || miss.length ? '<button type="button" class="btn dark" id="pGo">ดูรายการ</button>' : ''}</div>`;
  if (!$('pPlate')) { const c = $('plate').cloneNode(true); c.id = 'pPlate'; $('pGrid').append(c); }
  const L = S || F.total; $('pPlate').hidden = !S; $('pLines').parentNode.hidden = !S; plate($('pPlate'), L.line); $('pLines').innerHTML = linesHTML(L.lines);
  const put = (id, v) => { if (document.activeElement !== $(id)) $(id).value = v == null ? '' : N2.format(v); };
  put('pSale', M.day.sale); put('pWaste', M.day.waste); put('pSaleT', M.total.sale); put('pWasteT', M.total.waste);
  $('pSaleL').textContent = `ยอดขาย ${dayT}`; $('pWasteL').textContent = `Waste ${dayT}`; $('pSaleTL').textContent = `ยอดขาย ${allT}`; $('pWasteTL').textContent = `Waste ${allT}`;
  for (const id of ['pSaleT', 'pWasteT']) $(id).parentNode.hidden = solo; for (const id of ['pSale', 'pWaste']) $(id).parentNode.hidden = !F.day;
  const viaDay = m === 'day' || !!M.was && !!F.day; $('pSale').classList.toggle('need', viaDay && !M.day.sale); $('pSaleT').classList.toggle('need', !viaDay && !M.total.sale); // เน้นช่องเดียวที่ต้องใส่สำหรับช่วงที่ดูอยู่
  $('pNote').innerHTML = (M.was && link && !M.day.sale ? [`ยอดขายรายวันมีถึง ${esc(short(COGS.addDays(F.from, -1)))} พิมพ์ยอด ${esc(dayT)} แล้วเว็บรวมเป็น ${esc(allT)} ให้เอง <button type="button" data-gs="again">ดึงใหม่</button>`]
    : link && (r.sale == null || r.auto?.to && r.auto.sale) && M.total.sale && M.was ? [`รวมยอด ${esc(allT)} จากยอดขายรายวันกับยอดที่พิมพ์ให้แล้ว`] : sheetNote(r, sheetOf(r), true)).map(x => `<span>${x}</span>`).join('');

  const cell = l => `<td>${l.pct == null ? '–' : pc(l.pct)}<small>${l.baht == null ? 'ยังไม่ใส่' : b0(l.baht)}</small></td>`, cols = [F.day && [dayT, F.day], !solo && [allT, F.total]].filter(Boolean);
  $('psum').innerHTML = `<thead><tr><th><span class="sr">รายการ</span></th>${cols.map(([x]) => `<th scope="col">${esc(x)}</th>`).join('')}<th scope="col">Target</th></tr></thead><tbody><tr><th scope="row">ยอดขาย</th>${cols.map(([, a]) => `<td>${a.sale ? b0(a.sale) : 'ยังไม่ใส่'}</td>`).join('')}<td></td></tr>${F.total.lines.map((l, i) =>
    `<tr class="${l.key}"><th scope="row">${ROW[l.key]}</th>${cols.map(([, a]) => cell(a.lines[i])).join('')}<td>${l.target}%</td></tr>`).join('')}</tbody>`;
  const n = F.rows.filter(x => listed(x) && x[key]).length, [v1, v2] = $('pView').children;
  v1.textContent = `ทั้งหมด ${F.rows.filter(listed).length}`; v2.textContent = `ควรตรวจ ${n}`;
  for (const b of [v1, v2]) b.setAttribute('aria-pressed', b.dataset.v === pView);
  $('pItems').hidden = !S;
}
const TAG = { neg: 'นับได้มากกว่าของที่ควรเหลือ', low: 'ใช้น้อยผิดปกติ ควรนับซ้ำ', high: 'ใช้มากผิดปกติ ควรนับซ้ำ', miss: 'ไม่อยู่ในไฟล์ Closing' };
const listed = x => x.counted || x.use > 0 || x.avg > 0;
function planPick() {
  const q = $('pq').value.trim().toLowerCase(), day = pNow() === 'day', k = day ? 'dayB' : 'useB', f = day ? 'dayFlag' : 'flag';
  pRows = F.rows.filter(x => listed(x) && (q ? x.item.toLowerCase().includes(q) : pView === 'all' || x[f]));
  if ($('pSort').value !== 'group') pRows.sort((a, b) => b[k] - a[k]);
}
function planTable() {
  const day = pNow() === 'day', S = F[day ? 'day' : 'total']; if (!S) return; const f = day ? 'dayFlag' : 'flag', k = day ? 'dayB' : 'useB', u = x => ` <small>${esc(x.unit.split('(')[0])}</small>`;
  const head = day ? ['ก่อนนับ', 'Closing', 'ปกติวันละ'] : ['ยกมา', 'Receive', 'Closing'], cells = x => (day ? [x.before, x.close, near(x.avg)] : [x.open, x.recv, x.close]).map(v => `<td>${qty(v)}</td>`).join('');
  $('plist').innerHTML = `<thead><tr><th class="nm l">Item</th><th class="d">ใช้ไป</th><th class="c">Use (บาท)</th><th class="c">% ยอดขาย</th>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${pRows.map(x =>
    `<tr><td class="nm l">${esc(x.item)}${x[f] ? `<span class="tag">${TAG[x[f]]}</span>` : ''}</td><td class="d">${qty(day ? x.day : x.use)}${u(x)}</td><td class="c${x[k] <= -1 ? ' o' : ''}">${b0(x[k])}</td><td class="c">${S.sale ? pc(x[k] / S.sale * 100) : '–'}</td>${cells(x)}</tr>`).join('') || `<tr><td class="l" colspan="7">${pView === 'fix' && !$('pq').value ? 'ไม่มีรายการที่ต้องตรวจ' : 'ไม่พบรายการ'}</td></tr>`}</tbody>`;
}
function planRefresh() { const r = rec(), p = pairOf(r); syncSheet(r, p); planCalc(r, p); planTop(r, p); planPick(); planTable(); savePlans(); }
const planTurn = () => { const r = rec(), p = pairOf(r); if (p && F) { planTop(r, p); planPick(); planTable(); } };
$('pInputs').addEventListener('submit', e => e.preventDefault());
$('pInputs').addEventListener('input', e => { // ช่องของวันเดียวเก็บกับคู่ไฟล์ ช่อง 1–วันนี้คือยอดเดียวกับแท็บผลจากรายงาน
  const r = rec(), p = pairOf(r), id = e.target.id, all = id.endsWith('T'), k = id.startsWith('pSale') ? 'sale' : 'waste', raw = e.target.value.trim(), v = COGS.num(raw), o = all ? r : p;
  o[k] = raw === '' || (k === 'sale' && !(v > 0)) ? null : v; if (o.auto) o.auto[k] = 0;
  if (all) { const x = cur; later('periods/' + x, () => store.saveRec(x)); } ver++; planRefresh(); drawn.plan = ver;
});
$('pInputs').addEventListener('focusout', () => setTimeout(() => pairOf(rec()) && F && !$('ptop').hidden && planTop(rec(), pairOf(rec()))));
$('pInputs').addEventListener('keydown', e => { if (e.key !== 'Enter' || !e.target.matches('input')) return; e.preventDefault(); e.target.blur(); });
$('pMode').addEventListener('change', e => { pMode = e.target.value; pView = 'all'; planTurn(); });
$('pWarn').addEventListener('click', e => { if (e.target.id !== 'pGo') return; pView = 'fix'; $('pq').value = ''; planTurn(); $('pItems').scrollIntoView({ behavior: glide(), block: 'start' }); });
$('pView').addEventListener('click', e => { if (e.target.dataset.v) { pView = e.target.dataset.v; pick(e.target, () => { $('pq').value = ''; planTurn(); }); } });
for (const id of ['pq', 'pSort']) $(id).addEventListener('input', () => { planPick(); planTable(); });
$('pDel').addEventListener('click', e => again(e.currentTarget, 'กดอีกครั้งเพื่อเอาออก', () => { delete plans[cur]; savePlans(); notice(''); render(); scrollTo({ top: 0 }); }));
addEventListener('hashchange', () => { linkFromHash(); marks(); soon(() => { render(true); scrollTo({ top: 0 }); }); });
document.querySelector('.tabs').addEventListener('click', () => notice(''));

/* ---------- แท็บ Top ขายดี ---------- */
let mixes = {}, mixCur = null, mixSort = 'qty';
try { mixes = JSON.parse(localStorage.getItem('cogs-web:mix') || '{}') || {}; } catch {}
const saveMix = () => { try { localStorage.setItem('cogs-web:mix', JSON.stringify(mixes)); } catch {} };
const mixRec = () => mixes[mixCur] || Object.values(mixes).sort(byDate)[0] || null;
function mixPage(m) {
  const all = Object.values(mixes).sort(byDate), many = new Set(all.map(x => x.center)).size > 1; mixCur = m.id;
  $('period').innerHTML = all.map(x => `<option value="${esc(x.id)}"${x === m ? ' selected' : ''}>${esc(span(x) + (many ? ' · ' + x.center : ''))}</option>`).join('');
  $('mWhere').textContent = [m.center, span(m)].filter(Boolean).join(' · ');
  const best = a => [...a].sort((x, y) => y.qty - x.qty)[0], share = (q, t) => t > 0 ? q / t * 100 : null, whole = v => v == null ? '–' : v > 0 && v < .5 ? '&lt;1%' : `${Math.round(v)}%`;
  const say = (a, t, w) => a.length && t > 0 ? `<span class="nb">${esc(best(a).name)}</span> <span class="nb">${w} ${whole(share(best(a).qty, t))}</span>` : '';
  $('mHead').innerHTML = say(m.flavours, m.flavourTotal, 'ขายดีสุด') || say(m.proteins, m.proteinTotal, 'ขายดีสุด');
  const table = (el, title, a, t) => {
    const top = best(a)?.qty || 1, rows = [...a].sort((x, y) => mixSort === 'name' ? x.name.localeCompare(y.name) : y.qty - x.qty || x.name.localeCompare(y.name));
    el.innerHTML = `<thead><tr><th scope="col">${title}</th><th scope="col">${b0(t)}</th><th><span class="sr">สัดส่วน</span></th></tr></thead><tbody>${rows.map(x =>
      `<tr><th scope="row">${esc(x.name)}<i style="width:${Math.max(0, x.qty) / top * 100}%"></i></th><td>${b0(x.qty)}</td><td>${whole(share(x.qty, t))}</td></tr>`).join('') || '<tr><td colspan="3">ไม่พบในไฟล์นี้</td></tr>'}</tbody>`;
  };
  table($('mFlav'), 'Top by Flavour', m.flavours, m.flavourTotal); table($('mProt'), 'Top by Protein', m.proteins, m.proteinTotal);
  dayTable(m);
  const other = m.flavourTotal - m.flavours.reduce((t, x) => t + x.qty, 0);
  $('mFlavN').textContent = other >= 1 && m.flavours.length ? `ยอดรวมมีตัวเลือกอื่นที่ไม่ใช่รสชาติอยู่ ${b0(other)} ครั้ง` : '';
  $('mProtN').textContent = m.missing.length ? `ไม่พบ ${m.missing.join(', ')} ในไฟล์นี้` : '';
  document.querySelectorAll('#mSort button').forEach(b => b.setAttribute('aria-pressed', b.dataset.s === mixSort));
}
// ขายเฉลี่ยต่อวัน เรียงตามใบเตรียมของเสมอ รอบที่บันทึกไว้ก่อนมีตารางนี้ยังไม่มีข้อมูล ต้องอ่านไฟล์ใหม่
function dayTable(m) {
  const days = m.start && m.end ? Math.round((Date.parse(m.end) - Date.parse(m.start)) / 864e5) + 1 : 0, w = COGS.weekSplit(m.start, m.end) || m.week, st = m.sides && days ? weekOf(m) : null;
  const each = v => v == null ? '–' : new Intl.NumberFormat('en-US', { maximumFractionDigits: v < 1 ? 1 : 0 }).format(v), most = Math.max(1, ...(m.sides || []).map(x => x.qty ?? 0));
  const cell = (x, k) => `<td class="w">${x.qty == null || !w ? (st?.busy ? '…' : '–') : each(w.per[k] == null ? null : x.qty * w.per[k])}</td>`, tag = k => w?.real ? (w.n[k] ? `${w.n[k]} วัน` : '–') : 'ประเมิน';
  $('mDay').innerHTML = `<thead><tr><th scope="col">ขายวันละ</th><th scope="col">ทุกวัน<small>${days ? `${days} วัน` : '–'}</small></th><th scope="col">จ.–พฤ.<small>${tag(0)}</small></th><th scope="col">ศ.–อา.<small>${tag(1)}</small></th></tr></thead><tbody>${m.sides ? m.sides.map(x =>
    `<tr><th scope="row">${esc(x.name)}<small>รวม ${x.qty == null ? '–' : b0(x.qty)}</small><i style="width:${Math.max(0, x.qty ?? 0) / most * 100}%"></i></th><td>${each(x.qty == null || !days ? null : x.qty / days)}</td>${cell(x, 0)}${cell(x, 1)}</tr>`).join('') : '<tr><td colspan="4">อัปโหลดรายงานรอบนี้อีกครั้ง เพื่อดูยอดต่อวัน</td></tr>'}</tbody>`;
  $('mDayN').textContent = !w && st && !st.busy ? { who: 'ไม่รู้จักสาขาในไฟล์นี้ จึงแยก จ.–พฤ. กับ ศ.–อา. ไม่ได้', few: 'ยอดขายรายวันของช่วงนี้ยังไม่ครบพอ จึงแยก จ.–พฤ. กับ ศ.–อา. ไม่ได้' }[st.why] || 'ดึงยอดขายรายวันไม่ได้ จึงยังแยก จ.–พฤ. กับ ศ.–อา. ไม่ได้ ลองรีเฟรชอีกครั้ง' : '';
}
// รายงานขายไม่แยกรายวัน จึงแบ่งตามยอดขายรายวันของสาขา ชื่อร้านในไฟล์บอกสาขาให้เอง ไม่ต้องพิมพ์
const weeks = new Map();
const weekOf = m => split(m, m.id, w => { if (mixes[m.id]) { mixes[m.id].week = w; saveMix(); } }, () => location.hash === '#mix' && mixCur === m.id && mixes[m.id] && dayTable(mixes[m.id]));
function split(m, id, keep, redraw) {
  if (COGS.weekSplit(m.start, m.end)) return null;
  let s = weeks.get(id); if (s) return s;
  weeks.set(id, s = { busy: true });
  (async () => {
    const b = dirOf(m.center), got = b && sheetId ? { id: sheetId, tab: b.t, sure: true } : await BRANCH.open(m.center).then(g => g && { id: g.id, tab: g.hit.t, sure: true }) || (tabOf(m.center) && { id: link.id, tab: tabOf(m.center) });
    if (!got) return 'who';
    const t = await SALES.reader(got.id, SALES.web)(got.tab, m.center, m.start, m.end); if (!t.mine && !got.sure) return 'who';
    const w = COGS.weekSplit(m.start, m.end, t.days); if (!w) return 'few';
    keep(w);
  })().catch(e => e?.code === 'tab' || e?.code === 'year' ? 'few' : 'net').then(why => { s.busy = false; s.why = why; redraw(); });
  return s;
}
$('mSort').addEventListener('click', e => { if (e.target.dataset.s) { mixSort = e.target.dataset.s; pick(e.target, () => mixRec() && mixPage(mixRec())); } });
$('mDel').addEventListener('click', e => again(e.currentTarget, 'กดอีกครั้งเพื่อลบ', () => { delete mixes[mixCur]; mixCur = null; saveMix(); notice(''); render(); scrollTo({ top: 0 }); }));

/* ---------- แท็บสั่งของ ---------- */
// orders[ชื่อร้าน] = {stock, pend, pack, rounds, sent, draft, rate, buf, week} ค่าที่คนใส่ เก็บในเบราว์เซอร์ (ตัวคำนวณอยู่ใน order.js)
let orders = {}, O = null, oCat = '', oAll = new Set(), oEdit = '', oPick = {}, oRows = [], oOpen = new Set(), oPut = null;
try { orders = JSON.parse(localStorage.getItem('cogs-web:order') || '{}') || {}; } catch {}
const saveOrders = () => { try { localStorage.setItem('cogs-web:order', JSON.stringify(orders)); } catch { notice('เบราว์เซอร์นี้ไม่ให้บันทึกข้อมูล รายการที่สั่งแล้วจะหายเมื่อปิดหน้า', true); } };
const WD = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'], WDL = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัส', 'ศุกร์', 'เสาร์'], oDay = d => `${WD[ORDER.dow(d)]} ${short(d)}`;
const oRel = d => d === O.at.d ? 'วันนี้' : d === ORDER.add(O.at.d, 1) ? 'พรุ่งนี้' : oDay(d), oBy = c => `${oRel(c.slot.order)}${c.cut ? ` ก่อน ${c.cut}` : ''}`;
// ใช้รายงานล่าสุดของร้านที่เลือกอยู่เสมอ ถึงจะเปิดดูรอบเก่าในแท็บอื่น
const orderBase = () => { const c = rec()?.center; return [...recs.values()].filter(r => r.center === c && r.start && r.end).sort(byDate)[0] || null; };
const oState = () => { const s = orders[orderBase().center] ??= {}; for (const k of ['stock', 'pend', 'pack', 'rounds', 'draft', 'rate']) s[k] ??= {}; s.sent ??= []; s.buf ??= 1; for (const k in s.rounds) if (ORDER.stale(k, s.rounds[k])) delete s.rounds[k]; return s; };
function orderCalc() {
  const raw = orderBase(), st = oState(), w1 = waitOf(raw), p = w1?.date > raw.end ? w1 : null, pair = pairOf(raw), base = pair ? COGS.counted(withBase(raw, pair), pair.count) : raw, at = ORDER.now(Date.now());
  const w = COGS.weekSplit(base.start, base.end) || (st.week?.id === base.id ? st.week.w : null); if (!w) split(base, 'o:' + base.id, w => { st.week = { id: base.id, w }; saveOrders(); }, () => location.hash === '#order' && orderPage());
  O = ORDER.build({ base, count: p ? { date: p.date, list: p.count } : null, olds: [...recs.values()].filter(r => r.center === base.center && r.id !== base.id && (r.end || '') < base.end).sort(byDate), st, week: w, at, pick: oPick, pace: COGS.pace(base, mates(raw)) });
  O.base = base; O.plan = p || pair;
  oRows = O.cards.flatMap(c => c.rows.map(r => { const d = c.slot && st.draft[`${c.id}|${c.slot.arrive}`]?.[r.item]; return Object.assign(r, { card: c, own: d != null, order: c.slot ? d ?? r.qty : 0 }); }));
}
const oN = c => c.rows.filter(r => r.order > 0).length;
function orderPage() {
  if (!orderBase()) { $('omain').hidden = true; return notice('รายงานนี้ไม่มีช่วงวันที่ จึงคำนวณของที่ต้องสั่งไม่ได้', true); }
  const el = document.activeElement; if (el?.closest?.('#oList') && el.matches('input') && $('oList').contains(el)) return orderRefresh();
  const st = oState(), day = ORDER.now(Date.now()).d; // ทิ้งของเก่าที่ไม่ใช้แล้ว
  st.sent = st.sent.filter(o => o.arrive > ORDER.add(day, -45)); for (const k in st.draft) if (k.split('|')[1] < day) delete st.draft[k];
  orderCalc(); orderTop(); orderList();
  const shops = [...new Set([...recs.values()].map(r => r.center))]; $('pickBox').hidden = shops.length < 2;
  if (shops.length > 1) $('period').innerHTML = shops.map(c => { const r = [...recs.values()].filter(r => r.center === c).sort(byDate)[0]; return `<option value="${esc(r.id)}"${c === O.base.center ? ' selected' : ''}>${esc(c)}</option>`; }).join('');
}
function orderTop() {
  const st = oState(), from = O.plan ? O.plan.date : O.base.end, yest = ORDER.add(O.at.d, -1), live = O.cards.filter(c => c.slot), due = live.filter(c => c.slot.order === O.at.d && oN(c)), n = due.reduce((t, c) => t + oN(c), 0);
  $('oWhere').textContent = [O.base.center, `วันนี้ ${oDay(O.at.d)}`, `ใช้ยอดนับ ${short(from)}`].join(' · ');
  const next = live.filter(c => c.slot.order > O.at.d && oN(c)).sort((a, b) => (a.slot.order + a.cut).localeCompare(b.slot.order + b.cut))[0], doneToday = st.sent.some(o => !o.pasted && ORDER.now(o.t).d === O.at.d);
  $('oHead').innerHTML = (n ? ['วันนี้ต้องสั่ง', `${n} รายการ`] : doneToday ? ['สั่งของวันนี้', 'ครบแล้ว'] : ['วันนี้ไม่มีของ', 'ที่ต้องสั่ง']).map(x => `<span class="nb">${x}</span>`).join(' ');
  $('oLead').textContent = [n ? due.sort((a, b) => (a.cut || '99').localeCompare(b.cut || '99')).map(c => `${c.name}${c.cut ? ` ก่อน ${c.cut}` : ''}`).join(' · ') : next ? `รอบถัดไป ${next.name} สั่ง${oBy(next)}` : '', Math.abs(O.ratio - 1) >= .05 ? `คิดให้ ศ.–อา. ใช้${O.ratio > 1 ? 'มากกว่า' : 'น้อยกว่า'} จ.–พฤ. ${sign(nf(1).format(O.ratio > 1 ? O.ratio : 1 / O.ratio))} เท่าตามยอดขาย` : ''].filter(Boolean).join('\n');
  $('oStale').hidden = from >= yest; $('oStale').textContent = `ยอดเหลือที่ขึ้นต้นด้วย ~ เป็นค่าประมาณ เพราะนับไว้ตั้งแต่ ${short(from)} อัปโหลดไฟล์ Closing ล่าสุด หรือพิมพ์ยอดที่นับได้ทับ`;
  $('oDateL').hidden = !O.plan; if (O.plan && document.activeElement !== $('oDate')) { $('oDate').min = O.base.end; $('oDate').value = O.plan.date; } $('oBuf').value = st.buf;
  const cats = ORDER.CATS.map((t, i) => [i, t, O.cards.filter(c => c.cat === i)]).filter(x => x[2].length), sum = a => a.reduce((t, c) => t + oN(c), 0), html = [['', 'ทุกหมวด', O.cards], ...cats].map(([v, t, a]) => [v, t, sum(a)]);
  const key = html.map(x => x[1]).join(); if ($('oCats').dataset.k !== key) { $('oCats').dataset.k = key; $('oCats').innerHTML = html.map(([v, t]) => `<button type="button" data-c="${v}" aria-pressed="${String(v) === oCat}">${esc(t)}<small></small></button>`).join(''); }
  [...$('oCats').children].forEach((b, i) => { b.querySelector('small').textContent = html[i][2]; });
}
const oLast = r => r.rate <= 0 ? '–' : r.lasts >= 90 ? '90+ วัน' : r.until ? short(r.until) : 'หมดแล้ว';
const oUnit = r => esc(r.unit.split('(')[0]);
const oRate = v => qty(v >= 100 ? Math.round(v) : v >= 1 ? Math.round(v * 10) / 10 : Math.round(v * 100) / 100), oAsk = r => r.short && !r.pend; // ของขาดเพราะยังไม่รู้ว่าสั่งอะไรไว้บ้าง
const oq = v => sign(new Intl.NumberFormat('en-US', { maximumFractionDigits: 3 }).format(v)); // ขั้นต่ำบางตัวมีทศนิยม 3 ตำแหน่ง
const oText = r => ({ left: (r.about ? '~' : '') + qty(near(r.left)), pend: oq(r.auto), pack: oq(r.pack), rate: r.rate > 0 ? oRate(r.rate) : '–', last: oLast(r), sum: r.order > 0 && r.pack !== 1 ? `${qty(r.order / r.pack)} × ${oq(r.pack)}` : '' });
const oTag = r => oAsk(r) ? 'สั่งไว้แล้วเท่าไร' : r.short ? 'หมดก่อนของเข้า' : r.from === 'old' ? 'ใช้ยอดจากรอบก่อน' : '';
function orderRow(r, i) {
  const t = oText(r), v = x => x == null ? '' : esc(oq(x)), st = oState(), own = r.typed ? st.stock[r.item].v : null, inp = (k, val, ph, label) => `<input data-k="${k}"${k === 'pend' && oAsk(r) ? ' class="need"' : ''} inputmode="decimal" autocomplete="off" value="${val}" placeholder="${esc(ph)}" aria-label="${label} ${esc(r.item)}">`;
  return `<tr data-i="${i}"><th scope="row" class="nm">${esc(r.item)}<span class="tag"${oTag(r) ? '' : ' hidden'}>${oTag(r)}</span></th><td data-l="เหลือ">${inp('left', v(own), t.left, 'เหลือ')}</td><td data-l="สั่งไว้แล้ว">${inp('pend', r.mine ? v(r.pend) : '', t.pend, 'สั่งไว้แล้ว')}</td><td data-l="ใช้วันละ" class="rt">${t.rate}</td><td data-l="พอถึง" class="la${r.short ? ' o' : ''}">${t.last}</td><td data-l="สั่งทีละ">${inp('pack', r.packOwn ? v(r.pack) : '', t.pack, 'สั่งทีละ')}</td><td class="q" data-l="ควรสั่ง">${r.card.slot ? inp('order', r.own || r.order ? v(r.order) : '', '0', 'จำนวนที่สั่ง') : ''}<small>${oUnit(r)}<i>${t.sum}</i></small></td></tr>`;
}
const oShown = r => r.order > 0 || r.own || r.typed || r.short;
function orderCard(c) {
  const st = oState(), all = oAll.has(c.id), rows = c.rows.filter(r => all || oShown(r)), rest = c.rows.length - c.rows.filter(oShown).length, blind = c.rows.filter(r => !oShown(r) && !r.rate && !r.from).length, S = c.slot, today = S?.order === O.at.d, n = oN(c), edit = oEdit === c.id;
  return `<section class="glass band oc${today && n ? ' due' : ''}" data-r="${c.id}" aria-label="${esc(c.name)}">
    <div class="ocH"><div><h2>${esc(c.name)}</h2><p>${esc(ORDER.CATS[c.cat])}</p></div>${S ? `<dl><div class="by"><dt>สั่งภายใน</dt><dd>${oRel(S.order)}${c.cut ? ` <b>${c.cut}</b>` : ''}</dd></div><div><dt>ของเข้า</dt><dd><select data-slot aria-label="ของเข้า ${esc(c.name)}">${c.slots.map(s => `<option value="${s.arrive}"${s === S ? ' selected' : ''}>${oDay(s.arrive)}${s.late ? ' (เลยเวลาแล้ว)' : ''}</option>`).join('')}</select></dd></div><div><dt>คุมถึง</dt><dd>${oDay(c.cover)}</dd></div></dl>` : '<p class="none">ยังไม่ได้ตั้งวันของเข้า</p>'}</div>
    ${c.ask ? `<p class="ask">${esc(c.ask)} <span><button type="button" class="btn" data-yes>ถูกแล้ว</button> <button type="button" class="btn" data-edit>แก้รอบส่ง</button></span></p>` : ''}
    ${edit ? orderEdit(c) : ''}
    ${blind && !all ? `<p class="blind">รายงานไม่มียอดใช้ของ ${blind} รายการ จึงยังคิดให้ไม่ได้ กดดูทั้งหมด แล้วใส่ยอดที่นับได้ในช่องเหลือ</p>` : ''}
    ${rows.length ? `<table class="ot"><thead><tr><th scope="col" class="nm">Item</th><th scope="col">เหลือ</th><th scope="col">สั่งไว้แล้ว</th><th scope="col">ใช้วันละ</th><th scope="col">พอถึง</th><th scope="col">สั่งทีละ</th><th scope="col" class="q">ควรสั่ง</th></tr></thead><tbody>${rows.map(r => orderRow(r, oRows.indexOf(r))).join('')}</tbody></table>` : blind === c.rows.length ? '' : '<p class="ok">ของพอถึงรอบถัดไป ยังไม่ต้องสั่ง</p>'}
    ${orderSent(c)}
    <div class="row"><button type="button" class="btn main" data-save${n ? '' : ' hidden'}></button>${rest ? `<button type="button" class="btn" data-more aria-expanded="${all}">${all ? 'ซ่อนที่ยังไม่ต้องสั่ง' : `ดูทั้งหมด ${c.rows.length} รายการ`}</button>` : ''}<span class="grow"></span>${c.ask ? '' : `<button type="button" class="btn quiet" data-edit aria-expanded="${edit}">${edit ? 'เสร็จ' : 'แก้รอบส่ง'}</button>`}</div></section>`;
}
// ของที่สั่งแล้วแต่ยังไม่เข้า: เกิน 2 รอบให้ย่อไว้ในบรรทัดเดียว
const oWhat = (c, items) => { const a = c.rows.filter(r => items[r.item] > 0), u = new Set(a.map(oUnit)); return a.length && a.length <= 2 && u.size === 1 ? a.map(r => `${c.rows.length > 1 ? esc(ORDER.labelOf(r) || r.item) + ' ' : ''}${esc(oq(items[r.item]))}`).join(' · ') + ' ' + [...u][0] : `${Object.keys(items).length} รายการ`; };
function orderSent(c) {
  const a = c.sent, list = `<ul class="sent">${a.map(o => `<li><span>${a.length > 2 ? '' : '<b>สั่งแล้ว</b> '}เข้า ${oDay(o.arrive)} · ${oWhat(c, o.items)}${o.note ? ` <i>${esc(o.note)}</i>` : ''}</span><button type="button" class="btn quiet" data-undo="${o.t}">ยกเลิก</button></li>`).join('')}</ul>`;
  return a.length > 2 ? `<details class="sentAll" data-sent${oOpen.has(c.id) ? ' open' : ''}><summary><b>สั่งแล้ว</b> ${new Set(a.map(o => o.arrive)).size} รอบ เข้า ${oDay(a[0].arrive)} ถึง ${oDay(a.at(-1).arrive)}</summary>${list}</details>` : a.length ? list : '';
}
const orderEdit = c => `<div class="oe"><p>เลือกว่าของเข้าวันไหน และต้องสั่งล่วงหน้ากี่วัน</p><div>${[1, 2, 3, 4, 5, 6, 0].map(d => `<label>${WDL[d]}<select data-d="${d}"><option value="">ไม่มีส่ง</option>${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => `<option value="${n}"${c.days[d] === n ? ' selected' : ''}>${n ? `ก่อน ${n} วัน` : 'วันเดียวกัน'}</option>`).join('')}</select></label>`).join('')}<label>ตัดรอบเวลา<input type="time" data-cut value="${c.cut}"></label></div><p><label class="only"><input type="checkbox" class="sw" data-hol${c.hol ? ' checked' : ''}> ไม่ส่งวันหยุดนักขัตฤกษ์</label>${oState().rounds[c.id] ? '<button type="button" class="btn quiet" data-back>คืนค่าเดิม</button>' : ''}</p></div>`;
// รอบที่ตัดก่อนอยู่บน รอบที่ไม่มีอะไรต้องสั่งอยู่ท้าย
function orderList() {
  const at = c => c.slot ? c.slot.order + (c.cut || '99') : '9', list = O.cards.filter(c => oCat === '' || c.cat === +oCat).sort((a, b) => oCat === '' ? !oN(a) - !oN(b) || at(a).localeCompare(at(b)) : 0);
  $('oList').innerHTML = list.map(orderCard).join(''); orderSave();
}
const orderSave = () => document.querySelectorAll('#oList .oc').forEach(s => { const c = O.cards.find(c => c.id === s.dataset.r), n = oN(c), b = s.querySelector('[data-save]'); b.hidden = !n; if (!b.dataset.busy) b.textContent = `สั่งแล้ว บันทึก ${n} รายการ`; s.classList.toggle('due', !!n && c.slot.order === O.at.d); });
// ระหว่างพิมพ์: เปลี่ยนเฉพาะตัวเลข ไม่สร้างตารางใหม่
function orderRefresh() {
  orderCalc(); orderTop();
  document.querySelectorAll('#oList tr[data-i]').forEach(tr => {
    const r = oRows[tr.dataset.i], t = oText(r), tag = tr.querySelector('.tag'), i = k => tr.querySelector(`[data-k=${k}]`); if (!r) return;
    tag.hidden = !oTag(r); tag.textContent = oTag(r); tr.querySelector('.rt').textContent = t.rate; const la = tr.querySelector('.la'); la.textContent = t.last; la.classList.toggle('o', r.short); tr.querySelector('.q i').textContent = t.sum;
    for (const k of ['left', 'pend', 'pack']) i(k).placeholder = t[k]; i('pend').classList.toggle('need', oAsk(r));
    const q = i('order'); if (q && document.activeElement !== q) q.value = r.own || r.order ? oq(r.order) : '';
  });
  orderSave();
}
$('oList').addEventListener('input', e => {
  const k = e.target.dataset.k, r = oRows[e.target.closest('tr')?.dataset.i]; if (!k || !r) return;
  const st = oState(), raw = e.target.value.trim(), v = COGS.num(raw), off = raw === '' || !(v >= 0), n = r.item;
  if (k === 'left') { if (off) { delete st.stock[n]; delete st.rate[n]; } else st.stock[n] = { v, d: O.at.d }; if (st.pend[n]) st.pend[n].at = off ? O.plan && O.plan.count.some(c => c.item === n && c.count != null) ? O.plan.date : O.base.end : ORDER.add(O.at.d, -1); }
  if (k === 'pend') { if (off) delete st.pend[n]; else st.pend[n] = { v, at: r.day, t: Date.now() }; }
  if (k === 'pack') { if (off || !v) delete st.pack[n]; else st.pack[n] = v; }
  if (k === 'order') { const d = `${r.card.id}|${r.card.slot.arrive}`; if (off) { delete st.draft[d]?.[n]; } else (st.draft[d] ??= {})[n] = v; }
  else delete st.draft[`${r.card.id}|${r.card.slot?.arrive}`]?.[n]; // แก้ข้อมูลตั้งต้นแล้วคิดใหม่ ไม่ค้างจำนวนที่พิมพ์ไว้ก่อน
  orderRefresh(); saveOrders();
});
$('oList').addEventListener('change', e => {
  const el = e.target, id = el.closest('.oc')?.dataset.r, c = O.cards.find(c => c.id === id), st = oState(); if (!c) return;
  if (el.dataset.k) { for (const r of oRows) if (r.from === 'count' && r.typed) st.rate[r.item] = r.rate; return saveOrders(); } // จำอัตราใช้ที่คิดได้จากยอดที่นับเอง
  if ('slot' in el.dataset) oPick[id] = el.value;
  else { // แก้รอบส่ง
    const days = { ...c.days }; let { cut, hol } = c;
    if (el.dataset.d) { if (el.value === '') delete days[el.dataset.d]; else days[el.dataset.d] = +el.value; } else if ('cut' in el.dataset) cut = el.value; else hol = el.checked;
    st.rounds[id] = { days, cut, hol: !!hol, v: 2 }; delete oPick[id];
  }
  const at = [...document.querySelectorAll('#oList select,#oList input')].indexOf(el); saveOrders(); el.blur(); orderPage(); if (el.closest('.oe') || 'slot' in el.dataset) orderFocus(id, el);
});
const orderFocus = (id, el) => { const k = 'slot' in el.dataset ? '[data-slot]' : el.dataset.d ? `[data-d="${el.dataset.d}"]` : 'cut' in el.dataset ? '[data-cut]' : '[data-hol]'; document.querySelector(`.oc[data-r="${id}"] ${k}`)?.focus({ preventScroll: true }); };
$('oList').addEventListener('click', e => {
  const b = e.target.closest('button'), id = b?.closest('.oc')?.dataset.r, c = O.cards.find(c => c.id === id), st = oState(); if (!c) return; const D = b.dataset;
  if ('more' in D) oAll.has(id) ? oAll.delete(id) : oAll.add(id);
  else if ('edit' in D) oEdit = oEdit === id ? '' : id;
  else if ('yes' in D) st.rounds[id] = { days: c.days, cut: c.cut, hol: !!c.hol, v: 2 };
  else if ('back' in D) { delete st.rounds[id]; delete oPick[id]; }
  else if (D.undo) return again(b, 'กดอีกครั้งเพื่อยกเลิก', () => { st.sent = st.sent.filter(o => o.round !== id || o.t !== +D.undo); saveOrders(); orderPage(); });
  else if ('save' in D) {
    const items = Object.fromEntries(c.rows.filter(r => r.order > 0).map(r => [r.item, r.order])), a = c.slot.arrive; if (!Object.keys(items).length) return;
    st.sent.push({ round: id, arrive: a, t: Date.now(), items }); delete st.draft[`${id}|${a}`]; delete oPick[id]; notice(`บันทึกแล้ว ${c.name} ${Object.keys(items).length} รายการ เข้า ${oDay(a)} เว็บจะหักออกจากรอบถัดไปให้เอง`);
  } else return;
  saveOrders(); orderPage(); document.querySelector(`.oc[data-r="${id}"]`)?.scrollIntoView({ block: 'nearest' });
});
$('oList').addEventListener('keydown', e => { if (e.key !== 'Enter' || !e.target.dataset.k) return; e.preventDefault(); const n = e.target.closest('tr').nextElementSibling?.querySelector(`[data-k=${e.target.dataset.k}]`); n ? n.focus() : e.target.blur(); });
$('oList').addEventListener('toggle', e => { const id = e.target.matches('[data-sent]') && e.target.closest('.oc').dataset.r; if (id) e.target.open ? oOpen.add(id) : oOpen.delete(id); }, true);
// วางข้อความสรุปของที่สั่งแล้ว: อ่านให้ดูก่อน กดบันทึกแล้วจึงลงให้
$('oPaste').addEventListener('click', () => { $('putT').value = ''; putShow(); $('putW').textContent = `วางข้อความสรุปทั้งก้อน บันทึกเข้าร้าน ${O.base.center}`; $('put').showModal(); $('putT').focus(); });
function putShow() {
  const t = $('putT').value, seen = new Set(O.base.items.map(i => i.item)); oPut = t.trim() ? ORDER.read(t, [...O.base.items, ...(O.plan?.count || []).filter(c => !seen.has(c.item))], O.at.d) : null;
  const g = oPut?.groups || [], n = g.reduce((s, x) => s + x.rows.length, 0), bad = oPut?.bad || [], fix = [...new Set(oPut?.fixed || [])].sort();
  $('putS').innerHTML = !oPut ? '' : [
    bad.length ? `<div class="bad"><b>อ่านไม่ได้ ${bad.length} บรรทัด จะไม่ถูกบันทึก</b>${bad.map(b => `<p>${esc(b.line)}<small>${esc(b.why)}</small></p>`).join('')}</div>` : '',
    !n && !bad.length ? '<div class="bad"><b>ยังไม่เจอวันที่กับจำนวน</b><p>แต่ละบรรทัดต้องเป็นแบบ 26/12/26 = 6 Case</p></div>' : '',
    fix.length ? `<p class="fix">แก้ปีให้แล้ว: ${fix.map(d => `${short(d)} ${d.slice(0, 4)}`).join(', ')}</p>` : '',
    ...g.map(x => { const one = x.items.length === 1, u = esc(x.items[0].unit); return `<table><thead><tr><th scope="col">${esc(one ? x.items[0].label || x.items[0].item : O.cards.find(c => c.id === x.round)?.name || '')}${x.sizes.map(s => `<small>1 ${esc(s.unit)} = ${oq(s.n)} ${u}</small>`).join('')}</th>${x.items.map(i => `<th scope="col">${one ? u : `${esc(i.label || i.item)}<small>${esc(i.unit)}</small>`}</th>`).join('')}</tr></thead><tbody>${x.rows.map(r => `<tr><th scope="row">${oDay(r.arrive)}${r.note ? `<small>${esc(r.note)}</small>` : ''}</th>${r.q.map(q => `<td>${oq(q)}</td>`).join('')}</tr>`).join('')}</tbody></table>`; }),
  ].join('');
  $('putOk').disabled = !n; $('putOk').textContent = n ? `บันทึก ${n} รายการ` : 'บันทึก';
}
$('putT').addEventListener('input', putShow);
$('putNo').addEventListener('click', () => $('put').close());
$('putF').addEventListener('submit', e => {
  e.preventDefault(); const st = oState(), g = oPut?.groups || [], n = g.reduce((s, x) => s + x.rows.length, 0); if (!n) return;
  st.sent = ORDER.put(st.sent, g, Date.now());
  for (const x of g) for (const i of x.items) { delete st.pend[i.item]; for (const r of x.rows) delete st.draft[`${x.round}|${r.arrive}`]?.[i.item]; } // ยอดรวมที่เคยพิมพ์เองใช้ใบสั่งชุดนี้แทน ไม่บวกซ้ำ
  for (const x of g) delete oPick[x.round];
  $('put').close(); saveOrders(); orderPage(); notice(`บันทึกของที่สั่งแล้ว ${n} รายการ เว็บหักออกจากยอดที่ควรสั่งให้แล้ว`);
});
$('oSet').addEventListener('submit', e => e.preventDefault());
$('oSet').addEventListener('change', e => {
  if (e.target.id === 'oBuf') { oState().buf = +e.target.value; saveOrders(); }
  else if (e.target.id === 'oDate') { // วันเดียวกับรายงาน = เข้าคู่กัน วันหลังจากนั้น = รอรายงาน
    const p = O.plan, v = e.target.value, r = orderBase(), k = '~' + r.center; if (!p || !v || v < r.end) return orderTop();
    if (v === r.end) { settle(r, p); delete plans[k]; } else { if (plans[r.id] === p) delete plans[r.id]; plans[k] = { count: p.count, file: p.file, at: p.at, date: v }; } savePlans(); ver++;
  }
  orderPage();
});
$('oCats').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; oCat = b.dataset.c; const s = $('oCats'); s.scrollTo({ left: b.offsetLeft - (s.clientWidth - b.offsetWidth) / 2, behavior: glide() }); pick(b, () => O && orderList()); });
setInterval(() => { if (location.hash === '#order' && !document.hidden && O && !$('omain').hidden) { const a = ORDER.now(Date.now()); if (a.d !== O.at.d || O.cards.some(c => c.cut && O.at.t < c.cut && a.t >= c.cut)) orderPage(); } }, 20e3); // เลยเวลาตัดรอบแล้วเลื่อนไปรอบถัดไปเอง

/* ---------- แท็บไฟล์ร้าน ---------- */
// base = หมวดที่จัดไว้ อยู่ในโค้ดแบบเข้ารหัสด้วยชื่อสาขา (branch.js) · live = รายชื่อล่าสุดจากโฟลเดอร์ · shelf = สองอย่างรวมกัน (files.js)
const SHELF_KEPT = 'cogs-web:files', DRIVE = 'https://drive.google.com/'; let base = null, live = null, liveAt = 0, shelf = null, shelfAsk = null, fCat = '', fShown = '';
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
const stack = () => { shelf = base && SHELF.merge(base, live, today()); try { localStorage.setItem(SHELF_KEPT, JSON.stringify({ v: BRANCH.ver, x: base, live })); } catch {} };
try { const v = JSON.parse(localStorage.getItem(SHELF_KEPT) || 'null'); if (v?.v === BRANCH.ver && v.x?.cats) { base = v.x; live = v.live || null; stack(); } } catch {}
function keepShelf(got) { if (!got?.files) return false; base = got.files; stack(); return true; }
async function loadLive() {
  if (!SPOT || !base || Date.now() - liveAt < 6e4) return; liveAt = Date.now();
  try {
    const r = await fetch(`https://raw.githubusercontent.com/${SPOT.owner}/${SPOT.repo}/files/files.json`, { cache: 'no-cache' }), x = r.ok && await SHELF.open(base.dir, await r.text());
    if (x && x.files.length && JSON.stringify(x) !== JSON.stringify(live)) { live = x; stack(); if (location.hash === '#files') shelfPage(); }
  } catch {}
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && location.hash === '#files') loadLive(); });
const fileAt = id => { for (const [, a] of shelf?.cats || []) for (const f of a) if (f[0] === id) return f; return null; };
function shelfPage() {
  const name = link?.tab || dir?.[0]?.t;
  // เครื่องที่เคยพิมพ์ชื่อสาขาแล้วไม่ต้องพิมพ์ซ้ำ
  if (!shelf && name && !shelfAsk) shelfAsk = BRANCH.open(name).catch(() => null).then(got => { shelfAsk = keepShelf(got) ? null : 'no'; if (location.hash === '#files') shelfPage(); });
  const wait = !shelf && shelfAsk && shelfAsk !== 'no';
  $('fGate').hidden = !!shelf || !!wait; $('fBox').hidden = !shelf && !wait;
  if (wait) { $('fList').innerHTML = '<p class="none">กำลังเปิดไฟล์…</p>'; return; }
  if (!shelf) return; loadLive();
  const key = JSON.stringify(shelf); if (fShown === key) return;
  fShown = key; $('fSay').textContent = live ? 'ขึ้นเป็นการ์ดเองภายในไม่กี่ชั่วโมง ถ้ารีบ ดูในโฟลเดอร์รวมได้ทันที' : 'ไฟล์ใหม่ขึ้นในโฟลเดอร์รวมทันที'; const n = shelf.cats.reduce((t, [, a]) => t + a.length, 0); if (!shelf.cats.some(([c]) => c === fCat)) fCat = '';
  $('fCats').innerHTML = [['', 'ทั้งหมด', n], ...shelf.cats.map(([c, a]) => [c, c, a.length])].map(([v, t, k]) => `<button type="button" data-c="${esc(v)}" aria-pressed="${v === fCat}">${esc(t)}<small>${k}</small></button>`).join('');
  $('fAdd').href = `${DRIVE}drive/folders/${encodeURIComponent(shelf.dir)}`; shelfList();
}
function shelfList() {
  const words = $('fQ').value.toLowerCase().split(/\s+/).filter(Boolean), hit = (f, c) => { const t = `${f[1]} ${f[2]} ${SHELF.kindOf(f)} ${c}${f[4] ? ' ใหม่' : ''}`.toLowerCase(); return words.every(w => t.includes(w)); };
  const some = FORMPAGE.cards(shelf.dir, words, !fCat);
  $('fList').innerHTML = shelf.cats.filter(([c]) => !fCat || c === fCat).map(([c, a]) => [c, a.filter(f => hit(f, c))]).filter(([, a]) => a.length).map(([c, a]) =>
    `<section><h2>${esc(c)}</h2><ul class="files">${a.map(f => [f, SHELF.links(f), esc(SHELF.kindOf(f))]).map(([f, l, k]) => `<li><a class="file" href="${esc(l.view)}" target="_blank" rel="noopener noreferrer" data-f="${esc(f[0])}"><span class="ph" data-k="${k}"><img alt="" loading="lazy" referrerpolicy="no-referrer" src="${esc(l.cover)}"></span><b>${esc(f[1])}</b><small>${k}${f[4] ? '<span class="new">ใหม่</span>' : ''}</small></a></li>`).join('')}</ul></section>`).join('')
    || (some ? '' : `<p class="none">ไม่พบไฟล์ชื่อนี้${fCat ? 'ในหมวดนี้' : ''}</p>`);
}
// ไฟล์ที่ไม่มีภาพหน้าปก ใช้ปกสำรองที่บอกชนิดไฟล์
$('fList').addEventListener('error', e => { if (e.target.matches?.('.ph img')) e.target.remove(); }, true);
$('fCats').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { fCat = b.dataset.c; const s = $('fCats'); s.scrollTo({ left: b.offsetLeft - (s.clientWidth - b.offsetWidth) / 2, behavior: glide() }); pick(b, shelfList); } });
$('fQ').addEventListener('input', shelfList);
$('fGate').addEventListener('submit', async e => {
  e.preventDefault(); const el = $('fName'), b = $('fGo'), typed = el.value.trim(); if (b.disabled) return;
  if (!typed) { $('fErr').textContent = 'พิมพ์ชื่อสาขาก่อน'; return el.focus(); }
  b.disabled = true; b.textContent = 'กำลังเปิด…'; $('fErr').textContent = ''; const got = await BRANCH.open(typed).catch(() => null); b.disabled = false; b.textContent = 'เปิดไฟล์';
  if (!keepShelf(got)) { $('fErr').textContent = `ไม่พบสาขา “${typed}” ตรวจตัวสะกด หรือลองใช้ตัวย่อสาขา`; return el.focus(); }
  if (!link) setLink({ id: got.id, dir: got.all, tab: got.hit.t }); // พิมพ์ครั้งเดียวใช้กับยอดขายอัตโนมัติด้วย
  el.value = ''; el.blur(); render();
});
const frame = (src, title) => { const f = document.createElement('iframe'); f.src = src; f.title = title; f.allowFullscreen = true; f.referrerPolicy = 'no-referrer'; return f; };
$('fLive').addEventListener('click', () => {
  const box = $('fFrame'), on = box.hidden; box.hidden = !on; $('fLive').setAttribute('aria-expanded', on); $('fLive').textContent = on ? 'ซ่อนโฟลเดอร์รวม' : 'ดูโฟลเดอร์รวม';
  box.replaceChildren(...(on ? [frame(`${DRIVE}embeddedfolderview?id=${encodeURIComponent(shelf.dir)}#list`, 'โฟลเดอร์รวม')] : []));
});
$('fList').addEventListener('click', e => {
  const a = e.target.closest('.file'); if (!a || e.ctrlKey || e.metaKey || e.shiftKey || e.button) return; const f = fileAt(a.dataset.f); if (!f) return;
  e.preventDefault(); $('vT').textContent = f[1]; $('vN').textContent = f[2]; const l = SHELF.links(f); $('vOut').href = l.view; $('vGet').href = l.get;
  $('vBody').replaceChildren(frame(l.show, f[1])); $('view').showModal();
});
$('vX').addEventListener('click', () => $('view').close());
$('view').addEventListener('click', e => { if (e.target === $('view')) $('view').close(); });
$('view').addEventListener('close', () => $('vBody').replaceChildren());

/* ---------- การกดและพิมพ์ ---------- */
$('file').addEventListener('change', e => { const f = [...e.target.files]; e.target.value = ''; readFiles(f); });
let depth = 0;
const hasFile = e => [...e.dataTransfer?.types || []].includes('Files');
addEventListener('dragenter', e => { if (hasFile(e)) { depth++; $('over').hidden = false; } });
addEventListener('dragleave', e => { if (hasFile(e) && --depth <= 0) { depth = 0; $('over').hidden = true; } });
addEventListener('dragover', e => { if (hasFile(e)) e.preventDefault(); });
addEventListener('drop', e => { if (!hasFile(e)) return; e.preventDefault(); depth = 0; $('over').hidden = true; readFiles([...e.dataTransfer.files]); });

function open(id) { cur = id; notice(''); document.activeElement?.blur?.(); render(); }
$('period').addEventListener('change', e => { if (location.hash === '#mix') { mixCur = e.target.value; notice(''); render(); } else open(e.target.value); });
$('compare').addEventListener('click', e => { const b = e.target.closest('[data-open]'); if (b) { open(b.dataset.open); scrollTo({ top: 0 }); } });

$('inputs').addEventListener('submit', e => e.preventDefault());
$('inputs').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('input')) { e.preventDefault(); e.target.blur(); } });
const timers = {};
const later = (path, fn) => { store.typing.add(path); clearTimeout(timers[path]); timers[path] = setTimeout(() => { fn(); store.typing.delete(path); }, 700); };
$('inputs').addEventListener('input', e => {
  const el = e.target, raw = el.value.trim(), v = COGS.num(raw);
  if (el.id === 'sale' || el.id === 'waste') {
    const r = rec(); r[el.id] = raw === '' ? null : v; if (el.id === 'sale' && !(v > 0)) r.sale = null; if (r.auto) r.auto[el.id] = 0;
    const id = r.id; later('periods/' + id, () => store.saveRec(id));
  } else if (el.dataset.t) {
    if (raw === '' || !(v >= 0)) delete cfg.targets[el.dataset.t]; else cfg.targets[el.dataset.t] = v;
    later('config/main', () => store.saveCfg());
  } else return;
  render();
});
$('inputs').addEventListener('focusout', () => setTimeout(() => A && hero(rec())));
$('inputs').addEventListener('click', e => { if (e.target.id === 'wasteAuto') { const r = rec(); r.waste = link ? Math.round(A.wasteAuto * 100) / 100 : null; if (r.auto) r.auto.waste = 0; store.saveRec(cur); render(); } });

$('groups').addEventListener('change', e => {
  const k = e.target.dataset.g ?? e.target.dataset.gv, tr = e.target.closest('tr'); if (k == null) return;
  if (!free) return render();
  stay();
  cfg.groups[k] = { bucket: tr.querySelector('select').value, inVar: tr.querySelector('input').checked };
  store.saveCfg(); const id = e.target.id; render(); $(id)?.focus({ preventScroll: true });
});

/* ---------- รหัสล็อกปรับแต่ง ---------- */
// รหัสเดียวใช้ทุกสาขา ในโค้ดมีแค่แฮช (PBKDF2) ไม่มีตัวรหัส กันการกดแก้ค่า ไม่ใช่การเข้ารหัสข้อมูล
const CODE = { s: 'G3R2HmfoMqoJRiLQfn9s6w==', n: 600000, h: 'RlMzDHUsXgOKIXY3Oo78TQd0ciKWPgBJHRV05mCgy1c=' };
const TRY = 'cogs-web:lock-try', TRIES = 5, WAIT = 30, IDLE = 2 * 60e3;
const KEYHOLE = '<svg class="lk" viewBox="0 0 16 16" aria-hidden="true"><rect x="3" y="7" width="10" height="7" rx="2" fill="currentColor"/><path d="M5.2 7V5a2.8 2.8 0 0 1 5.6 0v2" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>';
let free = false, freeT = 0, pinThen = null, secret = '', sending = false; // free = ใส่รหัสแล้ว จนกว่าจะปิดหน้าต่าง กดล็อก หรือไม่แตะ 2 นาที
try { localStorage.removeItem('cogs-web:lock'); } catch {} // รหัสรุ่นเก่าที่แต่ละเครื่องตั้งเอง
const tries = () => { try { return JSON.parse(localStorage.getItem(TRY) || 'null') || { n: 0, until: 0 }; } catch { return { n: 0, until: 0 }; } };
const setTries = t => { try { t ? localStorage.setItem(TRY, JSON.stringify(t)) : localStorage.removeItem(TRY); } catch {} };
const lockUp = () => { free = false; secret = ''; book = null; SHARE.forget(); };
const relock = () => { clearTimeout(freeT); lockUp(); if ($('adj').open) $('adj').close(); else if (A) render(); };
const stay = () => { clearTimeout(freeT); if (free) freeT = setTimeout(() => $('adj').open || sending ? stay() : relock(), IDLE); };
async function codeOk(p) {
  const t = x => new TextEncoder().encode(x), k = await crypto.subtle.importKey('raw', t(p), 'PBKDF2', false, ['deriveBits']);
  return btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: t(CODE.s), iterations: CODE.n }, k, 256)))) === CODE.h;
}
const pinErr = (t, wipe) => { $('pinE').textContent = t; if (wipe) { $('pin1').value = ''; $('pin1').focus(); } };
const pinSee = on => { $('pin1').classList.toggle('see', on); $('pinEye').textContent = on ? 'ซ่อน' : 'แสดง'; $('pinEye').setAttribute('aria-label', `${on ? 'ซ่อน' : 'แสดง'} รหัส`); };
function pinAsk(then, what = 'ปรับแต่ง') { // then = สิ่งที่ทำต่อเมื่อรหัสถูก
  pinThen = then; $('pinH').textContent = 'ใส่รหัสเพื่อ' + what; $('pin1').value = ''; pinErr(''); pinSee(false); $('pinOk').disabled = false; $('pinOk').textContent = 'ปลดล็อก'; $('pin').showModal(); $('pin1').focus();
}
$('pin1').addEventListener('input', () => pinErr(''));
$('pinEye').addEventListener('click', () => { pinSee(!$('pin1').classList.contains('see')); $('pin1').focus(); });
$('pinF').addEventListener('submit', async e => {
  e.preventDefault(); if ($('pinOk').disabled) return;
  const p = $('pin1').value.trim().replace(/[๐-๙]/g, d => d.charCodeAt(0) - 0xE50), t = tries(), left = Math.ceil((t.until - Date.now()) / 1000);
  if (!p) return pinErr('ใส่รหัสก่อน', true);
  if (left > 0 && left <= WAIT) return pinErr(`ใส่ผิดหลายครั้ง รออีก ${left} วินาที`);
  $('pinOk').disabled = true; $('pinOk').textContent = 'กำลังตรวจ…';
  try {
    const good = await codeOk(p);
    if (!$('pin').open) return; // กดยกเลิกระหว่างตรวจ
    if (good) { setTries(); free = true; secret = p; stay(); $('pin').close(); return pinThen(); }
    const n = t.n + 1, full = n >= TRIES; setTries({ n: full ? 0 : n, until: full ? Date.now() + WAIT * 1000 : 0 });
    pinErr(full ? `ใส่ผิดครบ ${TRIES} ครั้ง รอ ${WAIT} วินาที` : 'รหัสไม่ถูกต้อง ตรวจตัวพิมพ์เล็กใหญ่และภาษาของแป้นพิมพ์', true);
  } catch { pinErr('เบราว์เซอร์นี้ตรวจรหัสไม่ได้ ลองอัปเดตเบราว์เซอร์'); } finally { $('pinOk').disabled = false; $('pinOk').textContent = 'ปลดล็อก'; }
});
$('pinNo').addEventListener('click', () => $('pin').close());
$('pin').addEventListener('close', () => { $('pin1').value = ''; pinSee(false); });
$('gLock').addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b || sending) return; if (!free) return pinAsk(render);
  if (!isDraft() || !vault) return relock();
  sending = true; b.textContent = 'กำลังส่งให้ทุกสาขา…'; $('groups').inert = true;
  try { await publish(); notice('ใช้กับทุกสาขาแล้ว'); sending = false; relock(); } catch (x) { notice(WHY[x.code] || WHY.offline, true); stay(); } finally { sending = false; $('groups').inert = false; render(); }
});

/* ---------- เชื่อมตารางกะ (ใส่รหัสทุกครั้ง) ---------- */
const rosErr = t => { $('rosE').textContent = t; if (t) $('rosL').focus(); };
function rosShow() {
  const r = rec(), c = ros[r.center]; $('rosC').textContent = r.center; $('rosL').value = ''; $('rosL').placeholder = c ? 'เชื่อมแล้ว วางลิงก์ใหม่ถ้าจะเปลี่ยน' : 'วางลิงก์'; $('rosN').value = c ? c.lead : 3;
  $('rosE').textContent = ''; $('rosOff').hidden = !c; $('rosOk').disabled = false; $('rosOk').textContent = 'บันทึก'; $('ros').showModal(); $(c ? 'rosN' : 'rosL').focus();
}
$('rosOpen').addEventListener('click', () => free ? rosShow() : pinAsk(() => { relock(); rosShow(); }, 'ตั้งค่าตารางกะ')); // ปลดล็อกเฉพาะหน้าต่างนี้ ไม่ปลดประเภทและ Variance
$('rosF').addEventListener('submit', async e => {
  e.preventDefault(); if ($('rosOk').disabled) return; const r = rec(), old = ros[r.center], raw = $('rosL').value.trim(), id = raw ? SALES.linkId(raw) : old?.id, lead = COGS.num($('rosN').value);
  if (!id) return rosErr(raw ? 'ลิงก์นี้ใช้ไม่ได้ คัดลอกจากช่องที่อยู่ของตารางกะมาทั้งบรรทัด' : 'วางลิงก์ก่อน');
  const c = old?.id === id ? old : { id, tabs: {}, m: {}, fix: {} };
  if (c !== old) {
    $('rosOk').disabled = true; $('rosOk').textContent = 'กำลังตรวจ…'; rosErr(''); let bad = '';
    try { if (!await rosRead(r, c)) bad = `ไม่พบตารางกะรอบ ${days2(COGS.payRound(r.end))} ในลิงก์นี้`; } catch (x) { bad = x.code === 'offline' ? 'ไม่มีอินเทอร์เน็ต ลองใหม่อีกครั้ง' : 'เปิดตารางนี้ไม่ได้ ต้องตั้งให้ทุกคนที่มีลิงก์ดูได้'; }
    $('rosOk').disabled = false; $('rosOk').textContent = 'บันทึก'; if (!$('ros').open) return; if (bad) return rosErr(bad);
  }
  c.lead = Math.min(99, Math.max(0, Math.round(lead) || 0)); ros[r.center] = c; rosSave(); rosAt.clear(); if (c !== old) rosAt.set(staffKey(r), {}); $('ros').close(); month(r);
});
$('rosOff').addEventListener('click', e => again(e.currentTarget, 'กดอีกครั้งเพื่อเลิกใช้', () => { delete ros[rec().center]; rosSave(); rosAt.clear(); $('ros').close(); month(rec()); }));
$('rosNo').addEventListener('click', () => $('ros').close());
$('ros').addEventListener('close', () => { $('rosL').value = ''; });

/* ---------- ปรับแต่งราย Item ---------- */
const before = () => shared ? { items: shared.items, groups: shared.groups } : { items: {} }; // ค่าก่อนแก้: ค่ากลาง ถ้าไม่รู้ค่ากลางใช้ค่าตั้งต้น
let adj = [], adjAll = [], adjF = '', adjWas = null; // adjF = ตัวกรอง Food/Paper/ไม่นับ · adjAll = แถวที่ผ่านตัวกรองอื่น ใช้นับจำนวนบนปุ่ม · adj = แถวที่แสดง เรียงตอนกรองเท่านั้น แถวจะได้ไม่สลับที่ระหว่างกด
const BUCKET = [['food', 'Food'], ['paper', 'Paper'], ['none', 'ไม่นับ']];
const adjSay = (t, bad) => { // บรรทัดบอกสถานะ และกล่องใส่กุญแจครั้งแรก
  const d = isDraft(), n = $('adjNote'); $('adjReset').hidden = shared ? !d : !Object.keys(cfg.items).length; $('keyBox').hidden = !shared || (!!vault && !keyBad);
  n.textContent = t || (!shared ? '' : !d ? (freshN() && !keyBad ? `พบ Item ที่ยังไม่อยู่ในรายชื่อรวม ${freshN()} รายการ กดเสร็จเพื่อเก็บไว้ให้ทุกเครื่องเห็น` : 'ตอนนี้ตรงกับค่าที่ทุกสาขาใช้') : vault && !keyBad ? 'กดเสร็จแล้วทุกสาขาจะใช้ค่านี้ทันที' : 'ค่าที่แก้ยังอยู่เฉพาะเครื่องนี้ ต้องตั้งกุญแจก่อน ปุ่มเสร็จจึงจะส่งให้ทุกสาขาได้');
  n.classList.toggle('draft', d || !!bad); n.classList.toggle('bad', !!bad);
};
let keyBad = false, away = [], fresh = 0; // away = Item ที่ไม่มีในรายงานที่เปิดอยู่ แต่ร้านอื่นหรือรอบอื่นมี
const freshN = () => vault && book ? fresh : 0;
// แถวที่ n: ช่วงแรกคือ Item ของรายงานนี้ ต่อด้วย away
const itemAt = n => { if (n < A.items.length) return A.items[n]; const e = away[n - A.items.length]; return { ...COGS.rule(e.group, cfg, e.item), item: e.item, group: e.group, at: e.at, away: true, loose: !e.group }; };
const poolN = () => A.items.length + away.length;
function pool() {
  const all = new Map([...(book || [])].map(([k, e]) => [k, { ...e, at: new Set(e.at) }])); fresh = addLocal(all);
  for (const k of Object.keys({ ...shared?.items, ...cfg.items })) SHARE.note(all, k, k, '', []); // ปรับไว้แล้วแต่ยังไม่รู้ว่าอยู่ร้านไหน
  const here = new Set(A.items.map(i => COGS.itemKey(i.item)));
  away = [...all].filter(([k]) => !here.has(k)).map(([, e]) => e).sort((a, b) => a.group.localeCompare(b.group) || a.item.localeCompare(b.item));
  const shops = [...new Set([rec().center, ...[...all.values()].flatMap(e => [...e.at])])], keep = [$('adjG').value, $('adjC').value], opts = (first, m) => `<option value="">${first}</option>` + m.map(x => `<option value="${esc(x)}">${esc(x)}</option>`).join('');
  $('adjG').innerHTML = opts('ทุกกลุ่ม', [...new Set([...A.items, ...away].map(i => i.group).filter(Boolean))].sort()); $('adjC').innerHTML = opts(`ทุกร้าน (${shops.length})`, shops); $('adjC').hidden = shops.length < 2;
  [$('adjG').value, $('adjC').value] = keep; for (const x of ['adjG', 'adjC']) if ($(x).selectedIndex < 0) $(x).value = '';
  $('adjPool').textContent = shops.length > 1 ? `รวม ${poolN()} Item จาก ${shops.length} ร้าน` : SPOT ? 'อยากเห็น Item ของร้านอื่นด้วย ให้อัปโหลดไฟล์ของร้านนั้นในเว็บนี้ แล้วกดปรับแต่งอีกครั้ง' : '';
}
function adjSum() {
  const cell = (k, t) => { const l = A.line[k], w = adjWas.line[k], v = x => x.pct == null ? b0(x.baht) : pc(x.pct);
    return `<div class="${l.pct == null ? '' : l.over ? 'over' : 'ok'}"><span>${t}</span><b>${v(l)}</b><small>${v(l) === v(w) && Math.abs(l.baht - w.baht) < .5 ? `${b0(l.baht)} บาท` : `เดิม ${v(w)}`}</small></div>`; };
  $('adjSum').innerHTML = cell('food', 'Food') + cell('paper', 'Paper') + cell('total', 'COG') + cell('variance', 'Variance');
  $('adjN').textContent = `เฉพาะที่ปรับแล้ว (${owned(A) + away.filter(e => cfg.items[COGS.itemKey(e.item)]).length})`; adjSay();
}
const adjState = i => `<small>${i.away ? 'ไม่มีในไฟล์นี้' : `ใช้ ${b0(i.useB)}`}</small><div class="p3" role="group" aria-label="${esc(i.item)} นับใน">${BUCKET.map(([b, t]) => `<button type="button" data-b="${b}" aria-pressed="${i.bucket === b}">${t}</button>`).join('')}</div>`;
function adjRows() {
  const q = $('adjQ').value.trim().toLowerCase(), g = $('adjG').value, only = $('adjOnly').checked;
  const c = $('adjC').value, mine = c === rec().center, all = Array.from({ length: poolN() }, (_, n) => itemAt(n)), keys = c && !mine ? new Set([...recs.values()].filter(r => r.center === c).flatMap(r => r.items.map(i => COGS.itemKey(i.item)))) : null;
  const inShop = i => { if (!c) return true; if (i.away) return i.at.has(c); if (mine) return true; const k = COGS.itemKey(i.item); return keys.has(k) || !!book?.get(k)?.at.has(c); };
  adjAll = all.map((i, n) => n).filter(n => { const i = all[n]; return (!q || i.item.toLowerCase().includes(q)) && (!g || i.group === g) && (!only || i.set) && inShop(i); }); adjCount();
  adj = adjAll.filter(n => !adjF || all[n].bucket === adjF)
    .sort((a, b) => { const x = all[a], y = all[b]; return x.away || y.away ? !!x.away - !!y.away || a - b : Math.abs(y.varB) - Math.abs(x.varB) || y.useB - x.useB; });
  $('adjList').innerHTML = adj.map(n => { const i = all[n];
    return `<div class="ai${i.set ? ' set' : ''}${i.away ? ' away' : ''}" data-i="${n}"><div class="nm"><b>${esc(i.item)}</b><small>${esc([i.group, i.away && [...i.at].join(', ')].filter(Boolean).join(' · '))}<span class="tag">ปรับแล้ว</span></small></div><div class="use">${adjState(i)}</div>
      <label class="var"><small>${i.away ? 'Var.' : `Var. ${b0(i.varB)}`}</small><input type="checkbox" class="sw" id="av${n}"${i.inVar ? ' checked' : ''} aria-label="รวม ${esc(i.item)} ใน Variance"></label></div>`; }).join('') || `<p class="none">${only && !adjAll.length ? 'ยังไม่ได้ปรับ Item ไหน' : 'ไม่พบรายการ'}</p>`;
}
function adjCount() {
  const n = { '': adjAll.length }; for (const x of adjAll) { const b = itemAt(x).bucket; n[b] = (n[b] || 0) + 1; }
  for (const b of $('adjB').children) b.querySelector('small').textContent = n[b.dataset.f] || 0;
}
const adjPick = f => { adjF = f; for (const b of $('adjB').children) b.setAttribute('aria-pressed', b.dataset.f === f); };
// เก็บเฉพาะค่าที่ต่างจากกลุ่ม กดกลับเป็นค่าเดิมแล้วรายการนั้นหายจาก "ปรับแล้ว" เอง
function setItem(i, field, v) {
  if (!free) return;
  const k = COGS.itemKey(i.item), own = { ...cfg.items[k] };
  if (!i.loose && COGS.rule(i.group, cfg)[field] === v) delete own[field]; else own[field] = v;
  if (Object.keys(own).length) cfg.items[k] = own; else delete cfg.items[k];
  store.saveCfg(); A = analyze(rec()); adjSum();
  document.querySelectorAll('#adjList .ai').forEach(e => { const x = itemAt(+e.dataset.i); e.classList.toggle('set', x.set);
    e.querySelectorAll('[data-b]').forEach(b => b.setAttribute('aria-pressed', b.dataset.b === x.bucket)); e.querySelector('.sw').checked = x.inVar; }); adjCount();
}
const adjShow = () => {
  adjWas = COGS.analyze(rec(), { ...cfg, ...before() }); $('adjReset').textContent = shared ? 'ยกเลิกที่แก้' : 'คืนค่าเดิมทั้งหมด'; if (SPOT) $('keyLink').href = SHARE.keyPage(SPOT); delete $('adjReset').dataset.o; $('adjQ').value = ''; $('adjOnly').checked = false;
  $('adjG').value = $('adjC').value = ''; adjPick(''); if (!packed) book ??= new Map(); pool(); adjSum(); adjRows();
  if (packed && !book) { const pass = secret; openList(packed).then(b => { if (!$('adj').open || pass !== secret || book) return; book = b; pool(); adjSum(); adjRows(); }); }
  $('adj').showModal(); $('adj').querySelector('.adjBody').scrollTop = 0; $('adj').querySelector('.adjBody').focus();
};
$('adjOpen').addEventListener('click', () => { recheck(15e3); free ? adjShow() : pinAsk(adjShow); });
$('adjList').addEventListener('click', e => { const b = e.target.closest('[data-b]'); if (b) setItem(itemAt(+b.closest('.ai').dataset.i), 'bucket', b.dataset.b); });
$('adjList').addEventListener('change', e => { if (e.target.matches('.sw')) setItem(itemAt(+e.target.closest('.ai').dataset.i), 'inVar', e.target.checked); });
$('adjQ').addEventListener('input', adjRows); $('adjG').addEventListener('change', adjRows); $('adjC').addEventListener('change', adjRows); $('adjOnly').addEventListener('change', adjRows);
$('adjB').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { adjPick(b.dataset.f); adjRows(); } });
$('adjReset').addEventListener('click', e => again(e.currentTarget, 'กดอีกครั้งเพื่อคืนค่าเดิม', () => { Object.assign(cfg, clone(before())); store.saveCfg(); A = analyze(rec()); pool(); adjSum(); adjRows(); }));
$('adjDone').addEventListener('click', async () => {
  const was = isDraft(); if (sending) return; if (!(was || freshN()) || !vault || keyBad) return $('adj').close();
  const b = $('adjDone'); sending = true; b.disabled = true; b.textContent = 'กำลังส่ง…'; $('adjList').inert = true; adjSay(was ? 'กำลังส่งให้ทุกสาขา…' : 'กำลังเก็บรายชื่อ Item…');
  try { await publish(); $('adj').close(); notice(was ? 'ใช้กับทุกสาขาแล้ว' : 'เก็บรายชื่อ Item ให้ทุกเครื่องแล้ว'); }
  catch (e) { keyBad = e.code === 'key'; if (!was && !keyBad) { $('adj').close(); return notice('เก็บรายชื่อ Item ไม่สำเร็จ ครั้งหน้ากดเสร็จอีกครั้ง', true); } adjSay(WHY[e.code] || WHY.offline, true); $('adjNote').scrollIntoView({ block: 'nearest' }); }
  finally { sending = false; b.disabled = false; b.textContent = 'เสร็จ'; $('adjList').inert = false; }
});
// ออกโดยไม่กดเสร็จทั้งที่แก้ไว้: ถามก่อน จะได้ไม่มีค่าค้างอยู่เครื่องเดียว
const adjStay = () => sending || (isDraft() && !!vault && !keyBad);
const adjHint = () => { adjSay('ยังไม่ได้ส่ง กด "เสร็จ" เพื่อใช้กับทุกสาขา หรือ "ยกเลิกที่แก้"', true); $('adjNote').scrollIntoView({ block: 'nearest' }); };
$('adj').addEventListener('cancel', e => { if (e.target === e.currentTarget && adjStay()) { e.preventDefault(); if (!sending) adjHint(); } });
$('adj').addEventListener('click', e => { if (e.target === e.currentTarget) adjStay() ? sending || adjHint() : e.target.close(); }); // แตะนอกหน้าต่าง
$('keyF').addEventListener('submit', async e => {
  e.preventDefault(); const b = $('keyOk'), i = $('keyIn'), say = t => { $('keyE').textContent = t; }; if (b.disabled) return;
  b.disabled = true; b.textContent = 'กำลังตรวจ…'; say('');
  try { const x = await SHARE.install(SPOT, i.value.trim(), secret); i.value = ''; keyBad = false; vault = x.key; sharedTs = x.at; adjSay(isDraft() || freshN() ? '' : 'ตั้งกุญแจแล้ว จากนี้กดเสร็จแล้วทุกสาขาใช้ค่านั้นทันที'); }
  catch (x) { say({ kind: 'ไม่ใช่กุญแจแบบที่ใช้ได้ ต้องขึ้นต้นด้วย github_pat_', wide: 'กุญแจนี้แก้โค้ดเว็บได้ด้วย ไม่ปลอดภัย สร้างใหม่โดยให้สิทธิ์เฉพาะ Issues', key: 'กุญแจใช้ไม่ได้ ตรวจว่าเลือก repo นี้และให้สิทธิ์ Issues แบบ Read and write', busy: 'ระบบไม่ว่าง ลองอีกครั้งในอีกสักครู่', broken: WHY.broken }[x.code] || 'เชื่อมต่อไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองอีกครั้ง'); }
  finally { b.disabled = false; b.textContent = 'บันทึกกุญแจ'; }
});
$('adj').addEventListener('close', () => { lockUp(); render(); if (!sharedAt) loadShared(); }); // ปิดหน้าต่างแล้วล็อกทันที

$('scope').addEventListener('click', e => { if (e.target.dataset.scope) { scope = e.target.dataset.scope; pick(e.target, () => A && tops()); } });
$('rank').addEventListener('click', e => { if (e.target.dataset.n) { rankN = +e.target.dataset.n; try { localStorage.setItem('cogs-web:rank', rankN); } catch {} pick(e.target, () => A && tops()); } });
$('checks').addEventListener('toggle', e => { const c = e.target.dataset.c; if (c) opened[e.target.open ? 'add' : 'delete'](c); }, true);
$('q').addEventListener('input', list); $('fg').addEventListener('change', list); $('fv').addEventListener('change', list);
$('list').addEventListener('click', e => {
  const k = e.target.closest('[data-k]')?.dataset.k; if (!k) return;
  const first = ['item', 'group', 'unit', 'left'].includes(k) ? 1 : -1;
  sort = sort.k !== k ? { k, dir: first } : sort.dir === first ? { k, dir: -first } : { k: null, dir: 1 };
  list(); document.querySelector(`#list [data-k=${k}]`).focus({ preventScroll: true });
});

const flash = (b, t) => { const o = b.dataset.o ??= b.textContent; b.textContent = t; clearTimeout(b._t); b._t = setTimeout(() => b.textContent = o, 2200); };
$('copy').addEventListener('click', async e => {
  const r = rec(), b = e.currentTarget;
  const over = A.items.filter(i => i.inVar && !i.noRecipe && i.varB > 0).sort((x, y) => y.varB - x.varB).slice(0, 5);
  const t = [`COGS ${r.center} ${span(r)}${ownText(A) ? ` (${ownText(A)})` : ''}`, `Sale ${A.sale ? b2(A.sale) : 'ยังไม่ใส่'}`,
    ...A.lines.map(l => `${NAME[l.key]}: ${b2(l.baht)}${l.pct == null ? '' : ` = ${pc(l.pct)} (เป้า ${l.target}%)${l.over ? ' เกินเป้า' : ''}`}`),
    ...(over.length ? ['', 'ของหายมากสุด', ...over.map((i, n) => `${n + 1}. ${i.item} +${b0(i.varB)} บาท`)] : [])].join('\n');
  try { await navigator.clipboard.writeText(t); flash(b, 'คัดลอกแล้ว'); } catch { flash(b, 'คัดลอกไม่ได้'); }
});

let excel;
const loadExcel = () => excel ??= new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/exceljs.min.js'; s.onload = () => ok(window.ExcelJS); s.onerror = () => { excel = null; no(); }; document.head.append(s); });
async function save(b, rs, name) {
  flash(b, 'กำลังสร้างไฟล์…');
  try {
    const data = await COGS_XLSX.build(await loadExcel(), rs.map(r => ({ rec: r, a: analyze(r), lead: i => leadOf(r, i) })));
    await downloads.save({ filename: name, data: new Blob([data]) }); flash(b, 'ดาวน์โหลดแล้ว');
  } catch (e) { flash(b, e?.code === 'declined' ? 'ยกเลิกแล้ว' : 'ดาวน์โหลดไม่สำเร็จ'); }
}
$('xlsx').addEventListener('click', e => { const r = rec(); save(e.currentTarget, [r], `COGS_${r.start ? r.start + '_' + r.end : 'report'}.xlsx`); });
$('xlsxAll').addEventListener('click', e => save(e.currentTarget, [...recs.values()].filter(r => r.center === rec().center).sort(byDate), 'COGS_ทุกรอบ.xlsx'));

// ส่งไฟล์ให้ผู้ใช้: ไอโฟนเปิดหน้าแชร์ให้กด "บันทึกรูปภาพ" ลงคลังภาพได้ เครื่องอื่นดาวน์โหลดเลย
const ios = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent);
async function hand(...list) { // [[ข้อมูล, ชื่อไฟล์], …]
  const files = ios() && list.map(([d, n]) => new File([d], n, { type: d.type }));
  if (files && navigator.canShare?.({ files })) { await navigator.share({ files }); return 'เรียบร้อย'; }
  for (const [data, filename] of list) await (downloads || plain).save({ filename, data }); return '';
}
// บันทึกตารางสรุปเป็นรูป
$('sumPic').addEventListener('click', async () => {
  const r = rec(), b = $('sumPicT'); if ($('sumPic').disabled) return;
  $('sumPic').disabled = true; flash(b, 'กำลังสร้างรูป…');
  try {
    const data = await SUMPIC.draw({ name: r.center || 'ตารางสรุป', when: span(r), note: isDraft() ? 'ฉบับร่าง ยังไม่ตรงกับสาขาอื่น' : '', saleL: saleL(r), sale: A.sale ? b2(A.sale) : 'ยังไม่ใส่', cols: ['Actual Baht', 'Actual%', 'Target'],
      rows: A.lines.map(l => ({ name: ROW[l.key], baht: b2(l.baht), pct: pc(l.pct), target: l.target + '%', state: mark(l), main: l.key === 'total' })) });
    flash(b, await hand([data, `COG_${[r.center, r.start, r.end].filter(Boolean).join('_').replace(/[\\/:*?"<>|]+/g, ' ')}.png`]) || 'บันทึกรูปแล้ว');
  } catch (e) { flash(b, e?.code === 'declined' || e?.name === 'AbortError' ? 'ยกเลิกแล้ว' : 'บันทึกรูปไม่สำเร็จ'); }
  $('sumPic').disabled = false;
});

$('monPic').addEventListener('click', async () => {
  const r = rec(), b = $('monPicT'); if ($('monPic').disabled) return;
  $('monPic').disabled = true; flash(b, 'กำลังสร้างรูป…');
  try {
    const data = await SUMPIC.month({ title: monthName(r), when: $('monWhen').textContent, note: isDraft() ? 'ฉบับร่าง ยังไม่ตรงกับสาขาอื่น' : '', rows: monthRows(r).map(x => ({ name: x.name, th: x.th, baht: x.baht ? x.baht + ' บาท' : '', v: x.v, state: x.c || '', main: x.k === 'col' })) });
    flash(b, await hand([data, `Summary_${[r.center, r.end.slice(0, 7)].filter(Boolean).join('_').replace(/[\\/:*?"<>|]+/g, ' ')}.png`]) || 'บันทึกรูปแล้ว');
  } catch (e) { flash(b, e?.code === 'declined' || e?.name === 'AbortError' ? 'ยกเลิกแล้ว' : 'บันทึกรูปไม่สำเร็จ'); }
  $('monPic').disabled = false;
});

$('del').addEventListener('click', e => again(e.currentTarget, `กดอีกครั้งเพื่อลบ ${span(rec())}`, () => {
  const id = cur; clearTimeout(timers['periods/' + id]); store.typing.delete('periods/' + id); recs.delete(id); delete plans[id]; savePlans(); store.saveRec(id); render(); scrollTo({ top: 0 });
}));
addEventListener('claude:export', e => A && e.detail.setRows('#list', A.items.map(i => Object.fromEntries(COLS.map(([k, t]) => [t, i[k]])))));

FORMPAGE.use({ flash, again, hand });

// นอก Claude ใช้การดาวน์โหลดของเบราว์เซอร์ตามปกติ
const plain = { save: async ({ filename, data }) => { const a = document.createElement('a'); a.href = URL.createObjectURL(data); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000); } };
const boot = d => {
  try { const n = localStorage.getItem('cogs-web:rank'); if (['10', '20', '30', '0'].includes(n)) rankN = +n; } catch {}
  try { setLink(JSON.parse(localStorage.getItem(LINK) || 'null')); } catch {}
  linkFromHash(); learnDir();
  if (d?.cur) cur = d.cur; if (d?.scope) scope = d.scope; if (d?.sort) sort = d.sort;
  if (d?.q) $('q').value = d.q; if (d?.fv) $('fv').value = d.fv;
  store.start(() => { const f = document.activeElement?.id; render(); if (f && document.activeElement?.id !== f) $(f)?.focus({ preventScroll: true }); });
  loadShared();
  (window.claude?.use ? window.claude.use('downloads') : Promise.resolve(plain)).then(x => { downloads = x; $('xlsx').hidden = $('sumPic').hidden = $('monPic').hidden = !x; if (A) compare([...recs.values()].filter(r => r.center === rec().center).sort(byDate)); }).catch(() => {});
};
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ cur, scope, sort, q: $('q').value, fv: $('fv').value }));
if (hot?.ready) hot.ready(boot); else boot(hot?.data);
}
