// วาดตารางสรุปเป็นรูป PNG ความละเอียดสูง วาดใหม่ทั้งภาพ ไม่ได้จับหน้าจอ จึงคมเท่ากันทุกเครื่อง
const SUMPIC = (() => {
  const W = 1080, X = 2, M = 60, HEAD = '"Prompt","IBM Plex Sans Thai","Noto Sans Thai",Tahoma,sans-serif', BODY = '"IBM Plex Sans Thai","Noto Sans Thai",Tahoma,sans-serif';
  const font = (w, s, f) => `${w} ${s}px ${f}`;
  function frame(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  // ย่อตัวหนังสือจนพอดีความกว้าง ชื่อร้านยาวแค่ไหนก็ไม่ล้น
  function fit(g, t, w, s, max, f) { do g.font = font(w, s, f); while (g.measureText(t).width > max && --s > 20); return g.font; }
  async function ready(words) {
    const want = [[600, HEAD], [500, HEAD], [500, BODY], [600, BODY]].map(([w, f]) => document.fonts.load(font(w, 40, f), words));
    await Promise.race([Promise.all(want), new Promise(r => setTimeout(r, 4000))]).catch(() => {}); // โหลดฟอนต์ไม่ได้ ใช้ฟอนต์ของเครื่อง
  }
  /* d = {name, when, note, saleL, sale, cols: [หัวตาราง 3 ช่อง], rows: [{name, baht, pct, target, state: 'over' | 'ok' | '', main}]} */
  async function draw(d) {
    await ready([d.name, d.when, d.note, d.saleL, d.sale, ...d.cols, ...d.rows.map(r => r.name)].join(' ') + ' 0123456789.,%–-');
    const ROW = 104, TH = 76, top = d.note ? 466 : 420, H = top + TH + ROW * d.rows.length + 64, R = W - M, c = document.createElement('canvas'); c.width = W * X; c.height = H * X;
    const g = c.getContext('2d'); g.scale(X, X); g.textBaseline = 'alphabetic';
    const text = (t, x, y, f, color, right) => { g.font = f; g.fillStyle = color; g.textAlign = right ? 'right' : 'left'; g.fillText(t, x, y); };
    const wide = (f, a) => { g.font = f; return Math.max(...a.map(t => g.measureText(t).width)); }, INK = '#fff', SOFT = '#c3d3cb', GOLD = '#ffd792';
    g.fillStyle = '#06180f'; g.fillRect(0, 0, W, H);
    text(d.name, M, 126, fit(g, d.name, 600, 52, R - M, HEAD), INK); text(d.when, M, 180, font(500, 33, BODY), SOFT);
    if (d.note) text(d.note, M, 226, fit(g, d.note, 500, 30, R - M, BODY), GOLD);
    text(d.saleL, M, top - 134, font(500, 31, BODY), SOFT); text(d.sale, M, top - 46, fit(g, d.sale, 600, 84, R - M, HEAD), INK);
    // ความกว้างช่องตามตัวเลขที่ยาวสุด ที่เหลือแบ่งเฉลี่ยให้ทุกช่อง
    const B = font(500, 37, BODY), S = font(600, 37, BODY), T = font(600, 28, BODY), P = 24, x = 56, w = W - x * 2, h = TH + ROW * d.rows.length;
    const min = [wide(font(600, 36, HEAD), d.rows.map(r => r.name)), ...['baht', 'pct', 'target'].map((k, i) => Math.max(wide(S, d.rows.map(r => r[k])), wide(T, [d.cols[i]])))].map(v => v + P * 2);
    const room = Math.max(0, w - min.reduce((t, v) => t + v, 0)), e = []; min.reduce((t, v, i) => e[i] = t + v + room * [.4, .3, .15, .15][i], x); // ขอบขวาของแต่ละช่อง
    // กรอบแบน: หัวตารางกับแถว Cog เป็นแถบสี เส้นแบ่งช่องบาง กรอบนอกสีทอง
    frame(g, x, top, w, h, 26); g.save(); g.clip(); g.fillStyle = '#12382a'; g.fillRect(x, top, w, TH);
    d.rows.forEach((r, i) => { if (r.main) { g.fillStyle = '#3a3112'; g.fillRect(x, top + TH + ROW * i, w, ROW); } });
    d.rows.forEach((r, i) => { g.fillStyle = r.main || d.rows[i - 1]?.main ? '#ffd792b3' : '#ffffff3d'; g.fillRect(x, top + TH + ROW * i - 1, w, 2); });
    g.fillStyle = '#ffffff3d'; for (const v of e.slice(0, 3)) g.fillRect(v - 1, top, 2, h); g.restore();
    frame(g, x, top, w, h, 26); g.lineWidth = 3; g.strokeStyle = '#d9b77c'; g.stroke();
    d.cols.forEach((t, i) => text(t, e[i + 1] - P, top + TH / 2 + 10, T, INK, true));
    d.rows.forEach((r, i) => {
      const b = top + TH + ROW * i + ROW / 2 + 13, c = r.main ? GOLD : INK, f = r.main ? S : B;
      text(r.name, x + P, b, font(r.main ? 600 : 500, 36, HEAD), c); text(r.baht, e[1] - P, b, f, c, true);
      text(r.pct, e[2] - P, b, r.state ? S : B, { over: '#ff9f88', ok: '#86e0ae' }[r.state] || INK, true); text(r.target, e[3] - P, b, f, r.main ? GOLD : '#d5e2db', true);
    });
    return new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('blob')), 'image/png'));
  }
  /* สรุปเดือน: d = {title, when, note, rows: [{name, th, baht, v, state, main}]} */
  async function month(d) {
    await ready([d.title, d.when, d.note, ...d.rows.flatMap(r => [r.name, r.th])].join(' ') + ' 0123456789.,%–- บาท');
    const ROW = 122, top = d.note ? 262 : 216, H = top + ROW * d.rows.length + 56, x = 56, w = W - x * 2, h = ROW * d.rows.length, c = document.createElement('canvas'); c.width = W * X; c.height = H * X;
    const g = c.getContext('2d'); g.scale(X, X); g.textBaseline = 'alphabetic';
    const text = (t, x, y, f, color, right) => { g.font = f; g.fillStyle = color; g.textAlign = right ? 'right' : 'left'; g.fillText(t, x, y); };
    g.fillStyle = '#06180f'; g.fillRect(0, 0, W, H);
    text(d.title, M, 112, fit(g, d.title, 600, 64, W - M * 2, HEAD), '#fff'); text(d.when, M, 168, fit(g, d.when, 500, 32, W - M * 2, BODY), '#d5e2db');
    if (d.note) text(d.note, M, 214, fit(g, d.note, 500, 30, W - M * 2, BODY), '#ffd792');
    frame(g, x, top, w, h, 26); g.save(); g.clip();
    d.rows.forEach((r, i) => { if (r.main) { g.fillStyle = '#3a3112'; g.fillRect(x, top + ROW * i, w, ROW); } if (i) { g.fillStyle = r.main ? '#ffd792b3' : '#ffffff3d'; g.fillRect(x, top + ROW * i - 1, w, 2); } });
    g.restore(); frame(g, x, top, w, h, 26); g.lineWidth = 3; g.strokeStyle = '#d9b77c'; g.stroke();
    const P = 32, V = font(600, 46, HEAD), e = x + w - P; g.font = V; const mid = e - Math.max(...d.rows.filter(r => r.baht).map(r => g.measureText(r.v).width), 0) - 44;
    d.rows.forEach((r, i) => {
      const y = top + ROW * i; text(r.name, x + P, y + 56, font(600, 37, HEAD), r.main ? '#ffd792' : '#fff'); g.font = font(500, 32, BODY); const free = (r.baht ? mid - g.measureText(r.baht).width : mid) - 28 - x - P;
      text(r.th, x + P, y + 94, fit(g, r.th, 500, 26, free, BODY), r.main ? '#f2e3bd' : '#c3d3cb');
      text(r.v, e, y + 77, V, r.main ? '#ffd792' : { over: '#ff9f88', ok: '#86e0ae' }[r.state] || '#fff', true); if (r.baht) text(r.baht, mid, y + 74, font(500, 32, BODY), r.main ? '#f2e3bd' : '#d5e2db', true);
    });
    return new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('blob')), 'image/png'));
  }
  return { draw, month };
})();
