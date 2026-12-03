// Journal-style figures, drawn only from the repository's result files.
// Colours come from the page palette through the classes in css/site.css.
(function () {
  const SUP = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
  const pow10 = (k) => '10' + String(k).split('').map((c) => SUP[c]).join('');
  const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  const fmt = (v) => (Math.abs(v) >= 1000 ? (v / 1000).toFixed(v % 1000 ? 1 : 0) + 'k' : Number.isInteger(v) ? String(v) : v.toFixed(Math.abs(v) < 1 ? 2 : 1).replace(/\.?0+$/, ''));
  let uid = 0;

  function ticks(lo, hi, n = 5) {
    const span = hi - lo || 1, raw = span / n, mag = 10 ** Math.floor(Math.log10(raw));
    const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => span / s <= n + 0.5) || mag * 10;
    const out = []; for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + step * 1e-6; v += step) out.push(+v.toFixed(10));
    return out;
  }
  function marker(i, x, y) {
    const s = 2.8, c = `class="m${i % 3}"`;
    if (i % 3 === 0) return `<circle cx="${x}" cy="${y}" r="${s}" ${c}/>`;
    if (i % 3 === 1) return `<rect x="${x - s}" y="${y - s}" width="${2 * s}" height="${2 * s}" ${c}/>`;
    return `<path d="M${x} ${y - s - 0.8}L${x + s + 0.6} ${y + s}L${x - s - 0.6} ${y + s}Z" ${c}/>`;
  }

  // spec: { n, title, xlabel, ylabel, logy, ymin, ymax, series:[{name, pts:[[x,y]], ref}], bars:[[label,value]], legend }
  function figure(spec) {
    const W = 360, H = 262, L = 46, R = 12, T = 30, B = 40, w = W - L - R, h = H - T - B, id = 'f' + (++uid);
    let body = '';
    const text = (x, y, s, o = '') => `<text x="${x}" y="${y}" ${o}>${esc(s)}</text>`;
    if (spec.bars) {
      const max = Math.max(...spec.bars.map((b) => b[1])) || 1, top = max * 1.14, ty = ticks(0, max, 4).filter((v) => v <= top);
      const bw = w / spec.bars.length;
      for (const v of ty) { const y = T + h - (v / top) * h; body += `<path class="tick" d="M${L} ${y}h4"/>` + text(L - 5, y + 3.5, fmt(v), 'text-anchor="end" class="tk"'); }
      spec.bars.forEach(([lab, val], i) => {
        const bh = (val / top) * h, x = L + i * bw + bw * 0.16;
        if (val > 0) body += `<rect class="bar" x="${x.toFixed(1)}" y="${(T + h - bh).toFixed(1)}" width="${(bw * 0.68).toFixed(1)}" height="${bh.toFixed(1)}" fill="url(#${id}h)"/>`;
        body += text(L + i * bw + bw / 2, T + h + 13, lab, 'text-anchor="middle" class="tk"');
        body += text(L + i * bw + bw / 2, T + h - bh - 4, val.toLocaleString('en-US'), 'text-anchor="middle" class="tk"');
      });
    } else {
      const all = spec.series.flatMap((s) => s.pts).filter((p) => !spec.logy || p[1] > 0);
      let x0 = Math.min(...all.map((p) => p[0])), x1 = Math.max(...all.map((p) => p[0]));
      let y0 = Math.min(...all.map((p) => p[1])), y1 = Math.max(...all.map((p) => p[1]));
      if (spec.ymin != null) y0 = spec.ymin; if (spec.ymax != null) y1 = spec.ymax;
      let ty;
      if (spec.logy) { y0 = Math.floor(Math.log10(y0)); y1 = Math.ceil(Math.log10(y1)); if (y1 === y0) y1++; ty = []; const st = Math.max(1, Math.ceil((y1 - y0) / 5)); for (let k = y0; k <= y1; k += st) ty.push(k); }
      else { ty = ticks(y0, y1, 4); y0 = Math.min(y0, ty[0]); y1 = Math.max(y1, ty[ty.length - 1]); }
      const tx = spec.xticks || ticks(x0, x1, 5);
      const X = (x) => L + ((x - x0) / (x1 - x0 || 1)) * w, Y = (y) => T + h - (((spec.logy ? Math.log10(y) : y) - y0) / (y1 - y0 || 1)) * h;
      for (const v of tx) { const x = X(v); body += `<path class="tick" d="M${x.toFixed(1)} ${T + h}v-4M${x.toFixed(1)} ${T}v4"/>` + text(x.toFixed(1), T + h + 13, fmt(v), 'text-anchor="middle" class="tk"'); }
      for (const v of ty) { const y = T + h - ((v - y0) / (y1 - y0 || 1)) * h; body += `<path class="tick" d="M${L} ${y.toFixed(1)}h4M${L + w} ${y.toFixed(1)}h-4"/>` + text(L - 5, y + 3.5, spec.logy ? pow10(v) : fmt(v), 'text-anchor="end" class="tk"'); }
      const named = spec.series.filter((s) => !s.ref);
      // draw the accent series last so it sits on top
      [...spec.series].reverse().forEach((s) => {
        const i = named.indexOf(s);
        const pts = s.pts.filter((p) => !spec.logy || p[1] > 0).map((p) => [X(p[0]), Y(p[1])]);
        if (!pts.length) return;
        body += `<path class="${s.ref ? 'sr' : 's' + (i % 3)}" d="M${pts.map((p) => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L')}" clip-path="url(#${id}c)"/>`;
        if (!s.ref) body += pts.map((p) => marker(i, +p[0].toFixed(1), +p[1].toFixed(1))).join('');
        if (s.ref) { const p = pts[pts.length - 1]; body += text(Math.min(p[0] - 3, L + w - 4), Math.max(p[1] - 4, T + 10), s.name, 'text-anchor="end" class="rf"'); }
      });
      if (named.length > 1) {
        const pos = spec.legend || 'tl', lw = 30 + Math.max(...named.map((s) => s.name.length)) * 4.7, lx = pos.includes('l') ? L + 9 : L + w - lw, ly = pos.includes('t') ? T + 12 : pos.includes('m') ? T + h / 2 - named.length * 6 + 6 : T + h - named.length * 12 - 2;
        named.forEach((s, k) => { const y = ly + k * 12; body += `<path class="s${k % 3}" d="M${lx} ${y}h18"/>` + marker(k, lx + 9, y) + text(lx + 23, y + 3.5, s.name, 'class="lg"'); });
      }
    }
    return `<svg class="ch" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${esc(spec.title)}">
  <defs><clipPath id="${id}c"><rect x="${L}" y="${T - 4}" width="${w}" height="${h + 8}"/></clipPath>
  <pattern id="${id}h" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect class="hbg" width="4" height="4"/><path class="hln" d="M0 0v4"/></pattern></defs>
  <text x="2" y="15" class="nn">${spec.n ?? ''}</text><text x="${spec.n != null ? 20 : 2}" y="15" class="tt">${esc(spec.title)}</text>
  <rect class="frame" x="${L}" y="${T}" width="${w}" height="${h}"/>
  ${body}
  <text x="${L + w / 2}" y="${H - 6}" text-anchor="middle" class="ax">${esc(spec.xlabel || '')}</text>
  <text transform="translate(11 ${T + h / 2}) rotate(-90)" text-anchor="middle" class="ax">${esc(spec.ylabel || '')}</text>
</svg>`;
  }

  // One spec per result file. Each reads only window.PQB (written by tools/build_site_data.py).
  function specs(D) {
    const short = { 'depth check and co-signature': 'co-sig', 'pin stage': 'pin', 'shared table': 'table', 'round 1': 'round 1', 'round 2': 'round 2' };
    const byShare = {};
    for (const r of D.slots) (byShare[r.opt_in_percent] ||= []).push([r.reserved_slots, r.mean_reach_percent]);
    return {
      toy: { title: 'Owner adds, redirector multiplies', xlabel: 'puzzle size (bits), toy model', ylabel: 'mean tries', logy: true, legend: 'tl', xticks: D.toy.map((r) => r.puzzle_bits),
        series: [{ name: 'owner', pts: D.toy.map((r) => [r.puzzle_bits, r.owner_mean_tries]) }, { name: 'redirector', pts: D.toy.map((r) => [r.puzzle_bits, r.redirector_mean_tries]) },
          { name: '3·2ᵏ', ref: true, pts: D.toy.map((r) => [r.puzzle_bits, r.owner_expected]) }, { name: '2³ᵏ', ref: true, pts: D.toy.map((r) => [r.puzzle_bits, r.redirector_expected]) }] },
      reach: { title: 'How far an opt-in transaction travels', xlabel: 'nodes opted in (%)', ylabel: 'opt-in nodes reached (%)', ymin: 0, ymax: 100, legend: 'br',
        series: [{ name: '2 reserved slots', pts: D.netsim.map((r) => [r.opt_in_percent, r.preferential_mean_reach_percent]) }, { name: 'random peering', pts: D.netsim.map((r) => [r.opt_in_percent, r.random_mean_reach_percent]) }] },
      slots: { title: 'Reach by reserved peer slots', xlabel: 'reserved outbound slots', ylabel: 'opt-in nodes reached (%)', ymin: 0, ymax: 100, legend: 'br', xticks: [0, 1, 2, 3, 4],
        series: Object.entries(byShare).sort((a, b) => a[0] - b[0]).map(([share, pts]) => ({ name: share.replace(/\.0$/, '') + '% opted in', pts })) },
      bytes: { title: 'Locking script: bytes by part', xlabel: `part of the ${D.lock.script_bytes.toLocaleString('en-US')}-byte script`, ylabel: 'bytes', bars: D.lock.parts.map((p) => [short[p.name], p.bytes]) },
      opcodes: { title: 'Counted opcodes by part', xlabel: `part (${D.lock.opcodes} of 201 allowed)`, ylabel: 'opcodes', bars: D.lock.parts.map((p) => [short[p.name], p.opcodes]) },
      census: { title: 'Most used opcodes in the lock', xlabel: 'opcode (pushes left out)', ylabel: 'times used',
        bars: D.lock.census.filter(([w]) => !/^P\d+$/.test(w) && !/^\d+$/.test(w)).slice(0, 6).map(([w, n]) => [({ EQUALVERIFY: 'EQVERIFY', RIPEMD160: 'RMD160' })[w] || w, n]) },
      ratio: { title: 'Redirector tries per owner try', xlabel: 'puzzle size (bits), toy model', ylabel: 'ratio', logy: true, legend: 'tl', xticks: D.toy_detail.map((r) => r.puzzle_bits),
        series: [{ name: 'measured', pts: D.toy_detail.map((r) => [r.puzzle_bits, r.ratio_measured]) }, { name: '2³ᵏ / 3·2ᵏ', pts: D.toy_detail.map((r) => [r.puzzle_bits, r.ratio_expected]) }] },
      hops: { title: 'Hops to reach an opted-in node', xlabel: 'nodes opted in (%)', ylabel: 'mean hops', ymin: 0, legend: 'tr',
        series: [{ name: '2 reserved slots', pts: D.net_detail.map((r) => [r.opt_in_percent, r.reserved_hops_mean]) }, { name: 'random peering', pts: D.net_detail.map((r) => [r.opt_in_percent, r.random_hops_mean]) }] },
      include: { title: 'Chance a spend is mined within n blocks', xlabel: 'blocks waited', ylabel: 'chance (%)', ymin: 0, ymax: 100, legend: 'br', xticks: [0, 12, 24, 36, 48, 60, 72],
        series: D.calc.inclusion.filter((r) => [25, 10, 5].includes(r.share_percent)).sort((a, b) => b.share_percent - a.share_percent).map((r) => ({ name: r.share_percent + '% of hashrate opted in', pts: r.curve })) },
      unlock: { title: `Unlock data: ${D.spend.unlock_sizes.reduce((a, b) => a + b[1], 0)} items by size`, xlabel: 'item size (bytes); "n" is a small number', ylabel: 'items', bars: D.spend.unlock_sizes.map(([k, v]) => [k === 0 ? 'n' : String(k), v]) },
    };
  }
  window.PQBCharts = { figure, specs };
})();
