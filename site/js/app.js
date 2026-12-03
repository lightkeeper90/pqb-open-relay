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
    <div class="paperbar"><span class="caps">PQB Open Relay · v${esc(D.version)}</span><span><a class="chip" href="#/verify">verify</a> <a class="chip dim" href="https://github.com/Dolaporr/pqb-open-relay" target="_blank" rel="noopener noreferrer">GitHub ↗</a></span></div>
    <div class="paper" id="paper"></div>`;
    $('#paper').appendChild(md(D.proposal));
  }

  // ---------- helpers for the long pages ----------
  const tbl = (head, rows, opts = {}) => `<table class="claims"><thead><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, k) => `<td class="${(opts.text || []).includes(k) ? '' : 'num'}">${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  const hex = (h) => `<code>${esc(h)}</code>`;
  const pct = (v) => v + '%';
  const pow2 = (x) => '2<sup>' + x + '</sup>';
  const sci = (v) => { const e = Math.floor(Math.log10(v)); return (v / 10 ** e).toFixed(2) + ' × 10<sup>' + e + '</sup>'; };
  const sub = (t) => `<h3 class="sub">${esc(t)}</h3>`;

  // ---------- the two transactions ----------
  function tx() {
    const L = D.lock, S = D.spend, C = D.cited;
    const pushBytes = L.census.filter(([w]) => /^P\d+$/.test(w));
    const ops = L.census.filter(([w]) => !/^P\d+$/.test(w));
    page.className = '';
    page.innerHTML = `
    <h1 class="title">The two mainnet transactions</h1>
    <p class="small">The first PQB lock and spend on Bitcoin, published by the PQB authors. The raw bytes are in the repository's <code>vectors/</code> folder; the checker recomputes both transaction ids from them. Everything on this page is <b>measured</b> from those bytes unless a line says <b>cited</b> (from the PQB paper) or <b>calculated</b> (plain arithmetic on measured numbers).</p>
    <dl class="kv">
      <dt>Lock</dt><dd>block ${num(L.block)} · ${num(L.size)} bytes · ${num(L.value)} sats locked</dd>
      <dt>Spend</dt><dd>block ${num(S.block)} · ${num(S.size)} bytes · ${num(S.output_value)} sats out, ${num(S.report.fee_sats)} sats fee</dd>
      <dt>Apart</dt><dd>${S.blocks_after_lock} blocks</dd>
      <dt>On this page</dt><dd>the lock field by field · the script opened up · what the checker refuses · what a lock costs the network · the spend field by field · all ${S.items.length} unlock items · the ${C.flags.length} relay rules · fees</dd>
    </dl>

    ${sec('Lock · block ' + num(L.block))}
    <dl class="kv">
      <dt>Transaction</dt><dd><code>${esc(L.txid)}</code></dd>
      <dt>Size</dt><dd>${num(L.size)} bytes, ${num(L.vsize)} vB, weight ${num(L.weight)}</dd>
      <dt>Locking script</dt><dd>${num(L.script_bytes)} bytes, ${L.opcodes} counted opcodes, ${L.sigops} legacy sigops</dd>
      <dt>Value locked</dt><dd>${num(L.value)} sats</dd>
      <dt>Fee</dt><dd>${num(L.fee_cited)} sats (cited: its input is not in <code>vectors/</code>)</dd>
      <dt>Free-form bytes</dt><dd>${num(L.report.free_form_bytes)} of ${num(L.script_bytes)} (the contents of the 20-byte pushes)</dd>
    </dl>
    ${sub('Field by field')}
    <p class="small">The whole transaction as it is serialized. The byte counts add up to ${num(L.size)}. The locking script is ${(L.share_of_tx * 100).toFixed(1)}% of it.</p>
    ${tbl(['Field', 'Bytes', 'Value'], L.anatomy.map((r) => [esc(r[0]), num(r[1]), /^[0-9a-f]{64}:/.test(r[2]) ? hex(r[2]) : esc(r[2])]), { text: [0, 2] })}
    ${sub('The rules it passes')}
    ${rulesTable([...L.script_rules, ...L.report.rules])}

    ${sec('The locking script, opened up')}
    <p class="small">One program of ${num(L.tokens)} tokens: ${num(L.pushes)} data pushes and ${num(L.tokens - L.pushes)} opcodes. Bitcoin counts ${L.opcodes} of those opcodes against its limit of 201, because a multi-signature check also counts one for every key it is given.</p>
    <div class="plate"><div class="figs">${fig('bytes', 4)}${fig('opcodes', 5)}${fig('census', 7)}</div></div>
    <p class="cap"><b>Figures 4, 5, 7</b> — where the bytes go, where the opcode budget goes, and which opcodes do the work. The table of ${L.parts[2].bytes / 31} hashed secrets takes most of the bytes and none of the opcodes.</p>
    ${sub('The five parts')}
    ${tbl(['Part', 'Bytes', 'Share of script', 'Counted opcodes'], L.parts.map((p) => [esc(p.name), num(p.bytes), (100 * p.bytes / L.script_bytes).toFixed(1) + '%', p.opcodes]), { text: [0] })}
    ${sub('Every token, counted')}
    <p class="small">Pushes are written P&lt;length&gt;. The ${pushBytes.map(([w, n]) => `${n} × ${w}`).join(', ')} are data. Everything else is an opcode:</p>
    ${tbl(['Opcode', 'Times used'], ops.map(([w, n]) => [esc(w), n]), { text: [0] })}
    ${sub('The shared table')}
    <p class="small">${L.parts[2].bytes / 31} entries of 31 bytes each. An entry is a 9-byte dummy signature that only carries the entry's number, then the 20-byte hash of one secret. ${L.parts[2].bytes / 31} × 31 = ${num(L.parts[2].bytes)} bytes. The first three and the last:</p>
    ${tbl(['Entry', 'Dummy signature (9 bytes)', 'Hash of the secret (20 bytes)'], L.table.map((t) => [t[0], hex(t[1]), hex(t[2])]))}
    ${sub('The three menus')}
    <p class="small">Each stage carries a short list of 20-byte entries of its own. The first two of each:</p>
    ${tbl(['Stage', 'Entries', 'First two'], L.menus.map((m) => [esc(m[0]), m[1], m[2].map(hex).join('<br>')]), { text: [0] })}
    <dl class="kv"><dt>Co-signer key hash</dt><dd><code>${esc(L.key_hash)}</code> (the one ordinary key the script also asks for)</dd></dl>
    ${sub('The script, as words')}
    <p class="fine">This is the shape the template check matches.</p>
    ${L.parts.map((p) => `<p class="small" style="margin:14px 0 0"><b>${esc(p.name)}</b> · ${num(p.bytes)} bytes · ${p.opcodes} opcodes</p><pre class="src">${esc(p.words)}</pre>`).join('')}

    ${sec('What the checker refuses')}
    <p class="small">The rule is useful only if it is narrow. Each row is the real script with one small change, run through the same check. A different owner's commitments pass, because the template leaves the 20-byte contents free. Any change to the program does not.</p>
    ${tbl(['Change', 'Bytes', 'Result', 'First rule it breaks'], L.lookalikes.map((r) => [esc(r[0]), num(r[1]), `<span class="${r[2] === 'accepted' ? 'yes' : 'no'}">${r[2]}</span>`, esc(r[3])]), { text: [0, 3] })}

    ${sec('What a lock costs the network')}
    <p class="small">An unspent PQB output sits in every node's set of unspent outputs until it is spent. These are <b>calculated</b> from the measured sizes.</p>
    <dl class="kv">
      <dt>Output size</dt><dd>${num(L.output_bytes)} bytes (8 value + 3 length + ${num(L.script_bytes)} script). An ordinary output is 31 to 43.</dd>
      <dt>Dust floor</dt><dd>(${num(L.output_bytes)} + 148) × 3 = ${num(L.dust_floor)} sats. The mainnet lock held ${num(L.value)}.</dd>
      <dt>Per block, by size</dt><dd>at most ${num(L.per_block_by_size)} lock transactions in 1,000,000 vB</dd>
      <dt>Per block, by sigops</dt><dd>${L.sigops} legacy sigops each, cost ${L.sigops * 4}; at most ${num(L.per_block_by_sigops)} in the 80,000 budget</dd>
      <dt>Share of one block</dt><dd>lock ${(L.vsize / 10000).toFixed(2)}%, spend ${(S.vsize / 10000).toFixed(2)}% of 1,000,000 vB</dd>
    </dl>

    ${sec('Spend · block ' + num(S.block))}
    <dl class="kv">
      <dt>Transaction</dt><dd><code>${esc(S.txid)}</code></dd>
      <dt>Size</dt><dd>${num(S.size)} bytes, ${num(S.vsize)} vB, weight ${num(S.weight)}</dd>
      <dt>Unlock data</dt><dd>${num(S.unlock_bytes)} bytes in ${S.items.length} items</dd>
      <dt>Pays to</dt><dd>${num(S.output_value)} sats, ${esc(S.output_type)}</dd>
      <dt>Fee</dt><dd>${num(S.input_value)} − ${num(S.output_value)} = ${num(S.report.fee_sats)} sats, ${S.report.feerate_sat_per_vb} sat/vB</dd>
      <dt>Lock time, sequence</dt><dd>${num(S.locktime)} and ${esc(S.sequence)}. Not the usual 0 and 0xffffffff: the fields a search can vary.</dd>
    </dl>
    ${sub('Field by field')}
    <p class="small">No witness: this is a legacy transaction, so every byte counts in full. The unlock script is ${(100 * S.unlock_bytes / S.size).toFixed(1)}% of it.</p>
    ${tbl(['Field', 'Bytes', 'Value'], S.anatomy.map((r) => [esc(r[0]), num(r[1]), /^[0-9a-f]{64}:/.test(r[2]) ? hex(r[2]) : esc(r[2])]), { text: [0, 2] })}
    ${sub('The rules it passes')}
    ${rulesTable(S.report.rules)}
    ${sub('The unlock data by kind')}
    <div class="onefig">${fig('unlock', 6)}</div>
    <p class="cap"><b>Figure 6</b> — the unlock data by item size.</p>
    ${tbl(['Form of the item', 'Items', 'Bytes'], S.groups.map((g) => [esc(g[0]), g[1], num(g[2])]), { text: [0] })}
    <p class="small">The counts line up with the paper's design (cited, sections 2 to 4): round 1 opens 8 table entries with the 20-byte secret itself, round 2 opens 9 with the 32-byte SHA-256 of the secret, and 8 + 9 = 17 small numbers say which entries were chosen. The single 72-byte signature is the ordinary co-signature.</p>
    ${sub('All ' + S.items.length + ' items, in order')}
    <p class="fine">Described by form only. Values are shown to the first 10 bytes.</p>
    ${tbl(['#', 'Bytes', 'Form', 'Starts'], S.items.map((r) => [r[0], r[1], esc(r[2]), hex(r[3])]), { text: [2] })}

    ${sec('The ' + C.flags.length + ' relay rules a spend breaks')}
    <p class="small"><b>Cited</b> from the PQB paper, section 8.1 and table 8. The authors ran the reference node's script check with each relay rule added on top of consensus, one at a time. The ordinary co-signature passes every one; the hash-based half fails these.</p>
    ${tbl(['Relay rule', 'What the paper says trips it'], [
      ['STRICTENC', 'The puzzle digest’s undefined hashtype byte, hybrid-encoded public keys, and the puzzles’ empty keys.'],
      ['CLEANSTACK', 'The hundreds of items the script leaves on the stack.'],
      ['NULLFAIL', 'The failed signature checks the puzzles discard.'],
      ['CONST_SCRIPTCODE', 'Removing signatures from the script before hashing (FindAndDelete) is how the construction works. Every mempool path in the reference node checks this rule, even with non-standard transactions allowed.'],
    ].map((r) => [esc(r[0]), esc(r[1])]), { text: [0, 1] })}
    <p class="small">The proposal relaxes exactly these four, for the one template, and nothing else. The one post-quantum design the paper found that obeys relay rules costs about $${num(C.scheme.relay_compliant_usd)} per spend (cited); this one costs about $${C.scheme.usd}.</p>

    ${sec('Fees')}
    <p class="small"><b>Calculated</b>: size times fee rate. The fee is fixed before the search starts and cannot be raised afterwards (cited, section 9), so the holder has to choose one row in advance.</p>
    ${tbl(['Fee rate', 'Lock, ' + num(L.vsize) + ' vB', 'Spend, ' + num(S.vsize) + ' vB', 'Both'], L.costs.map((r) => [r[0] + ' sat/vB', num(r[1]) + ' sats', num(r[2]) + ' sats', num(r[1] + r[2]) + ' sats']))}
    <p class="small">The real pair paid ${num(L.fee_cited)} + ${num(S.report.fee_sats)} = ${num(L.fee_cited + S.report.fee_sats)} sats.</p>

    ${sec('Check them yourself')}
    <pre class="src">python -m pqbrelay check vectors/lock.hex
python -m pqbrelay check vectors/spend.hex --prev vectors/lock.hex
python -m pqbrelay script vectors/lock.hex</pre>
    <p class="fine">Not checked here: the rule that matters most, running the script with ${C.flags.length} relay flags removed. This repository has no script interpreter. That the spend fails exactly those flags is the paper's finding (table 8), not re-run here.</p>`;
  }

  // ---------- the two models ----------
  function models() {
    const X = D.cited.scheme, T = D.toy, TD = D.toy_detail, N = D.netsim, ND = D.net_detail, TH = D.calc.theory;
    const shares = [...new Set(D.slots.map((r) => r.opt_in_percent))], slotN = [...new Set(D.slots.map((r) => r.reserved_slots))];
    const at = (p, k) => D.slots.find((r) => r.opt_in_percent === p && r.reserved_slots === k).mean_reach_percent;
    page.className = '';
    page.innerHTML = `
    <h1 class="title">Models</h1>
    <p class="small">Two small models, both seeded so they print the same numbers on any machine, and one piece of arithmetic. They show the shape of an argument. Neither model is a measurement of the real scheme or the real network. Lines marked <b>cited</b> come from the PQB paper; lines marked <b>calculated</b> are plain arithmetic.</p>
    <dl class="kv">
      <dt>Model 1</dt><dd>a toy lock and spend: why the owner's work adds and a redirector's multiplies</dd>
      <dt>Model 2</dt><dd>how far an opt-in transaction travels: why the proposal reserves peer slots</dd>
      <dt>Arithmetic</dt><dd>from relay to block: how long a spend waits for an opted-in miner</dd>
    </dl>

    ${sec('1 · A toy lock and spend')}
    <p class="small">Three hash puzzles of <i>k</i> bits each. The owner solves them one after another, so the work adds up. Someone who saw the spend and wants to send the coins elsewhere holds only the secrets it revealed, so their choice is fixed, and all three puzzles have to come out solved on the same try: the odds multiply.</p>
    ${sub('How one run goes')}
    <ol class="steps">
      <li>Make 109 secrets and publish the hash of each. That table is the lock.</li>
      <li><b>Pin.</b> Vary a field of the transaction until puzzle 1 is solved. About 2<sup>k</sup> tries.</li>
      <li><b>Round 1.</b> Try choices of 8 table entries until puzzle 2 is solved. About 2<sup>k</sup> tries. The spend reveals those 8 secrets.</li>
      <li><b>Round 2.</b> Try choices of 9 of the remaining entries until puzzle 3 is solved. About 2<sup>k</sup> tries. The spend reveals the SHA-256 of those 9.</li>
      <li><b>Redirector.</b> Take the finished spend, change where the coins go, and count tries until all three puzzles are solved at once with the same openings.</li>
    </ol>
    <div class="plate narrow"><div class="figs two">${fig('toy', 1)}${fig('ratio', 8)}</div></div>
    <p class="cap"><b>Figures 1, 8</b> — mean tries for the owner and the redirector, and how many redirector tries each owner try costs.</p>
    ${tbl(['Puzzle bits', 'Runs', 'Owner, mean tries', 'Expected 3·2ᵏ', 'Redirector, mean tries', 'Expected 2³ᵏ'], T.map((r) => [r.puzzle_bits, r.runs, num(r.owner_mean_tries), num(r.owner_expected), num(r.redirector_mean_tries), num(r.redirector_expected)]))}
    ${sub('Stage by stage')}
    <p class="small">The owner's total, split into its three searches. Each should come out near 2<sup>k</sup>.</p>
    ${tbl(['Puzzle bits', 'Expected per stage', 'Pin', 'Round 1', 'Round 2', 'Sum'], TD.map((r) => [r.puzzle_bits, r.stage_expected, ...r.stage_mean_tries.map(num), num(+(r.stage_mean_tries.reduce((a, b) => a + b, 0)).toFixed(1))]))}
    ${sub('Luck, from best run to worst')}
    <p class="small">A search like this has no memory, so single runs vary a lot. Over ${TD[0].runs} runs:</p>
    ${tbl(['Puzzle bits', 'Owner: least', 'middle', 'most', 'Redirector: least', 'middle', 'most'], TD.map((r) => [r.puzzle_bits, num(r.owner_min), num(r.owner_median), num(r.owner_max), num(r.redirector_min), num(r.redirector_median), num(r.redirector_max)]))}
    ${sub('The gap, as a ratio')}
    <p class="small">Redirector tries divided by owner tries. The expected ratio is 2<sup>3k</sup> / (3 · 2<sup>k</sup>) = 2<sup>2k</sup> / 3: every extra bit multiplies it by four.</p>
    ${tbl(['Puzzle bits', 'Measured ratio', 'Expected 2²ᵏ / 3'], TD.map((r) => [r.puzzle_bits, num(r.ratio_measured), num(r.ratio_expected)]))}
    ${sub('The same arithmetic at real size')}
    <p class="small"><b>Cited</b> from the PQB paper, section 5: the real puzzles pass about one try in ${pow2('45.43')}. Nothing below was run here; it is the paper's numbers put through the same two formulas.</p>
    ${tbl(['', 'Formula', 'Value'], [
      ['Owner', '3 · ' + pow2(X.bits.toFixed(2)), pow2(X.owner_log2) + ' = ' + sci(X.owner_tries) + ' tries'],
      ['In hardware', 'cited', 'about ' + X.gpu_hours + ' hours on one RTX 4090, about $' + X.usd],
      ['Redirector, three at once', '(' + pow2(X.bits.toFixed(2)) + ')<sup>3</sup>', pow2(X.forger_log2)],
      ['Less the key forms the script accepts', 'log<sub>2</sub>(6 · 12 · 4)', X.key_forms_log2 + ' bits'],
      ['Redirector, classical', X.forger_log2 + ' − ' + X.key_forms_log2, pow2(X.classical_log2)],
      ['Redirector, with Grover', 'half the exponent', pow2(X.grover_log2)],
      ['After a second, different spend', 'cited', pow2(X.second_spend_grover_log2) + ' with Grover'],
    ], { text: [0] })}
    <p class="fine">Left out of the toy: the real puzzle (built from signature key recovery), the ordinary co-signature, the signature menus and the real transaction format.</p>

    ${sec('2 · How far an opt-in transaction travels')}
    <p class="small">A PQB transaction can only hop between two nodes that both accept it. The model builds a random peer graph, opts in a share of the nodes, drops a transaction at one of them and counts how many of the other opt-in nodes ever hear about it.</p>
    <div class="plate"><div class="figs">${fig('reach', 2)}${fig('slots', 3)}${fig('hops', 9)}</div></div>
    <p class="cap"><b>Figures 2, 3, 9</b> — reach with and without reserved slots, reach by number of reserved slots, and how many hops the transaction takes.</p>
    ${tbl(['Nodes opted in', 'Reached, random peering', 'Reached, 2 reserved slots', 'Nodes', 'Trials'], N.map((r) => [pct(r.opt_in_percent), pct(r.random_mean_reach_percent), pct(r.preferential_mean_reach_percent), num(r.nodes), r.trials]))}
    ${sub('Why there is a cliff')}
    <p class="small"><b>Calculated.</b> A node dials 8 peers. If a share <i>p</i> of nodes opts in and peers are random, an opted-in node has about 16<i>p</i> opted-in neighbours: 8<i>p</i> that it dials and 8<i>p</i> that dial it. A random network only holds together in one large cluster when that number is above 1, so <i>p</i> has to pass 1/16 = 6.25%. Below it, the opted-in nodes are scattered islands. The cluster's share <i>S</i> solves <i>S</i> = 1 − e<sup>−16pS</sup>, and a spend dropped at a random node reaches about <i>S</i>² of them.</p>
    ${tbl(['Nodes opted in', 'Opt-in neighbours, 16p', 'Measured neighbours', 'Predicted reach, S²', 'Measured reach, two runs of 30'], TH.map((t, k) => [pct(t.opt_in_percent), t.neighbours, ND[k].random_neighbours, pct(t.reach_percent), pct(N[k].random_mean_reach_percent) + ' and ' + pct(ND[k].random_reach_mean)]))}
    <p class="small">The neighbour count is within 0.03 of 16<i>p</i> in every row. The reach matches away from the cliff and is noisy on it, which the next table explains.</p>
    ${sub('All or nothing near the cliff')}
    <p class="small">With random peering a single trial either dies at once or finds the large cluster. So the average of 30 trials moves a lot from one set of 30 to the next at 10%, and settles by 30%. With two reserved slots every trial reaches every node.</p>
    ${tbl(['Nodes opted in', 'Random: worst trial', 'mean', 'best trial', '2 reserved slots: worst trial', 'mean'], ND.map((r) => [pct(r.opt_in_percent), pct(r.random_reach_min), pct(r.random_reach_mean), pct(r.random_reach_max), pct(r.reserved_reach_min), pct(r.reserved_reach_mean)]))}
    ${sub('How many hops')}
    <p class="small">Fewer hops means the spend gets to a miner sooner. With reserved slots it stays between ${Math.min(...ND.map((r) => r.reserved_hops_mean))} and ${Math.max(...ND.map((r) => r.reserved_hops_mean))} hops on average, and never more than ${Math.max(...ND.map((r) => r.reserved_hops_max))}. Random peering near the cliff takes long thin paths.</p>
    ${tbl(['Nodes opted in', '2 reserved slots: mean hops', 'longest', 'neighbours', 'Random: mean hops', 'longest', 'neighbours'], ND.map((r) => [pct(r.opt_in_percent), r.reserved_hops_mean, r.reserved_hops_max, r.reserved_neighbours, r.random_hops_mean, r.random_hops_max, r.random_neighbours]))}
    ${sub('How many slots to reserve')}
    <p class="small">Mean reach by number of reserved outbound slots. One is nearly enough; two leaves a margin and still keeps six ordinary peers.</p>
    ${tbl(['Reserved slots', ...shares.map((p) => pct(p) + ' opted in')], slotN.map((k) => [k, ...shares.map((p) => pct(at(p, k)))]))}
    ${sub('Does network size change it')}
    <p class="small">The same run at ${pct(D.net_sizes[0].opt_in_percent)} opted in, on networks from ${num(D.net_sizes[0].nodes)} to ${num(D.net_sizes[D.net_sizes.length - 1].nodes)} nodes, ${D.net_sizes[0].trials} trials each. Reserved slots reach everyone at every size, and the hop count grows slowly.</p>
    ${tbl(['Nodes', 'Random: reach', 'mean hops', '2 reserved slots: reach', 'mean hops', 'longest'], D.net_sizes.map((r) => [num(r.nodes), pct(r.random_reach_mean), r.random_hops_mean, pct(r.reserved_reach_mean), r.reserved_hops_mean, r.reserved_hops_max]))}
    <p class="fine">Left out: latency, hash power, churn, and real peer-selection behaviour. The model answers one question, whether a path exists and how long it is.</p>

    ${sec('3 · From relay to block')}
    <p class="small"><b>Calculated.</b> Once a spend reaches every opted-in miner, the wait depends only on how much of the hashrate opted in. If that share is <i>h</i>, each block is theirs with chance <i>h</i>, so the chance of being mined within <i>n</i> blocks is 1 − (1 − <i>h</i>)<sup>n</sup> and the average wait is 1/<i>h</i> blocks. The fee cannot be raised, so this share is the only thing that shortens the wait.</p>
    <div class="onefig">${fig('include', 10)}</div>
    <p class="cap"><b>Figure 10</b> — chance of inclusion against blocks waited, for three shares of hashrate.</p>
    ${tbl(['Hashrate opted in', 'Average wait', 'Even chance by', '90% by', '99% by', '99% in hours'], D.calc.inclusion.map((r) => [pct(r.share_percent), r.mean_blocks + ' blocks', r.blocks_50 + ' blocks', r.blocks_90 + ' blocks', r.blocks_99 + ' blocks', (r.blocks_99 / 6).toFixed(1)]))}
    <p class="small">A solo miner with a small share still matters here: stage 1 lets them include their own spend, and every opted-in share adds to <i>h</i>.</p>

    ${sec('Inputs and how to re-run')}
    <dl class="kv">
      <dt>Toy</dt><dd>${TD.map((r) => r.puzzle_bits).join(', ')} bit puzzles · ${TD[0].runs} runs each · table of 109, opens 8 then 9</dd>
      <dt>Relay</dt><dd>${num(N[0].nodes)} nodes · 8 outbound peers each · ${N[0].trials} trials per row · shares ${N.map((r) => pct(r.opt_in_percent)).join(', ')}</dd>
      <dt>Randomness</dt><dd>a SHA-256 counter stream with fixed seeds, so every machine prints the same numbers</dd>
      <dt>Result files</dt><dd><code>results/toy.json</code>, <code>toy_detail.json</code>, <code>netsim.json</code>, <code>netsim_slots.json</code>, <code>netsim_detail.json</code>, <code>netsim_sizes.json</code></dd>
    </dl>
    <pre class="src">python verify.py          # re-runs both models and compares with results/
python -m pqbrelay toy    # one toy spend, printed step by step</pre>`;
  }

  function verify() {
    const t = D.status;
    page.className = '';
    page.innerHTML = `
    <h1 class="title">Verify</h1>
    <p class="small">One command re-runs the tests, re-checks the two mainnet transactions, re-runs both models and compares every number with the stored results. Python 3, no packages to install, about half a minute.</p>
    <pre class="src">git clone https://github.com/Dolaporr/pqb-open-relay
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
  const ROUTES = { '': home, tx, models, verify };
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
