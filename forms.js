/* ฟอร์มเบิกเงินของร้าน: พิมพ์ในเว็บ แล้วได้ใบหน้าตาเดียวกับฟอร์มจริง (A4 300 dpi)
   ภาพฟอร์มเปล่าอยู่ใน forms-data.js แบบเข้ารหัส กุญแจมาจากรหัสโฟลเดอร์แบบเดียวกับรายชื่อไฟล์ร้าน (files.js)
   ไฟล์นี้มีแค่ตำแหน่งช่องกับวิธีคิดเลข ตำแหน่งเป็นพิกเซลบนภาพ 2481 × 3508 */
const FORMS = (() => {
  const W = 2481, H = 3508;
  /* ---------- เงิน ตัวหนังสือ วันที่ (คิดเป็นสตางค์ ไม่มีเศษเพี้ยน) ---------- */
  const thai = s => String(s ?? '').replace(/[๐-๙]/g, c => c.charCodeAt(0) - 0xe50);
  const money = s => { const t = thai(s).replace(/[,\s฿]/g, ''); return /^(\d+\.?\d*|\.\d+)$/.test(t) && t.length < 14 ? Math.round(+(t + 'e2')) : null; };
  const split = c => [Math.floor(Math.abs(c) / 100).toLocaleString('en-US').replace(/^/, c < 0 ? '-' : ''), String(Math.abs(c) % 100).padStart(2, '0')];
  // ยอดที่ไม่มีเศษสตางค์ไม่ใส่ .00
  const show = c => c == null ? '' : split(c).slice(0, c % 100 ? 2 : 1).join('.');
  const DIGIT = ['', 'หนึ่ง', 'สอง', 'สาม', 'สี่', 'ห้า', 'หก', 'เจ็ด', 'แปด', 'เก้า'], PLACE = ['', 'สิบ', 'ร้อย', 'พัน', 'หมื่น', 'แสน'];
  function read(n) {
    if (n >= 1e6) return read(Math.floor(n / 1e6)) + 'ล้าน' + (n % 1e6 ? read6(n % 1e6, true) : '');
    return read6(n, false);
  }
  function read6(n, more) {
    const s = String(n); let o = '';
    [...s].forEach((c, i) => {
      const p = s.length - 1 - i, d = +c; if (!d) return;
      o += (p === 0 && d === 1 && (more || s.length > 1) ? 'เอ็ด' : p === 1 && d === 1 ? '' : p === 1 && d === 2 ? 'ยี่' : DIGIT[d]) + PLACE[p];
    });
    return o;
  }
  const words = c => { if (!c) return ''; const b = Math.floor(c / 100), s = c % 100; return (b ? read(b) + 'บาท' : '') + (s ? read(s) + 'สตางค์' : 'ถ้วน'); };
  const MON = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  // ฟอร์มของบริษัทใช้ปี พ.ศ. (ใบสำคัญเลขที่ขึ้นต้นด้วย 25)
  const day = iso => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(iso ?? ''); return m && { d: m[3], m: m[2], y: String(+m[1] + 543), long: `${+m[3]} ${MON[m[2] - 1]} ${+m[1] + 543}`, short: `${m[3]}/${m[2]}/${String(+m[1] + 543).slice(2)}` }; };

  /* ---------- ช่องในแต่ละฟอร์ม ----------
     fields/more = [ชื่อช่อง, ป้าย, ชนิด, กว้างกี่ส่วนใน 6 หรือ [จอใหญ่, มือถือ]]  cols = ช่องในแต่ละรายการ  sign = ชื่อใต้ช่องลายเซ็น */
  const dmy = iso => { const d = day(iso); return d ? `${d.d}/${d.m}/${d.y}` : ''; };
  const HEAD = [['code', 'รหัสสถานที่', 'text', [2, 3]], ['no', 'เลขที่', 'text', [2, 3]], ['date', 'วันที่', 'date', [2, 6]], ['branch', 'บริษัท / สาขา', 'text', 3], ['dept', 'หน่วยงาน', 'text', 3], ['name', 'ชื่อผู้เบิก', 'text', 6]];
  const ACC = [['gl', 'บัญชีใหญ่', 'text', 2], ['sub', 'บัญชีย่อย', 'text', 2], ['ref', 'อ้างถึง', 'text', 2]];
  const RIDES = [
    ['รถยนต์ เบนซิน', [['b1', 'ไม่เกิน 1200cc', 1525, 400], ['b2', '1200cc', 1800, 400], ['b3', '1500cc', 1981, 400], ['b4', '1600cc', 2168, 400], ['b5', '1800cc', 1525, 466], ['b6', '2000cc', 1800, 466], ['b7', '2200cc', 1981, 466], ['b8', '2400cc', 2168, 469], ['b9', 'เกินกว่า 2400cc', 1525, 531], ['b0', 'อื่น ๆ', 1829, 531, 2221, 560, 262]]],
    ['รถยนต์ ดีเซล', [['d1', 'รถเก๋ง', 1525, 666], ['d2', 'รถกระบะ', 1763, 666], ['d3', 'รถตู้', 2021, 666], ['d0', 'อื่น ๆ', 1525, 728, 1960, 757, 328]]],
    ['รถยนต์ LPG/NGV', [['g1', 'LPG', 1775, 863], ['g2', 'NGV', 1990, 863]]],
    ['รถจักรยานยนต์ 2 จังหวะ', [['m1', 'ไม่เกิน 120cc', 1807, 994], ['m2', '120cc', 2053, 994], ['m3', '150cc', 2221, 994], ['m4', 'เกิน 150cc', 1807, 1056]]],
    ['รถจักรยานยนต์ 4 จังหวะ', [['n1', 'ไม่เกิน 125cc', 1807, 1125], ['n2', '125cc', 2053, 1125], ['n3', 'เกิน 125cc', 2199, 1125], ['n0', 'อื่น ๆ', 1807, 1188, 2175, 1215, 222]]],
    ['อื่น ๆ', [['e1', 'รถยนต์ไฟฟ้าส่วนบุคคล', 1516, 1253], ['e2', 'รถไฟฟ้า (BTS/MRT)', 1978, 1256], ['e3', 'รถไฟโดยสาร', 1516, 1322], ['e4', 'เรือโดยสาร', 1857, 1322], ['e0', 'อื่น ๆ', 1516, 1388, 1980, 1412, 370]]]];
  // [ชื่อ, ป้าย, กล่อง x, y, ช่องเขียน x, y, กว้าง] ใส่จำนวนฉบับ = ติ๊กให้เอง
  const PAPERS = [['po', 'ใบสั่งซื้อ', 306, 1271, 458, 1297, 42], ['inv', 'ใบส่งของ/ใบกำกับภาษี', 802, 1264, 1077, 1297, 52], ['rc', 'ใบเสร็จรับเงิน', 304, 1343, 502, 1386, 38], ['oth', 'อื่น ๆ', 806, 1358, 992, 1385, 180]];
  const KINDS = {
    cash: { name: 'ใบเบิกเงินสดย่อย', two: 1633, max: 6, fields: HEAD, cols: [['t', 'รายการ', 'text', [4, 6]], ['a', 'จำนวนเงิน', 'money', [2, 6]], ...ACC], sign: [['s1', 'ผู้เบิกเงิน'], ['s2', 'ผู้อนุมัติ'], ['s3', 'ผู้ตรวจสอบ'], ['s4', 'ผู้รับเงิน']] },
    ride: { name: 'ใบเบิกค่าพาหนะ', two: 1729, max: 3, fields: [...HEAD, ['from', 'จุดเริ่มต้นเดินทาง', 'text', 6], ['to', 'ปลายทาง', 'text', 4], ['km', 'ระยะทาง (กม.)', 'num', 2]], cols: [['t', 'รายการ', 'text', [4, 6]], ['a', 'จำนวนเงิน', 'money', [2, 6]]], rides: RIDES, sign: [['s1', 'ผู้เบิกเงิน'], ['s2', 'ผู้อนุมัติ'], ['s3', 'ผู้ตรวจสอบ'], ['s4', 'ผู้รับเงิน']] },
    ctrl: { name: 'ใบคุมเงินสดย่อย', max: 31, fields: [['branch', 'สาขา', 'text', [4, 6]], ['date', 'วันที่', 'date', [2, 6]], ['open', 'เงินสดย่อยตั้งต้น', 'money', 6, 'ใส่แล้วเว็บคิดยอดเงินคงเหลือให้ทุกแถว']], cols: [['d', 'วันที่จ่ายเงิน', 'date', 3], ['a', 'จำนวนเงิน', 'money', 3], ['t', 'รายการ', 'text', 6], ...ACC.slice(0, 2), ['ref', 'ลำดับที่', 'text', 2]], moreT: 'ข้อมูลเช็ค', more: [['bank', 'ออกเช็คธนาคาร', 'text', 3], ['bankBr', 'สาขาธนาคาร', 'text', 3], ['chq', 'เลขที่เช็ค', 'text', 3], ['chqDate', 'ลงวันที่', 'date', 3]], sign: [['s1', 'ผู้ออกเอกสาร'], ['s2', 'ผู้ตรวจสอบ'], ['s3', 'ผู้อนุมัติ'], ['s4', 'ผู้บันทึกบัญชี']] },
    prq: { name: 'ใบขอให้จ่ายเช็ค PRQ', max: 6, fields: [['date', 'วันที่', 'date', 3], ['no', 'ใบขอเลขที่', 'text', 3], ['dept', 'จากหน่วยงาน', 'text', 6], ['pay', 'จ่ายเช็คให้แก่', 'text', [4, 6]], ['want', 'ต้องการเช็ควันที่', 'date', [2, 6]]], cols: [['t', 'เพื่อชำระค่า', 'text', 6], ['br', 'สำหรับสาขา / หน่วยงาน', 'text', 3], ['a', 'จำนวนเงิน', 'money', 3]], papers: PAPERS, sign: [['s1', 'ผู้ขอเช็ค'], ['s1d', 'วันที่ผู้ขอเช็คลงชื่อ', 'date'], ['s2', 'ผู้อนุมัติ'], ['s2d', 'วันที่ผู้อนุมัติลงชื่อ', 'date']] } };
  // ใบที่เก็บเข้าแฟ้มได้ และใบคุมดึงไปรวมให้
  const FILED = ['cash', 'ride', 'prq'], // เก็บในแฟ้มได้ ใบคุมรวมเฉพาะใบเบิก ไม่รวม PRQ
     COMMON = ['code', 'branch', 'dept', 'name'];

  // วันที่และลำดับที่ในใบคุมเว็บเติมให้เอง แถวที่มีแค่นั้นจึงยังนับว่าว่าง
  const filled = (kind, s) => (s.rows || []).filter(r => KINDS[kind].cols.some(([k]) => k !== 'd' && !(kind === 'ctrl' && k === 'ref') && String(r[k] ?? '').trim()));
  const total = (kind, s) => filled(kind, s).reduce((t, r) => t + (money(r.a) || 0), 0);

  /* ---------- แฟ้มและใบคุม ----------
     บิล = { id, k: ชนิดใบ, s: สิ่งที่กรอก } หนึ่งบิลเป็นหนึ่งแถวในใบคุม เลขที่บิลลงช่องลำดับที่ ช่องอ้างถึงเว้นว่างไว้ */
  function bill({ id, k, s }) {
    const rows = filled(k, s), all = n => [...new Set(rows.map(r => String(r[n] ?? '').trim()).filter(Boolean))], names = all('t'), f = s.f || {};
    let t = names.join(', '), n = names.length;
    while (t.length > 80 && n > 1) t = `${names.slice(0, --n).join(', ')} และอีก ${names.length - n} รายการ`;
    return { id, k, d: f.date, t: t || (k === 'ride' ? ['ค่าพาหนะ', [f.from, f.to].filter(Boolean).join(' - ')].filter(Boolean).join(' ') : ''), a: show(total(k, s)), gl: all('gl').join(', '), sub: all('sub').join(', '), ref: String(f.no ?? '').trim() };
  }
  const collate = new Intl.Collator('en', { numeric: true }).compare, noKey = v => thai(v).trim();
  // เลขที่น้อยไปมาก (2 มาก่อน 10) เลขเดียวกันเรียงตามวันที่ ใบที่ไม่มีเลขที่อยู่ท้าย
  const byNo = (a, b) => !noKey(a.ref) - !noKey(b.ref) || collate(noKey(a.ref), noKey(b.ref)) || collate(a.d || '', b.d || '');
  // รวมบิลในแฟ้มกับรายการที่พิมพ์เพิ่มในใบคุม เกิน 31 แถวขึ้นแผ่นใหม่ (ชื่อยาวใช้มากกว่าหนึ่งแถว) ยอดต่อเนื่องกัน แผ่นสุดท้ายจึงเป็นยอดของทุกบิล
  function book(bills, s) {
    const list = [...bills.filter(b => b.k !== 'prq').map(bill), ...filled('ctrl', s)].sort(byNo), max = KINDS.ctrl.max;
    return { list, total: total('ctrl', { rows: list }), get pages() {
      const pages = [{ f: s.f, rows: [], before: 0 }]; let used = 0;
      for (const r of list) {
        const n = Math.min(max, wrap(r.t, ...LINE.ctrl).a.length); let p = pages[pages.length - 1];
        if (used + n > max) { pages.push(p = { f: s.f, rows: [], before: p.before + total('ctrl', p) }); used = 0; }
        p.rows.push(r); used += n;
      }
      return pages;
    } };
  }
  // เลขที่ถัดไป: เพิ่มเลขชุดท้ายที่ไม่ใช่ปี คงเลขศูนย์นำหน้าไว้ (0012/2569 → 0013/2569)
  function nextNo(no) {
    const g = [...noKey(no).matchAll(/\d+/g)], m = [...g].reverse().find(x => !/^(25|20)\d\d$/.test(x[0])) || g[0]; if (!m || m[0].length > 15) return '';
    return m.input.slice(0, m.index) + String(+m[0] + 1).padStart(m[0].length, '0') + m.input.slice(m.index + m[0].length);
  }

  /* ---------- ข้อความยาวขึ้นแถวใหม่ ----------
     ยาวเกินช่องรายการให้ไหลลงแถวถัดไปของตาราง ตัวเท่าเดิมหรือเล็กลงไม่เกิน 16%  LINE = [กว้าง, ขนาดตัว] ของช่องรายการ */
  const INK = '#14286e', FACE = '"Sarabun","TH Sarabun New","Noto Sans Thai","IBM Plex Sans Thai",sans-serif', font = s => `500 ${s}px ${FACE}`;
  const LINE = { cash: [630, 40], ride: [790, 46], ctrl: [688, 36], prq: [1060, 38] };
  const cutter = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('th', { granularity: 'word' }) : null;
  const pieces = t => cutter ? Array.from(cutter.segment(t), x => x.segment) : t.match(/[^ ]+ ?| /g) || [t];
  let pen; // ไม่มีจอ (ตอนทดสอบ) ใช้ความกว้างโดยประมาณ ไม่นับสระบนล่างและวรรณยุกต์
  const wide = (t, s) => { pen ??= typeof document === 'undefined' ? { measureText(x) { return { width: x.replace(/[\u0e31\u0e34-\u0e3a\u0e47-\u0e4e]/g, '').length * parseInt(this.font.slice(4)) * .5 }; } } : document.createElement('canvas').getContext('2d'); pen.font = font(s); return pen.measureText(t).width; };
  // วงเล็บปิดกับไม้ยมกไม่ขึ้นต้นแถว วงเล็บเปิดไม่ค้างท้ายแถว
  const bits = t => pieces(t).reduce((a, x) => {
    const shut = /^[ๆฯ)\]}.,:;!?%”/-]/.test(x); if (shut && a.length > 1 && !a[a.length - 1].trim()) { const gap = a.pop(); a[a.length - 1] += gap; } // "ต่าง ๆ" มีช่องว่างคั่น
    const i = a.length - 1; if (i >= 0 && (shut || /[(\[{“/-]$/.test(a[i]))) a[i] += x; else a.push(x); return a;
  }, []);
  const flow = (p, c, s) => { const a = ['']; for (const x of p) { const i = a.length - 1; if (a[i].trim() && wide((a[i] + x).trim(), s) > c) a.push(x); else a[i] += x; } return a.map(x => x.trim()).filter(Boolean); };
  // ใช้แถวน้อยที่สุดก่อน แล้วเลือกจุดตัดที่ตัวใหญ่และอ่านลื่น: ไม่ผ่ากลางชื่ออังกฤษ ชอบขึ้นแถวที่ "ไป มา จาก ให้"
  function wrap(text, w, s) {
    const t = String(text ?? '').trim(), low = Math.round(s * .84), size = a => Math.max(low, Math.min(s, Math.floor(low * w / Math.max(1, ...a.map(x => wide(x, low)))))), p = bits(t); let best = { a: [t], s: size([t]) };
    if (wide(t, low) <= w || p.length < 2) return best;
    const n = flow(p, w, low).length; let top = -1;
    for (let c = w; c > w * .3; c -= w * .03) {
      const a = flow(p, c, low); if (a.length > n) break;
      const z = size(a), score = z / s * 10 + a.slice(1).reduce((q, x, i) => q + (/^(ไป|มา|จาก|ให้|ถึง|และ|สำหรับ|พร้อม|\()/.test(x) ? .5 : 0) - (/[A-Za-z]$/.test(a[i]) && /^[A-Za-z]/.test(x) ? 1 : 0), 0);
      if (score > top) { top = score; best = { a, s: z }; }
    }
    return best;
  }
  // จัดทุกรายการลงแถวของฟอร์ม แถวไม่พอให้รายการที่ยาวที่สุดลดแถวลงก่อน แล้ว lay() ค่อยย่อสองบรรทัดในแถวเดียว
  function place(rows, kind) {
    const [w, s] = LINE[kind], list = rows.map(r => ({ r, ...wrap(r.t, w, s) })), max = KINDS[kind].max; let n = list.reduce((t, x) => t + x.a.length, 0), i = 0;
    for (; n > max; n--) {
      const x = list.reduce((m, y) => y.a.length > m.a.length ? y : m), t = String(x.r.t).trim(), k = x.a.length - 1, p = bits(t); x.s = s; x.a = [t];
      if (k > 1) for (let c = wide(t, s) / k; ; c += w * .05) { const a = flow(p, c, s); if (a.length <= k) { x.a = a; n -= k - a.length; break; } }
    }
    for (const x of list) { x.i = i; i += x.a.length; } return list;
  }

  /* ---------- วางตัวหนังสือ ----------
     คืนรายการ { t, x (กลางช่อง), y (เส้นฐาน), w (กว้างสุด), s (ขนาด), h (สูงของช่อง ถ้าขึ้นสองบรรทัดได้) } หรือ { tick: [x, y, ขนาด] } */
  function ops(kind, slips) {
    const o = [];
    slips.forEach((s, side) => {
      if (!s) return;
      const f = s.f || {}, on = s.on || {}, dy = side ? KINDS[kind].two : 0, rows = place(filled(kind, s).slice(0, KINDS[kind].max), kind), sum = total(kind, s);
      // ทุกข้อความอยู่กึ่งกลางช่อง x คือกลางช่องหรือกลางเส้นประ
      const put = (t, x, y, w, z = 46, h) => { t = String(t ?? '').trim(); if (t) o.push({ t, x, y: y + dy, w, s: z, ...(h && { h }) }); };
      const item = (l, x, y, h) => l.a.forEach((t, n) => put(t, x, y(l.i + n), LINE[kind][0], l.s, h));
      const mid = (a, b, z) => (a + b) / 2 + z * .32, tick = (x, y, z = 42) => o.push({ tick: [x, y + dy, z] });
      const boxes = (t, xs, y, z = 56) => [...String(t ?? '')].slice(0, xs.length).forEach((c, i) => put(c, xs[i], y, 60, z));
      const cash = (c, b, w, m, y, z = 46) => { if (c == null) return; const p = split(c); put(p[0], b, y, w, z); if (c % 100) put(p[1], m, y, 90, z); };
      const name = (t, x, y, w) => t?.trim() && put(`( ${t.trim()} )`, x, y, w, 40), date = day(f.date), six = date ? date.d + date.m + date.y.slice(2) : '';
      if (kind === 'cash') {
        boxes(thai(f.code).replace(/\s/g, ''), [476, 549, 623], 464); put(f.no, 2029, 448, 410); boxes(six, [1889, 1951, 2014, 2076, 2138, 2200], 547);
        put(f.branch, 965, 558, 1020); put(f.dept, 965, 641, 1020); put(f.name, 965, 738, 1020);
        const Y = [1000, 1071, 1143, 1214, 1285, 1357, 1428], at = i => mid(Y[i], Y[i + 1], 40) + 4;
        rows.forEach((l, i) => { const r = l.r, y = at(l.i); put(i + 1, 294, y, 200, 40); item(l, 770, at, 71); put(r.gl, 1198, y, 176, 40); put(r.sub, 1391, y, 176, 40); put(r.ref, 1607, y, 222, 40); cash(money(r.a), 1979, 470, 2294, y, 42); });
        if (sum) { put(`( ${words(sum)} )`, 938, mid(1428, 1521, 44), 1530, 44); cash(sum, 1979, 470, 2294, mid(1428, 1521, 48), 48); }
        name(f.s1, 404, 1705, 480); name(f.s2, 977, 1705, 600); name(f.s3, 1511, 1705, 410); name(f.s4, 2041, 1705, 600);
      }
      if (kind === 'ride') {
        put(f.code, 579, 281, 580); put(f.no, 1225, 288, 350); boxes(six, [1077, 1139, 1204, 1270, 1336, 1405], 411, 52);
        put(f.branch, 596, 371, 530); put(f.dept, 558, 456, 605); put(f.name, 540, 543, 625); put(f.from, 975, 630, 745); put(f.to, 678, 750, 425); put(f.km, 1280, 750, 200, 46);
        const Y = [976, 1090, 1211, 1328], at = i => mid(Y[i], Y[i + 1], 46);
        rows.forEach((l, i) => { const r = l.r, y = at(l.i); put(i + 1, 134, y, 100, 46); item(l, 605, at, 114); cash(money(r.a), 1179, 300, 1401, y); });
        if (sum) cash(sum, 1179, 300, 1401, mid(1328, 1449, 48), 48);
        for (const [, list] of RIDES) for (const [k, , x, y, tx, ty, w] of list) if (on[k]) { tick(x, y); if (tx) put(f['x' + k], tx, ty, w, 38); }
        name(f.s1, 364, 1630, 560); name(f.s2, 957, 1630, 560); name(f.s3, 1545, 1630, 550); name(f.s4, 2125, 1630, 550);
      }
      if (kind === 'ctrl') {
        put(f.branch, 1181, 698, 545); put(date?.long, 2122, 698, 600);
        const open = money(f.open), at = i => mid(896 + i * 64.03, 896 + (i + 1) * 64.03, 36) + 3; let run = s.before || 0;
        rows.forEach(l => {
          const r = l.r, y = at(l.i), c = money(r.a); put(noKey(r.ref), 160, y, 120, 36); put(day(r.d)?.short, 365, y, 260, 36); item(l, 861, at, 64);
          put(r.gl, 1296, y, 144, 36); put(r.sub, 1452, y, 146, 36); cash(c, 1824, 250, 2012, y, 38); run += c || 0;
          if (open != null && c != null) cash(open - run, 2199, 250, 2388, y, 38);
        });
        const y = mid(2883, 2941, 42); if (run) { cash(run, 1824, 250, 2012, y, 42); if (open != null) cash(open - run, 2199, 250, 2388, y, 42); }
        put(f.bank, 526, 3094, 330, 40); put(f.bankBr, 949, 3094, 295, 40); put(f.chq, 1436, 3094, 380, 40); put(day(f.chqDate)?.long, 1912, 3094, 285, 40);
        name(f.s1, 298, 3345, 380); name(f.s2, 769, 3345, 500); name(f.s3, 1362, 3345, 620); name(f.s4, 2065, 3345, 700);
      }
      if (kind === 'prq') {
        put(dmy(f.date), 1575, 420, 235, 40); put(f.no, 2102, 424, 420, 40); put(f.dept, 1778, 519, 440, 40); put(f.pay, 1087, 628, 1180, 46); put(dmy(f.want), 2117, 676, 390, 46);
        const at = i => mid(778 + i * 66, 778 + (i + 1) * 66, 38) + 3;
        rows.forEach(l => { const r = l.r, y = at(l.i), c = money(r.a); item(l, 918, at, 66); put(r.br, 1723, y, 350, 36); put(show(c), 2117, y, 380, 40); });
        if (sum) { put(words(sum), 962, mid(1174, 1240, 38) + 3, 1130, 38); put(show(sum), 2117, mid(1174, 1240, 42) + 2, 380, 42); }
        for (const [k, , x, y, tx, ty, w] of PAPERS) { if (on[k] || String(f['x' + k] ?? '').trim()) tick(x, y); put(f['x' + k], tx, ty, w, 38); }
        put(f.s1, 1580, 1313, 190, 40); put(dmy(f.s1d), 1564, 1383, 228, 38); put(f.s2, 2028, 1306, 375, 40); put(dmy(f.s2d), 1938, 1383, 240, 38);
      }
    });
    return o;
  }

  /* ---------- วาดลงภาพ ---------- */
  // ยาวเกินช่อง: ย่อก่อน ถ้ายังไม่พอและช่องขึ้นสองบรรทัดได้ก็แบ่งครึ่ง สุดท้ายบีบให้พอดี ไม่มีทางล้นเส้นตาราง
  function lay(g, o) {
    const fit = (t, s, min) => { g.font = font(s); while (s > min && g.measureText(t).width > o.w) g.font = font(--s); return s; };
    const s = fit(o.t, o.s, Math.round(o.s * (o.h ? .74 : .6))); if (!o.h || g.measureText(o.t).width <= o.w) return [{ ...o, s }];
    const p = bits(o.t); let a = '', best = null;
    for (let i = 0; i < p.length - 1; i++) { a += p[i]; const b = p.slice(i + 1).join(''), m = Math.max(g.measureText(a).width, g.measureText(b).width) * (/[A-Za-z]$/.test(a.trim()) && /^[A-Za-z]/.test(b.trim()) ? 1.25 : 1); if (!best || m < best.m) best = { m, a: a.trim(), b: b.trim() }; }
    if (!best) return [{ ...o, s }];
    const z = Math.min(Math.round(o.h * .4), Math.round(o.s * .84)), s2 = Math.min(fit(best.a, z, 22), fit(best.b, z, 22)), c = o.y - o.s * .32 + 1, gap = Math.min(s2 * 1.34, o.h - s2 * 1.3);
    return [{ ...o, t: best.a, s: s2, y: c - gap / 2 + s2 * .32 }, { ...o, t: best.b, s: s2, y: c + gap / 2 + s2 * .32 }];
  }
  function draw(g, k, base, list) {
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#fff'; g.fillRect(0, 0, W * k, H * k); g.drawImage(base, 0, 0, Math.round(W * k), Math.round(H * k)); g.setTransform(k, 0, 0, k, 0, 0);
    g.fillStyle = g.strokeStyle = INK; g.textBaseline = 'alphabetic'; g.textAlign = 'center'; g.lineCap = g.lineJoin = 'round';
    for (const o of list) {
      if (o.tick) { const [x, y, z] = o.tick; g.lineWidth = z * .15; g.beginPath(); g.moveTo(x + z * .2, y + z * .5); g.lineTo(x + z * .44, y + z * .78); g.lineTo(x + z * 1.02, y - z * .04); g.stroke(); continue; }
      for (const l of lay(g, o)) { g.font = font(l.s); g.fillText(l.t, l.x, l.y, l.w); }
    }
  }
  // PDF ขนาด A4 จากภาพ JPEG ภาพละหนึ่งหน้า
  function pdf(list, w, h) {
    const parts = [], at = [], N = 3 + list.length * 3, page = 'q 595.276 0 0 841.89 0 0 cm /I Do Q'; let n = 0;
    const add = x => { const b = typeof x === 'string' ? Uint8Array.from(x, c => c.charCodeAt(0)) : x; parts.push(b); n += b.length; }, obj = (i, ...x) => { at[i] = n; add(`${i} 0 obj\n`); x.forEach(add); add('\nendobj\n'); };
    add('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n'); obj(1, '<</Type/Catalog/Pages 2 0 R>>'); obj(2, `<</Type/Pages/Kids[${list.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}]/Count ${list.length}>>`);
    list.forEach((jpg, i) => {
      const p = 3 + i * 3; obj(p, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 595.276 841.89]/Resources<</XObject<</I ${p + 2} 0 R>>>>/Contents ${p + 1} 0 R>>`); obj(p + 1, `<</Length ${page.length}>>\nstream\n${page}\nendstream`);
      obj(p + 2, `<</Type/XObject/Subtype/Image/Width ${w}/Height ${h}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${jpg.length}>>\nstream\n`, jpg, '\nendstream');
    });
    const x = n; add(`xref\n0 ${N}\n0000000000 65535 f \n${at.slice(1).map(v => String(v).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<</Size ${N}/Root 1 0 R>>\nstartxref\n${x}\n%%EOF\n`);
    const out = new Uint8Array(n); let q = 0; for (const b of parts) { out.set(b, q); q += b.length; } return out;
  }
  const un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)), aes = async (dir, use) => crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', new TextEncoder().encode('forms:' + dir)), 'AES-GCM', false, [use]);
  const unlock = async (dir, [i, d]) => new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: un64(i) }, await aes(dir, 'decrypt'), un64(d)));
  return { W, H, KINDS, FILED, COMMON, bill, book, nextNo, noKey, money, split, show, words, day, dmy, filled, total, wrap, place, ops, draw, lay, pdf, unlock, aes };
})();
if (typeof module !== 'undefined') module.exports = FORMS;
