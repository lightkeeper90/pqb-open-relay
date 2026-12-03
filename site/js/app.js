// Pages and routing. Every number on every page is read from data/data.js,
// which tools/build_site_data.py writes from the repository's own files.
(function () {
  const D = window.PQB, { figure, specs } = window.PQBCharts, F = specs(D);
  const $ = (s, el = document) => el.querySelector(s);
  const page = $('#page');
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const num = (n) => Number(n).toLocaleString('en-US');
  const day = (iso) => new Date(iso + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  const sec = (t) => `<div class="sec"><span>${esc(t)}</span></div>`;
  const fig = (key, n, href) => `<a class="fig"${href ? ` href="${href}"` : ''}>${figure({ ...F[key], n })}</a>`;
  const short = (h) => h.slice(0, 8) + '…' + h.slice(-8);

  function md(text) {
    const html = window.DOMPurify.sanitize(window.marked.parse(text, { gfm: true }), { FORBID_TAGS: ['img', 'style', 'iframe', 'form', 'input'] });
    const el = document.createElement('div'); el.className = 'md'; el.innerHTML = html;
    el.querySelectorAll('a[href]').forEach((a) => { if (/^https?:/.test(a.getAttribute('href'))) { a.target = '_blank'; a.rel = 'noopener noreferrer'; } });
    return el;
  }
  const rulesTable = (rules) => `<table class="claims"><thead><tr><th>Rule</th><th>Result</th><th>Read from the bytes</th></tr></thead><tbody>${rules.map(([name, ok, detail]) => `<tr><td>${esc(name)}</td><td class="r">${ok ? 'pass' : 'fail'}</td><td class="num">${esc(detail || '')}</td></tr>`).join('')}</tbody></table>`;

  // ---------- home ----------
  function home() {
    const s = D.spend.report, t = D.status;
    const out = [`<b>$ python -m pqbrelay check vectors/spend.hex --prev vectors/lock.hex</b>`,
      `txid   ${short(D.spend.txid)}`, `kind   ${s.kind}`, `size   ${num(s.size)} bytes, ${num(s.vsize)} vB`,
      `fee    ${num(s.fee_sats)} sats, ${s.feerate_sat_per_vb} sat/vB`,
      ...s.rules.map(([name, ok, detail]) => `  <span class="ok">[${ok ? 'pass' : 'FAIL'}]</span> ${esc(name)}${detail ? '  (' + esc(detail) + ')' : ''}`),
      `<b>RESULT: ${s.passes ? 'inside the template rule' : 'REJECTED by the template rule'}</b>`].join('\n');
    page.className = 'home';
    page.innerHTML = `
    <div class="strip"><span class="tag">DRAFT</span><span class="txt">A concept. No node patch exists and nothing here was run on the Bitcoin network.</span></div>
    <div class="plate"><div class="figs">
      ${fig('toy', 1, '#/models')}${fig('reach', 2, '#/models')}${fig('slots', 3, '#/models')}
      ${fig('bytes', 4, '#/tx')}${fig('opcodes', 5, '#/tx')}${fig('unlock', 6, '#/tx')}
    </div></div>
    <p class="cap"><b>Figures 1–6</b> — a toy spend; two runs of a relay model; and three readings of the real mainnet lock and spend. Each is drawn from a result file that <code>verify.py</code> reproduces. <a href="#/verify">source →</a></p>
    <p class="lead">PQB Open Relay is a draft proposal to let <b>any node</b> pass along, and <b>any miner</b> include, PQB post-quantum Bitcoin transactions.</p>
    <p class="small">PQB (Fireblocks, 1 December 2026) locks bitcoin behind hashes instead of an elliptic-curve key, with no fork. But its transactions break ${D.cited.flags.length} relay rules, so they cannot travel the network: today they reach a block through one mining pool's private endpoint. This proposal is an opt-in node rule that recognises the one known ${num(D.lock.script_bytes)}-byte script and nothing else.</p>
    <a class="labcard" href="#/tx" aria-label="See the checker run on both mainnet transactions">
      <span class="shot"><pre>${out}</pre></span>
      <span class="side">
        <span class="caps">The checker · block ${num(D.spend.block)}</span>
        <span class="h">Run on the real spend</span>
        <span class="q">The first PQB spend on mainnet, checked against every rule in the proposal that can be read from its bytes.</span>
        <span class="n">A static check: it parses the bytes and matches a template. It does not execute the script or verify a signature.</span>
        <span class="btn">Both transactions →</span>
      </span>
    </a>
    <div class="tiles">
      <div class="tile"><div class="v">${num(D.lock.script_bytes)}</div><div class="k">bytes in the lock</div><div class="d">measured on mainnet</div></div>
      <div class="tile"><div class="v">${D.lock.opcodes} / 201</div><div class="k">opcodes used</div><div class="d">of the consensus limit</div></div>
      <div class="tile"><div class="v">${D.cited.flags.length}</div><div class="k">relay rules broken</div><div class="d">cited, paper table 8</div></div>
      <div class="tile"><div class="v">${t.tests_run - t.tests_failed} / ${t.tests_run}</div><div class="k">tests pass</div><div class="d">one command re-runs all</div></div>
      <div class="tile"><div class="v">Draft</div><div class="k">the proposal</div><div class="d">not submitted anywhere</div></div>
    </div>
    <p class="fine">Independent work, not affiliated with or endorsed by Fireblocks, StarkWare, MARA or Bitcoin Core. PQB itself is described by its authors as unaudited research code. The numbers above were read from the repository's own status file, written by its checker on ${day(t.written)}.</p>
    ${sec('The gap')}
    <div class="rows">
      <div class="row"><span class="id">01</span><span class="t">One door</span><span class="m">cited §8.2</span><span class="s">Both the lock and the spend go to a miner directly. In practice that is one pool's submission endpoint and its terms.</span></div>
      <div class="row"><span class="id">02</span><span class="t">A willing miner on stock software cannot help</span><span class="m">cited §8.1</span><span class="s">Every mempool path in the reference node software applies the rule PQB depends on breaking, under any setting.</span></div>
      <div class="row"><span class="id">03</span><span class="t">No way to bid higher</span><span class="m">cited §9</span><span class="s">The fee is fixed before the search and cannot be raised. A holder who is being ignored cannot fix it with money.</span></div>
      <div class="row"><span class="id">04</span><span class="t">Reorgs send the holder back through the same door</span><span class="m">cited §9</span><span class="s">A spend dropped by a chain reorganisation must be resubmitted by hand, as the identical bytes.</span></div>
      <div class="row"><span class="id">05</span><span class="t">Small miners are cut out</span><span class="m">follows from 02</span><span class="s">A solo miner cannot include a PQB transaction, not even their own.</span></div>
    </div>
    ${sec('What is proposed')}
    <div class="rows">
      <div class="row"><span class="id">T</span><span class="t">Recognise one template</span><span class="m"><b>BUILT</b> · static check</span><span class="s">Byte for byte, is this the known PQB program and nothing else? Look-alikes are refused.</span></div>
      <div class="row"><span class="id">S1</span><span class="t">Accept and mine, opt-in</span><span class="m">proposed</span><span class="s">For that template only, a node relaxes exactly the ${D.cited.flags.length} rules PQB needs (${D.cited.flags.join(', ')}), so a willing miner can put the transaction in a block. Nothing is relayed.</span></div>
      <div class="row"><span class="id">S2</span><span class="t">Relay, opt-in</span><span class="m">proposed</span><span class="s">Opted-in nodes pass these transactions to each other and keep two connection slots for one another, so a path exists between them.</span></div>
    </div>
    ${sec('Where it stands')}
    <div class="ladder">
      <div class="rung on"><div class="n">01</div><div class="t">Written</div><div class="d">Proposal, checker, tests, two models.</div></div>
      <div class="rung"><div class="n">02</div><div class="t">Posted</div><div class="d">Not yet. No developer has reviewed it.</div></div>
      <div class="rung"><div class="n">03</div><div class="t">Node patch</div><div class="d">Does not exist. A sketch only.</div></div>
      <div class="rung"><div class="n">04</div><div class="t">In a release</div><div class="d">Far off, and default off if ever.</div></div>
    </div>
    ${sec('The labels')}
    <dl class="kv">
      <dt>Cited</dt><dd>From the PQB whitepaper or its repository, with the section.</dd>
      <dt>Measured</dt><dd>Computed by this repository's code from the two mainnet transactions. <a href="#/verify">One command</a> reproduces it.</dd>
      <dt>Proposed</dt><dd>A suggestion. Not built into any node, not tested on any network.</dd>
    </dl>
    ${sec('Paper')}
    <div class="paperbar"><span class="caps">PQB Open Relay · v${esc(D.version)}</span><span><a class="chip" href="#/verify">verify</a> <a class="chip dim" href="#/limits">limits</a> <a class="chip dim" href="https://github.com/lightkeeper90/pqb-open-relay" target="_blank" rel="noopener noreferrer">GitHub ↗</a></span></div>
    <div class="paper" id="paper"></div>`;
    $('#paper').appendChild(md(D.proposal));
  }

  // ---------- the two transactions ----------
  function tx() {
    const L = D.lock, S = D.spend;
    page.className = '';
    page.innerHTML = `
    <h1 class="title">The two mainnet transactions</h1>
    <p class="small">The first PQB lock and spend on Bitcoin, published by the PQB authors. The raw bytes are in the repository's <code>vectors/</code> folder; the checker recomputes both transaction ids from them. Everything on this page is <b>measured</b> from those bytes.</p>
    ${sec('Lock · block ' + num(L.block))}
    <dl class="kv">
      <dt>Transaction</dt><dd><code>${esc(L.txid)}</code></dd>
      <dt>Size</dt><dd>${num(L.size)} bytes, ${num(L.vsize)} vB</dd>
      <dt>Locking script</dt><dd>${num(L.script_bytes)} bytes, ${L.opcodes} counted opcodes, ${L.sigops} legacy sigops</dd>
      <dt>Value locked</dt><dd>${num(L.value)} sats</dd>
      <dt>Free-form bytes</dt><dd>${num(L.report.free_form_bytes)} of ${num(L.script_bytes)} (the contents of the 20-byte pushes)</dd>
    </dl>
    ${rulesTable([...L.script_rules, ...L.report.rules])}
    <div class="plate narrow"><div class="figs two">${fig('bytes', 4)}${fig('opcodes', 5)}</div></div>
    <p class="cap"><b>Figures 4–5</b> — where the bytes and the opcode budget go. The table of ${L.parts[2].bytes / 31} hashed secrets takes most of the bytes and none of the opcodes.</p>
    <h3 style="margin-top:22px">The script, as words</h3>
    <p class="fine">Pushes are written P&lt;length&gt;. This is the shape the template check matches.</p>
    ${L.parts.map((p) => `<p class="small" style="margin:14px 0 0"><b>${esc(p.name)}</b> · ${num(p.bytes)} bytes · ${p.opcodes} opcodes</p><pre class="src">${esc(p.words)}</pre>`).join('')}
    ${sec('Spend · block ' + num(S.block))}
    <dl class="kv">
      <dt>Transaction</dt><dd><code>${esc(S.txid)}</code></dd>
      <dt>Size</dt><dd>${num(S.size)} bytes, ${num(S.vsize)} vB</dd>
      <dt>Unlock data</dt><dd>${num(S.unlock_bytes)} bytes</dd>
      <dt>Fee</dt><dd>${num(S.report.fee_sats)} sats, ${S.report.feerate_sat_per_vb} sat/vB</dd>
    </dl>
    ${rulesTable(S.report.rules)}
    <div class="onefig">${fig('unlock', 6)}</div>
    <p class="cap"><b>Figure 6</b> — the unlock data by item size: revealed secrets, half-openings, keys and one ordinary signature.</p>
    <p class="fine">Not checked here: the rule that matters most, running the script with ${D.cited.flags.length} relay flags removed. This repository has no script interpreter. That the spend fails exactly those flags is the paper's finding (table 8), not re-run here.</p>`;
  }

  // ---------- the two models ----------
  function models() {
    const row = (cells) => `<tr>${cells.map((c) => `<td class="num">${c}</td>`).join('')}</tr>`;
    page.className = '';
    page.innerHTML = `
    <h1 class="title">Models</h1>
    <p class="small">Two small models, both seeded so they print the same numbers on any machine. They show the shape of an argument. Neither is a measurement of the real scheme or the real network.</p>
    ${sec('A toy lock and spend')}
    <p class="small">Three hash puzzles of <i>k</i> bits each. The owner solves them one after another, so the work adds up. Someone who saw the spend and wants to send the coins elsewhere holds only the secrets it revealed, so their choice is fixed, and all three puzzles have to come out solved on the same try: the odds multiply.</p>
    <div class="onefig">${fig('toy', 1)}</div>
    <table class="claims"><thead><tr><th>Puzzle bits</th><th>Runs</th><th>Owner, mean tries</th><th>Expected 3·2ᵏ</th><th>Redirector, mean tries</th><th>Expected 2³ᵏ</th></tr></thead><tbody>
      ${D.toy.map((r) => row([r.puzzle_bits, r.runs, num(r.owner_mean_tries), num(r.owner_expected), num(r.redirector_mean_tries), num(r.redirector_expected)])).join('')}
    </tbody></table>
    <p class="fine">Left out: the real puzzle (about 45.4 bits, built from signature key recovery), the ordinary co-signature, the signature menus and the real transaction format. The real scheme's numbers are in the PQB paper, not here.</p>
    ${sec('How far an opt-in transaction travels')}
    <p class="small">A PQB transaction can only hop between two nodes that both accept it. The model builds a random peer graph, opts in a share of the nodes, drops a transaction at one of them and counts how many of the other opt-in nodes ever hear about it.</p>
    <div class="plate narrow"><div class="figs two">${fig('reach', 2)}${fig('slots', 3)}</div></div>
    <table class="claims"><thead><tr><th>Nodes opted in</th><th>Reached, random peering</th><th>Reached, 2 reserved slots</th><th>Nodes</th><th>Trials</th></tr></thead><tbody>
      ${D.netsim.map((r) => row([r.opt_in_percent + '%', r.random_mean_reach_percent + '%', r.preferential_mean_reach_percent + '%', num(r.nodes), r.trials])).join('')}
    </tbody></table>
    <p class="fine">Left out: latency, hash power, churn, and real peer-selection behaviour. It answers one question, whether a path exists, and it is why the proposal reserves peer slots.</p>`;
  }

  function limits() {
    page.className = '';
    page.innerHTML = `<div class="paperbar"><span class="caps">Limits</span><span><a class="chip dim" href="#/">home</a></span></div><div class="paper" id="lim"></div>`;
    $('#lim').appendChild(md(D.limits));
  }

  function verify() {
    const t = D.status;
    page.className = '';
    page.innerHTML = `
    <h1 class="title">Verify</h1>
    <p class="small">One command re-runs the tests, re-checks the two mainnet transactions, re-runs both models and compares every number with the stored results. Python 3, no packages to install, about half a minute.</p>
    <pre class="src">git clone https://github.com/lightkeeper90/pqb-open-relay
cd pqb-open-relay
python verify.py</pre>
    ${sec('Last report · written ' + day(t.written))}
    <table class="claims"><thead><tr><th>Check</th><th>What ran</th><th>Result</th></tr></thead><tbody>
      ${t.rows.map((r) => `<tr><td>${esc(r[0])}</td><td>${esc(r[1])}</td><td class="r">${esc(r[2])}</td></tr>`).join('')}
    </tbody></table>
    ${sec('Check a transaction yourself')}
    <pre class="src">python -m pqbrelay check vectors/lock.hex
python -m pqbrelay check vectors/spend.hex --prev vectors/lock.hex
python -m pqbrelay script vectors/lock.hex
python -m pqbrelay toy</pre>
    ${sec('The pinned template')}
    <dl class="kv"><dt>Skeleton SHA-256</dt><dd><code>${esc(D.skeleton)}</code></dd></dl>
    <p class="fine">The locking script with every 20-byte push zeroed. Pinned to one mainnet example; a real node patch must use the template exported by the PQB reference implementation.</p>`;
  }

  // ---------- routing, chrome ----------
  const ROUTES = { '': home, tx, models, limits, verify };
  function route() {
    const r = location.hash.replace(/^#\/?/, '').split('/')[0];
    (ROUTES[r] || home)();
    document.querySelectorAll('[data-r]').forEach((a) => a.classList.toggle('on', a.dataset.r === (ROUTES[r] ? r || 'home' : 'home')));
    window.scrollTo(0, 0);
  }
  function chrome() {
    $('#ver').textContent = 'v' + D.version;
    $('#foot-l').textContent = 'Independent draft · not affiliated with Fireblocks, StarkWare, MARA or Bitcoin Core';
    $('#foot-r').textContent = `${D.status.tests_run - D.status.tests_failed} / ${D.status.tests_run} tests pass · checked ${day(D.status.written)}`;
  }
  chrome();
  window.addEventListener('hashchange', route);
  route();
})();
