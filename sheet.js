// อ่านยอดขายและ Waste รายวันจาก Google Sheet ที่ผู้ใช้เชื่อมเอง (แท็บละสาขาต่อเดือน เช่น "ABC Dec.")
const SALES = (() => {
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], WD = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  const TABLE = 'J7:T39', STORE = 'J2:M2', NONE = '__no_such_tab__';
  const linkId = s => { const t = String(s ?? '').trim(); return (/\/spreadsheets\/(?:u\/\d+\/)?d\/([\w-]{20,})/.exec(t) || /^([\w-]{30,})$/.exec(t) || [])[1] || null; };
  const codes = s => [...new Set(String(s ?? '').split(/[,\n;/]+/).map(x => x.trim()).filter(Boolean))];
  // "ABC", "ABC Dec." หรือ "ABC Dec" ให้ผลเหมือนกัน ชื่อแท็บในชีตมีทั้งแบบมีจุดและไม่มีจุด
  const names = (code, m) => { const c = code.replace(new RegExp(`\\s+(${MON.join('|')})[a-z]*\\.?$`, 'i'), ''), a = [`${c} ${MON[m - 1]}.`, `${c} ${MON[m - 1]}`]; return m === 9 ? [...a, `${c} Sept.`, `${c} Sept`] : a; };
  const plain = s => String(s ?? '').toLowerCase().replace(/wing\s*stop/g, '').replace(/[^a-z0-9\u0e00-\u0e7f]/g, '');
  const same = (a, b) => { const x = plain(a), y = plain(b); return !!x && !!y && (x.includes(y) || y.includes(x)); };
  const err = (code, more) => Object.assign(new Error(code), { code }, more);

  const body = text => { const a = text.indexOf('{'), b = text.lastIndexOf('}'); if (a < 0 || b < a) throw err('closed'); let j; try { j = JSON.parse(text.slice(a, b + 1)); } catch { throw err('closed'); } if (j.status !== 'error') return j.table; if (/denied|auth|permission/i.test(JSON.stringify(j.errors ?? ''))) throw err('closed'); return null; };
  // ตาราง Date | Day | … | Actual Sales | … | Waste หาคอลัมน์จากหัวตาราง ไม่ใช่ลำดับ
  function daily(table) {
    const at = n => table.cols.findIndex(c => String(c.label ?? '').trim().toLowerCase() === n), [d, w, s, x, tc, ta] = ['date', 'day', 'actual sales', 'waste', 'tc', 'ta'].map(at);
    if (d < 0 || s < 0 || x < 0) return null;
    const val = (r, i) => { const v = r.c?.[i]?.v; return typeof v === 'number' && isFinite(v) ? v : null; }, days = new Map();
    for (const r of table.rows) {
      const raw = r.c?.[d]?.v, n = typeof raw === 'number' ? raw : +(/^Date\(\d+,\d+,(\d+)/.exec(raw ?? '') || [])[1] || +raw;
      if (Number.isInteger(n) && n >= 1 && n <= 31 && !days.has(n)) days.set(n, { sale: val(r, s), waste: val(r, x), tc: val(r, tc), ta: val(r, ta), wd: String(w < 0 ? '' : r.c?.[w]?.v ?? '').slice(0, 3).toLowerCase() });
    }
    return days.size ? days : null;
  }
  // ชื่อแท็บไม่มีปี จึงเทียบวันในสัปดาห์กับปฏิทินจริง
  function rightYear(days, y, m) {
    const a = [...days].filter(([d, x]) => WD.includes(x.wd) && d <= new Date(Date.UTC(y, m, 0)).getUTCDate());
    return !a.length || a.filter(([d, x]) => WD[new Date(Date.UTC(y, m - 1, d)).getUTCDay()] === x.wd).length * 2 > a.length;
  }

  // get(url) คืนข้อความ แยกไว้เพื่อให้ทดสอบได้โดยไม่ต้องต่อเน็ต
  function reader(id, get) {
    const seen = new Map();
    const ask = (tab, range, headers) => { const u = `https://docs.google.com/spreadsheets/d/${id}/gviz/tq?tqx=out:json&headers=${headers}&range=${range}&sheet=${encodeURIComponent(tab)}`; if (!seen.has(u)) seen.set(u, get(u).then(body)); return seen.get(u); };
    async function month(list, center, y, m) {
      const tabs = list.flatMap(c => names(c, m)), [none, ...got] = await Promise.all([NONE, ...tabs].map(t => ask(t, TABLE, 1)));
      const empty = JSON.stringify(none?.rows), found = [];
      await Promise.all(tabs.map(async (tab, i) => {
        const days = got[i] && daily(got[i]); if (!days) return;
        const store = String((await ask(tab, STORE, 0))?.rows?.[0]?.c?.filter(c => c?.v != null).at(-1)?.v ?? '').trim();
        // ชื่อแท็บที่ไม่มีจริง Google จะส่งแท็บแรกของไฟล์มาแทน ห้ามเอามาใช้เป็นยอดของสาขา
        if (JSON.stringify(got[i].rows) === empty && !same(store, center)) return;
        found.push({ tab, days, store, mine: same(store, center), order: i });
      }));
      const live = found.filter(f => rightYear(f.days, y, m)).sort((a, b) => a.order - b.order);
      if (!live.length) throw err(found.length ? 'year' : 'tab', { tab: found[0]?.tab || names(list[0], m)[0], m });
      const hit = live.find(f => f.mine) || live[0];
      if (!hit.mine && new Set(live.map(f => plain(f.store))).size > 1) throw err('store', { stores: live.map(f => f.store) });
      return hit;
    }
    // รวมยอดตั้งแต่ start ถึง end (YYYY-MM-DD) นับทั้งสองวัน
    return async function total(tabText, center, start, end) {
      const list = codes(tabText); if (!list.length) throw err('code');
      const out = { sale: 0, waste: 0, tabs: [], store: '', mine: true, noSale: [], noWaste: [], last: null, days: [], tc: 0, ta: null, noTc: [] }; let gross = 0, bills = 0;
      let [y, m] = start.split('-').map(Number); const [ey, em] = end.split('-').map(Number), jobs = [];
      for (; y < ey || (y === ey && m <= em); m === 12 ? (y++, m = 1) : m++) jobs.push([y, m, month(list, center, y, m)]);
      await Promise.all(jobs.map(j => j[2]));
      for (const [yy, mm, job] of jobs) {
        const h = await job, pre = `${yy}-${String(mm).padStart(2, '0')}-`, n = new Date(Date.UTC(yy, mm, 0)).getUTCDate();
        out.tabs.push(h.tab); out.store ||= h.store; out.mine &&= h.mine;
        for (let d = 1; d <= n; d++) {
          const iso = pre + String(d).padStart(2, '0'); if (iso < start || iso > end) continue;
          const v = h.days.get(d); if (!(v?.sale > 0)) { out.noSale.push(iso); continue; }
          out.sale += v.sale; out.last = iso; out.days.push([iso, v.sale]); if (v.waste == null) out.noWaste.push(iso); else out.waste += v.waste;
          // TA ของช่วง = ยอดบิลรวม ÷ จำนวนบิล ไม่ใช่เฉลี่ย TA รายวัน
          if (v.tc > 0) { out.tc += v.tc; if (v.ta > 0) { gross += v.ta * v.tc; bills += v.tc; } } else out.noTc.push(iso);
        }
      }
      out.sale = Math.round(out.sale * 100) / 100; out.waste = Math.round(out.waste * 100) / 100;
      out.ta = bills ? Math.round(gross / bills * 100) / 100 : null;
      out.blank = !out.waste && out.noWaste.length > 0; // ชีตยังไม่ลง Waste เลยสักวัน
      out.ready = out.last === end; // วันสุดท้ายยังไม่กรอก = ยอดยังไม่ครบ ยังไม่เอาไปใช้
      return out;
    };
  }
  const web = async u => { let r; try { r = await fetch(u, { credentials: 'omit' }); } catch { throw err(navigator.onLine === false ? 'offline' : 'closed'); } if (!r.ok) throw err('closed'); return r.text(); };
  return { linkId, codes, names, same, body, daily, rightYear, reader, web };
})();
if (typeof module !== 'undefined') module.exports = SALES;
