// วาดตารางสรุปเป็นรูป PNG ความละเอียดสูง วาดใหม่ทั้งภาพ ไม่ได้จับหน้าจอ จึงคมเท่ากันทุกเครื่อง
const SUMPIC = (() => {
  const W = 1080, X = 2, M = 84, HEAD = '"Prompt","IBM Plex Sans Thai","Noto Sans Thai",Tahoma,sans-serif', BODY = '"IBM Plex Sans Thai","Noto Sans Thai",Tahoma,sans-serif';
  const font = (w, s, f) => `${w} ${s}px ${f}`;
  // ย่อตัวหนังสือจนพอดีความกว้าง ชื่อร้านยาวแค่ไหนก็ไม่ล้น
  function fit(g, t, w, s, max, f) { do g.font = font(w, s, f); while (g.measureText(t).width > max && --s > 20); return g.font; }
  async function ready(words) {
    const want = [[600, HEAD], [500, HEAD], [500, BODY], [600, BODY]].map(([w, f]) => document.fonts.load(font(w, 40, f), words));
    await Promise.race([Promise.all(want), new Promise(r => setTimeout(r, 4000))]).catch(() => {}); // โหลดฟอนต์ไม่ได้ ใช้ฟอนต์ของเครื่อง
  }
  /* d = {name, when, note, saleL, sale, cols: [หัวตาราง 3 ช่อง], rows: [{name, baht, pct, target, state: 'over' | 'ok' | '', main}]} */
  async function draw(d) {
    await ready([d.name, d.when, d.note, d.saleL, d.sale, ...d.cols, ...d.rows.map(r => r.name)].join(' ') + ' 0123456789.,%–-');
    const ROW = 108, top = d.note ? 520 : 474, H = top + ROW * d.rows.length + M - 14, R = W - M, c = document.createElement('canvas'); c.width = W * X; c.height = H * X;
    const g = c.getContext('2d'); g.scale(X, X); g.textBaseline = 'alphabetic';
    const text = (t, x, y, f, color, right) => { g.font = f; g.fillStyle = color; g.textAlign = right ? 'right' : 'left'; g.fillText(t, x, y); }, line = (y, color) => { g.fillStyle = color; g.fillRect(M, y, R - M, 1.5); };
    const wide = (f, a) => { g.font = f; return Math.max(...a.map(t => g.measureText(t).width)); }, INK = '#fff', SOFT = '#c3d3cb', GOLD = '#ffd792';
    // พื้นเรียบสีเดียว ไม่มีกล่อง เงา หรือไล่แสง
    g.fillStyle = '#06180f'; g.fillRect(0, 0, W, H);
    text(d.name, M, 140, fit(g, d.name, 600, 52, R - M, HEAD), INK); text(d.when, M, 194, font(500, 33, BODY), SOFT);
    if (d.note) text(d.note, M, 240, fit(g, d.note, 500, 30, R - M, BODY), GOLD);
    text(d.saleL, M, top - 186, font(500, 31, BODY), SOFT); text(d.sale, M, top - 100, fit(g, d.sale, 600, 84, R - M, HEAD), INK);
    // ตำแหน่งคอลัมน์ตามตัวเลขที่ยาวสุด
    const B = font(500, 38, BODY), S = font(600, 38, BODY), T = font(500, 29, BODY), c2 = R - Math.max(wide(B, d.rows.map(r => r.target)), wide(T, [d.cols[2]])) - 58, c1 = c2 - Math.max(wide(S, d.rows.map(r => r.pct)), wide(T, [d.cols[1]])) - 58;
    d.cols.forEach((t, i) => text(t, [c1, c2, R][i], top - 24, T, SOFT, true));
    d.rows.forEach((r, i) => {
      const y = top + ROW * i, b = y + ROW / 2 + 13; line(y, r.main || d.rows[i - 1]?.main ? '#ffd79299' : '#ffffff26');
      text(r.name, M, b, font(r.main ? 600 : 500, 37, HEAD), r.main ? GOLD : INK); text(r.baht, c1, b, r.main ? S : B, r.main ? GOLD : INK, true);
      text(r.pct, c2, b, r.state ? S : B, { over: '#ff9f88', ok: '#86e0ae' }[r.state] || INK, true); text(r.target, R, b, r.main ? S : B, r.main ? GOLD : SOFT, true);
    });
    return new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('blob')), 'image/png'));
  }
  return { draw };
})();
