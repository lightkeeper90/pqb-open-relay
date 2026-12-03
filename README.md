<a href="https://pqb-open-relay.netlify.app"><img src="docs/img/banner.png" alt="PQB Open Relay: six figures drawn from the repository's own result files" width="100%"></a>

# PQB Open Relay

**A draft proposal: let any node pass along, and any miner include, PQB post-quantum Bitcoin transactions.**

![status](https://img.shields.io/badge/status-draft-f7931a) ![consensus change](https://img.shields.io/badge/consensus_change-none-0b0b0b) ![tests](https://img.shields.io/badge/tests-31_of_31-f7931a) ![python](https://img.shields.io/badge/python-standard_library_only-0b0b0b) ![licence](https://img.shields.io/badge/licence-MIT-f7931a)

**Live page: https://pqb-open-relay.netlify.app** · [The proposal](PROPOSAL.md) · [What it does not do](LIMITS.md)

> [!WARNING]
> **Status: concept.** A written proposal plus a small checker and two models. There is no node patch. Nothing here has been run on the Bitcoin network, and it has not been posted to any Bitcoin development forum.

> [!NOTE]
> Independent work. Not affiliated with or endorsed by Fireblocks, StarkWare, MARA or Bitcoin Core.

## The gap

On 1 December 2026 Fireblocks published [PQB](https://github.com/fireblocks-labs/pqb): a way to lock bitcoin behind hashes instead of an elliptic-curve key, using only the rules Bitcoin already has. No fork. A real lock and spend are on mainnet, and a spend costs about $3 of graphics-card time.

The catch is in the paper's own section 8. A PQB transaction is valid, but it breaks four of the relay rules nodes apply before passing a transaction along. So it cannot travel the network.

```mermaid
flowchart LR
    H(["Holder with a PQB spend"]) -->|"hands the bytes over privately"| P["One pool's private endpoint"]
    P --> B[("Block")]
    H -.->|"refused: breaks 4 relay rules"| N["Every other node"]
    S["Solo miner on stock software"] -.->|"cannot accept it"| B
    classDef hot fill:#f7931a,stroke:#0b0b0b,color:#0b0b0b
    class P hot
```

For the holder that means one door, a fee that can never be raised, and the same door again after a chain reorganisation. For a solo or small miner it means being locked out of these transactions altogether. As I read the paper, a miner running unmodified node software cannot include one even if they want to.

I am a solo developer, and this repository is my proposal for closing that gap from the node side.

## What is proposed

```mermaid
flowchart LR
    H(["Holder with a PQB spend"]) --> O1["Opt-in node"]
    O1 <-->|"reserved peer slots"| O2["Opt-in node"]
    O1 --> M2["Solo miner, opted in"]
    O2 --> M1["Pool, opted in"]
    M1 --> B[("Block")]
    M2 --> B
    X["Node that did not opt in"] -.->|"unchanged: still refuses"| X2["Nothing changes for it"]
    classDef hot fill:#f7931a,stroke:#0b0b0b,color:#0b0b0b
    class O1,O2,M2 hot
```

| | Step | What it does | State |
|---|---|---|---|
| **T** | Recognise one template | A node checks, byte for byte, whether a script is the known 4,696-byte PQB program and nothing else. | **Built** (static check) |
| **S1** | Accept and mine, opt-in | For that template only, a node relaxes exactly the four rules PQB needs, so a willing miner can put the transaction in a block. Nothing is relayed. | Proposed |
| **S2** | Relay, opt-in | Opted-in nodes pass these transactions to each other and keep a couple of connection slots for one another, so there is a path between them. | Proposed |

Nodes that do not opt in are untouched. No consensus rule changes.

How a node would decide. The shape rules are one input, one output, 62 push-only unlock items and a fee rate of at least 1 sat/vB. The last two boxes are proposed, not built:

```mermaid
flowchart LR
    T["Transaction<br/>arrives"] --> Q{"PQB template,<br/>byte for byte?"}
    Q -->|no| N["Normal policy,<br/>unchanged"]
    Q -->|yes| R{"Shape and<br/>fee rules pass?"}
    R -->|no| X["Refused"]
    R -->|yes| V["Run the script,<br/>4 relay flags relaxed"]
    V --> A["Accept and mine.<br/>Stage 2: relay to<br/>opted-in peers"]
    classDef hot fill:#f7931a,stroke:#0b0b0b,color:#0b0b0b
    class Q,R hot
```

<img src="docs/img/where-it-stands.png" alt="Where it stands: written; not posted; no node patch; not in any release" width="100%">

## The figures

Every figure is drawn from a result file in `results/` that `python verify.py` reproduces.

<table>
<tr>
<td width="50%"><img src="docs/img/fig1-owner-vs-redirector.png" alt="Figure 1: owner's tries add up, redirector's tries multiply"><br><b>1. The owner's work adds up; a redirector's odds multiply.</b> Toy model, averages over 30 runs.</td>
<td width="50%"><img src="docs/img/fig2-relay-reach.png" alt="Figure 2: reach of an opt-in transaction by share of nodes opted in"><br><b>2. Why reserved peer slots.</b> With random peering, an opt-in transaction goes almost nowhere until about one node in ten opts in.</td>
</tr>
<tr>
<td><img src="docs/img/fig3-reserved-slots.png" alt="Figure 3: reach by number of reserved outbound slots"><br><b>3. One reserved slot is nearly enough; two leaves a margin.</b></td>
<td><img src="docs/img/fig4-script-bytes.png" alt="Figure 4: bytes of the locking script by part"><br><b>4. Where the 4,696 bytes go.</b> Measured on the mainnet lock: the table of 109 hashed secrets is most of it.</td>
</tr>
<tr>
<td><img src="docs/img/fig5-opcodes.png" alt="Figure 5: counted opcodes by part of the script"><br><b>5. 199 of the 201 opcodes consensus allows.</b> The two rounds use almost all of them.</td>
<td><img src="docs/img/fig6-unlock-items.png" alt="Figure 6: the 62 unlock items of the mainnet spend by size"><br><b>6. The real spend's unlock data.</b> 62 items: revealed secrets, half-openings, keys, one ordinary signature.</td>
</tr>
</table>

## Run on the real transactions

The raw bytes of the two mainnet PQB transactions are in `vectors/`. The checker recognises both, and refuses look-alikes.

<img src="docs/img/checker.png" alt="The checker's output on the mainnet spend: every rule passes" width="100%">

<img src="docs/img/tiles.png" alt="4,696 bytes in the lock; 199 of 201 opcodes; 4 relay rules broken; 31 of 31 tests pass; the proposal is a draft" width="100%">

| | Lock | Spend |
|---|---|---|
| Block | 975,813 | 975,838 |
| Size | 4,867 bytes, 4,786 vB | 1,508 bytes, 1,508 vB |
| Script | 4,696 bytes, 199 of 201 allowed opcodes | 1,424 bytes of unlocking data, 62 items |
| Fee | 14,361 sats (Cited) | 4,743 sats, 3.145 sat/vB |

## Run it

Python 3 (written and run on 3.14). No packages to install.

```
git clone https://github.com/lightkeeper90/pqb-open-relay
cd pqb-open-relay
python verify.py
```

About half a minute. It runs the tests, re-checks the two mainnet transactions, re-runs the models, compares every number with `results/` and writes `STATUS.md`.

Check a transaction yourself:

```
python -m pqbrelay check vectors/lock.hex
python -m pqbrelay check vectors/spend.hex --prev vectors/lock.hex
python -m pqbrelay script vectors/lock.hex
python -m pqbrelay toy
```

The page, locally:

```
python tools/build_site_data.py
python -m http.server 5820 --directory site
```

then open http://localhost:5820. `site/index.html` also opens straight from disk.

## The page

<table>
<tr>
<td width="68%"><a href="https://pqb-open-relay.netlify.app/#/tx"><img src="docs/img/page-transactions.png" alt="The transactions page"></a></td>
<td width="32%"><a href="https://pqb-open-relay.netlify.app"><img src="docs/img/phone-home.png" alt="The home page on a phone"></a></td>
</tr>
<tr>
<td colspan="2"><a href="https://pqb-open-relay.netlify.app/#/models"><img src="docs/img/page-models.png" alt="The models page"></a></td>
</tr>
</table>

## The numbers

Three labels are used everywhere in this repository:

| Label | Meaning |
|---|---|
| **Measured** | This code computed it; `verify.py` reproduces it. |
| **Cited** | From the PQB paper or repository, with the section. |
| **Proposed** | My suggestion, untested on any network. |

**The toy spend (Measured, a teaching model).** Three puzzles of k bits each. The owner solves them one after another. Someone who saw the spend and wants to send the coins elsewhere has to get all three on the same try. Averages over 30 runs:

| Puzzle size | Owner's tries | Expected (3 × 2^k) | Redirector's tries | Expected (2^3k) |
|---|---|---|---|---|
| 3 bits | 21.7 | 24 | 399.8 | 512 |
| 4 bits | 47.6 | 48 | 4,189.0 | 4,096 |
| 5 bits | 95.9 | 96 | 33,294.7 | 32,768 |
| 6 bits | 162.0 | 192 | 256,651.2 | 262,144 |

The real puzzles are about 45.4 bits each (Cited). The toy replaces the real puzzle with a simpler one and leaves out the ordinary co-signature, so it shows the shape of the argument and nothing about the real numbers.

**Relay reach (Measured, a model).** If opt-in nodes peer at random, a PQB transaction dropped at one of them reaches 2.1% of the others when 5% of nodes opt in, and 32.1% at 10%. With two reserved slots it reaches all of them at every share tested. Table in [PROPOSAL.md](PROPOSAL.md), section 5.

## What is in here

| Path | What it is |
|---|---|
| `PROPOSAL.md` | The proposal, in the usual Bitcoin proposal layout. |
| `LIMITS.md` | What this does not do. |
| `pqbrelay/shape.py` | The template check and the lock and spend rules, as code. |
| `pqbrelay/tx.py`, `hashes.py` | Transaction parser, script tokenizer, hashes. Standard library only. |
| `pqbrelay/toy.py` | A toy lock and spend at small sizes. |
| `pqbrelay/netsim.py` | A model of how far an opt-in transaction travels. |
| `vectors/` | The raw bytes of the two mainnet PQB transactions. |
| `tests/` | 31 tests, including look-alike scripts that must be refused. |
| `verify.py` | Re-runs everything and compares with `results/`. |
| `docs/core-patch-sketch.md` | Where a node patch would go. A sketch, never compiled. |
| `site/` | The project page. Plain files, no build tool. Every number on it is read from `site/data/data.js`. |
| `tools/build_site_data.py` | Writes `site/data/data.js` from `results/`, `vectors/`, `STATUS.md` and the markdown files. |
| `docs/img/` | The images on this page, exported from the project page by `qa/figures.cjs`. |

## What is not built

- **No node patch.** The rule that matters most, running the script with four flags removed, exists only as text.
- **No script interpreter.** The checker reads bytes. It does not execute a script or verify a signature.
- **The template is pinned to one mainnet example.** A real patch must use the template exported by the reference implementation.
- **No validation-cost benchmark.**

More in [LIMITS.md](LIMITS.md).

## Credits

PQB: Oren Yomtov, Fireblocks. Whitepaper "PQB: Efficient Post-Quantum Bitcoin Transactions Without Softforks", 1 December 2026, and reference code at https://github.com/fireblocks-labs/pqb (MIT). It builds on Binohash by Robin Linus and QSB by Avihu Levy at StarkWare.

No code from the reference implementation is included here. The two files in `vectors/` are public blockchain data. The page uses marked and DOMPurify (licences in `site/vendor/`).

## Licence

MIT. See [LICENSE](LICENSE).
