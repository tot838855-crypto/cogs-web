// วาดตารางสรุปเป็นรูป PNG ความละเอียดสูง วาดใหม่ทั้งภาพ ไม่ได้จับหน้าจอ จึงคมเท่ากันทุกเครื่อง
const SUMPIC = (() => {
  const W = 1080, X = 2, M = 60, HEAD = '"Prompt","IBM Plex Sans Thai","Noto Sans Thai",Tahoma,sans-serif', BODY = '"IBM Plex Sans Thai","Noto Sans Thai",Tahoma,sans-serif';
  const font = (w, s, f) => `${w} ${s}px ${f}`;
  function box(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  const shade = (g, x0, y0, x1, y1, ...stops) => { const s = g.createLinearGradient(x0, y0, x1, y1); stops.forEach(([p, c]) => s.addColorStop(p, c)); return s; };
  // ย่อตัวหนังสือจนพอดีความกว้าง ชื่อร้านยาวแค่ไหนก็ไม่ล้น
  function fit(g, t, w, s, max, f) { do g.font = font(w, s, f); while (g.measureText(t).width > max && --s > 20); }
  async function ready(words) {
    const want = [[600, HEAD], [500, BODY], [600, BODY]].map(([w, f]) => document.fonts.load(font(w, 40, f), words));
    await Promise.race([Promise.all(want), new Promise(r => setTimeout(r, 4000))]).catch(() => {}); // โหลดฟอนต์ไม่ได้ ใช้ฟอนต์ของเครื่อง
  }
  async function wall() {
    const u = /url\(["']?(.*?)["']?\)/.exec(getComputedStyle(document.documentElement).getPropertyValue('--wall'))?.[1]; if (!u) return null;
    const i = new Image(); i.src = u; try { await i.decode(); return i; } catch { return null; }
  }
  /* d = {name, when, note, saleL, sale, cols: [หัวตาราง 3 ช่อง], rows: [{name, baht, pct, target, state: 'over' | 'ok' | '', main}]} */
  async function draw(d) {
    await ready([d.name, d.when, d.note, d.saleL, d.sale, ...d.cols, ...d.rows.map(r => r.name)].join(' ') + ' 0123456789.,%–-');
    const ROW = 112, TH = 84, top = d.note ? 446 : 400, H = top + TH + ROW * d.rows.length + 14 + M, c = document.createElement('canvas'); c.width = W * X; c.height = H * X;
    const g = c.getContext('2d'), img = await wall(); g.scale(X, X); g.textBaseline = 'alphabetic';
    // พื้นหลัง: ขอบดาวเคราะห์ภาพเดียวกับเว็บ หรี่ลงให้ตัวเลขเด่น
    g.fillStyle = '#04140e'; g.fillRect(0, 0, W, H);
    if (img) { const k = Math.max(W / img.width, H / img.height), w = img.width * k, h = img.height * k; g.drawImage(img, W - w, H - h, w, h); }
    g.fillStyle = shade(g, 0, 0, 0, H, [0, '#04140e80'], [.4, '#04140e4d'], [1, '#04140e33']); g.fillRect(0, 0, W, H);

    g.fillStyle = '#fff'; fit(g, d.name, 600, 54, W - M * 2, HEAD); g.fillText(d.name, M, 112);
    g.fillStyle = '#e3eee8'; g.font = font(500, 34, BODY); g.fillText(d.when, M, 166);
    if (d.note) { g.fillStyle = '#ffdc94'; fit(g, d.note, 500, 30, W - M * 2, BODY); g.fillText(d.note, M, 212); }
    const s = top - 134; g.fillStyle = '#e3eee8'; g.font = font(500, 32, BODY); g.fillText(d.saleL, M, s);
    g.fillStyle = '#fff'; fit(g, d.sale, 600, 88, W - M * 2, HEAD); g.fillText(d.sale, M, s + 88);

    const x = M - 16, w = W - x * 2, h = TH + ROW * d.rows.length + 14, in1 = x + 36, c3 = x + w - 36, wide = (f, a) => { g.font = f; return Math.max(...a.map(t => g.measureText(t).width)); };
    // ตำแหน่งคอลัมน์ตามตัวเลขที่ยาวสุด: ป้าย % กว้างเท่ากันทุกแถว
    const pw = Math.max(176, wide(font(600, 36, BODY), d.rows.map(r => r.pct)) + 40), pr = c3 - Math.max(92, wide(font(500, 36, BODY), d.rows.map(r => r.target))) - 36, c1 = pr - pw - 48, c2 = pr - 16;
    box(g, x, top, w, h, 40); g.save(); g.clip(); g.fillStyle = '#051711f7'; g.fillRect(x, top, w, h); g.fillStyle = shade(g, 0, top, 0, top + 150, [0, '#ffffff1c'], [1, '#ffffff00']); g.fillRect(x, top, w, 150); g.restore();
    g.font = font(500, 29, BODY); g.fillStyle = '#d3e2da'; g.textAlign = 'right'; d.cols.forEach((t, i) => g.fillText(t, [c1, c2, c3][i], top + 54));
    d.rows.forEach((r, i) => {
      const y = top + TH + ROW * i, mid = y + ROW / 2, near = r.main || d.rows[i - 1]?.main;
      if (!near) { g.fillStyle = '#ffffff24'; g.fillRect(in1, y, w - 72, 1.5); }
      if (r.main) { box(g, x + 12, y + 3, w - 24, ROW - 6, 28); g.fillStyle = shade(g, x, y, x + w, y + ROW, [0, '#ffbf3d52'], [1, '#ff9d0029']); g.fill(); g.lineWidth = 2; g.strokeStyle = '#ffcf73cc'; g.stroke(); }
      g.textAlign = 'left'; g.fillStyle = '#fff'; g.font = font(600, 37, HEAD); g.fillText(r.name, in1, mid + 13);
      g.textAlign = 'right'; g.font = font(600, 38, BODY); g.fillText(r.baht, c1, mid + 13);
      g.font = font(600, 36, BODY);
      if (r.state) { box(g, pr - pw, mid - 31, pw, 62, 31); g.fillStyle = r.state === 'over' ? '#b5341c' : '#177048'; g.fill(); g.fillStyle = '#fff'; g.textAlign = 'center'; g.fillText(r.pct, pr - pw / 2, mid + 12.5); g.textAlign = 'right'; }
      else g.fillText(r.pct, c2, mid + 12.5);
      g.font = font(500, 36, BODY); g.fillStyle = '#e3eee8'; g.fillText(r.target, c3, mid + 12.5);
    });
    box(g, x + 1, top + 1, w - 2, h - 2, 39); g.lineWidth = 2; g.strokeStyle = shade(g, x, top, x + w, top + h, [0, '#ffffffb3'], [.3, '#ffffff33'], [.7, '#ffffff29'], [1, '#ffffff80']); g.stroke();
    return new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('blob')), 'image/png'));
  }
  return { draw };
})();
