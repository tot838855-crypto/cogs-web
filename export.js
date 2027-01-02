/* สร้างไฟล์ Excel หน้าตาเหมือน Google Sheet เดิม แต่สูตรสรุปใช้ SUMIF ตามชื่อกลุ่ม
   เพิ่มหรือลบแถวในไฟล์แล้วยอดยังถูกต้อง */
const COGS_XLSX = (() => {
  const GREEN = 'FF274E13', YELLOW = 'FFFFE599', GREY = 'FFC0C0C0';
  const fill = argb => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });
  const plus = v => { const x = Math.round(v * 1e6) / 1e6; return x ? (x < 0 ? '-' : '+') + Math.abs(x) : ''; }; // ยอดใช้จากไฟล์เก่าที่รวมในค่าเฉลี่ย
  const crit = s => '"' + s.replace(/[~*?]/g, '~$&').replace(/"/g, '""') + '"';

  function addSheet(wb, rec, a, name, lead) {
    const ws = wb.addWorksheet(name, { views: [{ state: 'frozen', xSplit: 2, ySplit: 4 }] });
    ws.getCell('A2').value = 'myInventory Status All Items by Cost Center';
    ws.getCell('A2').font = { bold: true, size: 14 };
    ws.getCell('A3').value = 'Business Dates';
    ws.getCell('B3').value = rec.start ? [rec.start, rec.end].map(d => { const [y, m, x] = d.split('-').map(Number); return `${m}/${x}/${y}`; }).join(' - ') : rec.source;
    const head = [...COGS.FIELDS.map(f => COGS.LABEL[f]), 'Var.Baht', 'Theo.Baht', 'Use.Baht', ...(a.days ? ['เฉลี่ยใช้/วัน', 'พอใช้อีก (วัน)', 'Lead Time (วัน)'] : [])];
    head.forEach((h, i) => {
      const c = ws.getCell(4, i + 1); c.value = h; c.alignment = { wrapText: true, vertical: 'middle' };
      c.fill = fill(i > 12 ? GREEN : GREY); c.font = { bold: true, color: { argb: i > 12 ? 'FFFFFFFF' : 'FF000000' } };
    });
    ws.getCell('A5').value = rec.center; ws.getCell('A5').font = { bold: true };
    a.items.forEach((it, k) => {
      const r = k + 6;
      COGS.FIELDS.forEach((f, i) => { const c = ws.getCell(r, i + 1); c.value = it[f]; if (i > 2) c.numFmt = '#,##0.000'; });
      [[`D${r}*M${r}`, it.varB], [`J${r}*D${r}`, it.theoB], [`N${r}+O${r}`, it.useB]].forEach(([formula, result], i) => {
        const c = ws.getCell(r, 14 + i); c.value = { formula, result }; c.numFmt = '#,##0.00'; c.fill = fill(YELLOW);
      });
      if (a.days) [[it.avg.files > 1 || it.avg.use !== it.actual ? `(I${r}${plus(it.avg.use - it.actual)})/${it.avg.days}` : `I${r}/${it.avg.days}`, it.day, '#,##0.000'], [`IF(Q${r}>0,MAX(L${r},0)/Q${r},"")`, it.left ?? '', '#,##0.0']].forEach(([formula, result, fmt], i) => {
        const c = ws.getCell(r, 17 + i); c.value = { formula, result }; c.numFmt = fmt;
      });
      const d = a.days && lead?.(it); if (d) { const c = ws.getCell(r, 19); c.value = d[0] === d[1] ? d[0] : d.join('–'); c.alignment = { horizontal: 'right' }; }
    });
    const byGroup = (list, col) => list.map(g => `SUMIF(A:A,${crit(g.group)},${col}:${col})`).join('+') || '0';
    const L = a.line, put = (ref, value, fmt) => { const c = ws.getCell(ref); c.value = value; if (fmt) c.numFmt = fmt; return c; };
    const label = (ref, v) => { const c = put(ref, v); c.fill = fill(GREEN); c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; };
    label('U4', 'Sale'); put('V4', a.sale, '#,##0.00');
    label('U5', 'Waste');
    const n = a.items.length + 5;
    put('V5', rec.waste != null ? rec.waste : { formula: `SUMPRODUCT(K6:K${n},D6:D${n})`, result: a.wasteAuto }, '#,##0.00');
    label('U7', 'Actual Baht'); label('V7', ''); label('W7', 'Actual%'); label('X7', 'Target');
    // Item ที่ตั้งแยกจากกลุ่ม: บวกหรือหักทีละแถวต่อท้ายสูตรของกลุ่ม
    const g4 = new Map(a.groups.map(g => [g.group, g]));
    const fix = (col, now, was) => a.items.map((it, k) => { const x = now(it), y = was(g4.get(it.group)); return x === y ? '' : `${x ? '+' : '-'}${col}${k + 6}`; }).join('');
    [['Cog (Food)', 'food', 'SUM(P:P)-V9' + fix('P', i => i.bucket !== 'none', () => true)], ['Paper', 'paper', byGroup(a.groups.filter(g => g.bucket === 'paper'), 'P') + fix('P', i => i.bucket === 'paper', g => g.bucket === 'paper')], ['Cog', 'total', 'V8+V9'],
      ['Waste', 'waste', 'V5'], ['Variance', 'variance', byGroup(a.groups.filter(g => g.inVar), 'N') + fix('N', i => i.inVar, g => g.inVar)]].forEach(([t, k, formula], i) => {
      const r = 8 + i;
      label('U' + r, t); put('V' + r, { formula, result: L[k].baht }, '#,##0.00');
      put('W' + r, { formula: `IF(V$4>0,V${r}/V$4,"")`, result: L[k].pct == null ? '' : L[k].pct / 100 }, '0.00%');
      put('X' + r, L[k].target / 100, '0.0%');
    });
    if (a.draft) put('U14', 'ฉบับร่าง ค่าปรับแต่งยังไม่ตรงกับสาขาอื่น');
    const own = a.items.filter(i => i.set);
    if (own.length) { label('U16', 'ปรับราย Item'); label('V16', 'Variance'); label('W16', 'Item'); }
    own.forEach((i, k) => { put('U' + (17 + k), { food: 'Cog (Food)', paper: 'Paper', none: 'ไม่นับ' }[i.bucket]); put('V' + (17 + k), i.inVar ? 'รวม' : 'ไม่รวม'); put('W' + (17 + k), i.item); });
    [20, 44, 18, ...Array(10).fill(12), 13, 13, 13, 13, 13, 13, 3, 14, 15, 11, 10].forEach((w, i) => ws.getColumn(i + 1).width = w);
  }

  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function sheetName(rec, used) {
    const d = s => { const [y, m, x] = s.split('-'); return [+x, MON[m - 1], y.slice(2)]; };
    let s = 'Report';
    if (rec.start) { const a = d(rec.start), b = d(rec.end); s = `${a[0]}${a[1] === b[1] ? '' : ' ' + a[1]}-${b[0]} ${b[1]} ${b[2]}`; }
    let t = s, i = 2; while (used.has(t)) t = `${s} (${i++})`;
    used.add(t); return t;
  }

  // list: [{rec, a, lead}] lead = ฟังก์ชันหา Lead Time ของ Item คืน [น้อยสุด, มากสุด]
  async function build(ExcelJS, list) {
    const wb = new ExcelJS.Workbook(), used = new Set();
    wb.calcProperties.fullCalcOnLoad = true;
    list.forEach(({ rec, a, lead }) => addSheet(wb, rec, a, sheetName(rec, used), lead));
    return wb.xlsx.writeBuffer();
  }
  return { build };
})();
if (typeof module !== 'undefined') module.exports = COGS_XLSX;
