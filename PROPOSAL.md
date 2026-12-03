```
Title:    Template-scoped acceptance and relay of PQB transactions
Layer:    Node policy (no consensus change)
Status:   Draft. Not submitted anywhere. No node patch exists.
Created:  2026-12-03
License:  MIT
Requires: nothing new in consensus
```

Every statement below carries one of three labels:

- **Cited**: taken from the PQB whitepaper (Yomtov, Fireblocks, 1 December 2026) or its repository, with the section.
- **Measured**: computed by the code in this repository from the two mainnet transactions in `vectors/`. `python verify.py` reproduces it.
- **Proposed**: my suggestion. Not built into any node, not tested on any network.

## 1. Abstract

PQB locks bitcoin behind hashes instead of an elliptic-curve key, using only rules that are already consensus. It needs no fork. But a PQB transaction breaks relay policy, so it cannot travel the peer-to-peer network and has to be handed to a miner directly.

This document proposes a narrow, opt-in node policy that recognises one fixed script template and, for that template only, lets a node accept, mine and (in a second stage) relay PQB transactions. Nothing changes for nodes that do not opt in.

## 2. Motivation

### 2.1 What happens today

| Fact | Label |
|---|---|
| The locking transaction and the spending transaction both go to a miner directly. | Cited, §8.2 |
| A spend fails four relay policy flags: STRICTENC, CLEANSTACK, NULLFAIL, CONST_SCRIPTCODE. | Cited, §8.1 and Table 8 |
| Relay policy also rejects transactions that create or spend bare scripts. | Cited, §8.1 |
| "Every mempool path in Bitcoin Core checks legacy inputs under CONST_SCRIPTCODE, even with -acceptnonstdtxn." | Cited, §8.1 |
| By default the reference software submits to MARA's Slipstream; "any miner can be given the bytes instead". | Cited, §8.2 |
| The fee is fixed before the search and cannot be raised. No RBF, no CPFP. | Cited, §9 |
| A spend that is reorganised out of the chain is dropped by default mempools and must be resubmitted miner-direct as the same bytes. | Cited, §9 |
| Each locking script may be spent once. A second, different spend drops the hash-based half from about 64 to about 45 Grover bits. | Cited, §5.5 and §9 |
| Lock mined in block 975,813, spend in block 975,838. | Cited; txids re-derived from the raw bytes: Measured |

### 2.2 Why that is a problem

Put those rows together and the path out of a PQB output looks like this:

1. **One door.** A holder's only practical route to a block is one company's submission endpoint and its terms. If that endpoint is down, changes its terms or declines the transaction, the holder has no second route they can use without finding another miner who runs modified software.
2. **A willing miner on stock software cannot help.** As I read §8.1, an unmodified Bitcoin Core node will not accept a PQB transaction into its mempool under any setting, so it never reaches that node's block template. "Any miner can be given the bytes" is true for consensus, but the miner needs patched software first.
3. **No way to bid higher.** Because the fee cannot be raised, a holder who is being ignored cannot fix it with money. Their only lever is reaching more miners.
4. **Reorgs send them back through the same door.** The holder must resubmit by hand, and resubmitting anything other than the identical bytes is fatal to the scheme's security.
5. **Small miners are cut out.** A solo miner cannot include a PQB transaction, not even their own.

None of this is a flaw in PQB. The paper states each limit itself. It is a gap between "valid under consensus" and "reachable by more than one party", and that gap sits entirely in node policy.

### 2.3 What this proposal is not

- Not a consensus change and not a soft fork.
- Not a statement that PQB is safe. Its authors call it unaudited research code (Cited, repository `SECURITY.md`).
- Not a replacement for real post-quantum signatures in consensus. Fireblocks calls a soft fork the best long-term fix (Cited, launch post); I agree. This is about the bridge until then.

## 3. Specification (Proposed)

### 3.1 Definitions

**PQB v1 locking script.** A `scriptPubKey` that is exactly 4,696 bytes and matches the v1 template: the fixed opcode sequence of the reference implementation, with free choice only in the contents of its 154 twenty-byte pushes (1 key hash, 109 table commitments, 44 menu entries).

In this repository the template is expressed two ways, and a script must satisfy both:

- a grammar over opcodes and push lengths (`pqbrelay/shape.py`, `LOCK_GRAMMAR`);
- the SHA-256 of the script with every 20-byte push zeroed, which must equal
  `f298beb86ad45a0c210e52a93bd1cf45d145899af88d8909f06840a60024d99b`.

**PQB lock transaction.** A transaction with an output whose script is a PQB v1 locking script.

**PQB spend transaction.** A transaction with an input whose previous output is a PQB v1 locking script.

### 3.2 Stage 1: accept and mine (`-pqbaccept`, default off)

For a node that sets this option, and only for transactions submitted to it directly (RPC or a miner's own submission endpoint):

Lock transactions

| Rule | Text |
|---|---|
| L1 | A PQB v1 locking script is treated as a standard output type. |
| L2 | At most one PQB output per transaction. |
| L3 | The PQB output's value is at or above the dust floor for an output of its size. |
| L4 | Every other standardness rule applies unchanged. |

Spend transactions

| Rule | Text |
|---|---|
| S1 | Exactly one input and exactly one output. |
| S2 | The output is not itself a PQB locking script. |
| S3 | The unlocking script is pushes only and at most 1,650 bytes (the existing standard limit). |
| S4 | The unlocking script has exactly 62 items, none longer than 72 bytes. |
| S5 | The fee rate meets the node's normal minimum. |
| S6 | Script verification for that one input runs with the standard flag set minus exactly four flags: STRICTENC, CLEANSTACK, NULLFAIL, CONST_SCRIPTCODE. Every other standard flag stays on. |
| S7 | Every other standardness rule applies unchanged. |

Accepted transactions enter the mempool and the block template like any other. They are not announced to peers in stage 1.

### 3.3 Stage 2: relay (`-pqbrelay`, default off)

A node that sets this option also:

- announces and relays PQB lock and spend transactions, but only to peers that advertise the same option;
- reserves two of its outbound connection slots for peers that advertise it;
- keeps PQB transactions from disconnected blocks in its mempool after a reorg, re-checked under the same rules, so a holder does not have to resubmit by hand.

How a node advertises the option (a service bit, or a field negotiated after the version handshake) is left open: see open question 4.

### 3.4 Mempool behaviour

- Normal replacement rules apply and are sufficient. A third party can reorder a PQB unlocking script into a different valid one (Cited, §9: about 1.46 × 10^10 orderings), but the reordered copy pays the same fee, and a replacement that does not pay more is already refused.
- A node should cap the total size of PQB transactions it holds. The number is a placeholder until someone measures validation cost (open question 2).

### 3.5 Block template

No special handling. For the block's sigop budget, a PQB lock output counts 45 legacy sigops (Measured), which is 180 of the 80,000 sigop-cost limit per block.

## 4. Numbers the rules were written against

| Quantity | Value | Label |
|---|---|---|
| Locking script | 4,696 bytes | Cited; Measured on the mainnet bytes |
| Counted opcodes | 199 of the 201 allowed | Cited; Measured |
| Table entries / opened per spend | 109 / 8 + 9 | Cited; grammar match Measured |
| Lock transaction | 4,867 bytes, 4,786 vB | Measured |
| Spend transaction | 1,508 bytes, 1,508 vB | Measured |
| Unlocking script | 1,424 bytes, 62 items, longest 72 bytes | Measured |
| Spend fee | 4,743 sats, 3.145 sat/vB | Measured (input value minus output value) |
| Lock fee | 14,361 sats | Cited (block explorer) |
| Dust floor for a 4,696-byte output | 14,565 sats; the mainnet lock held 17,730 | Measured, using Core's generic dust formula as I read it |
| Free-form bytes in a locking script | 3,080 of 4,696 | Measured |
| Search cost per spend | about 8 RTX 4090-hours, about $3 | Cited, overview |

## 5. Rationale

**Why match a template instead of dropping the four flags.** Each flag exists for a reason. CONST_SCRIPTCODE, as I understand it, keeps a legacy quirk (deleting signatures out of the script before hashing) off the network so nodes are free to simplify around it. NULLFAIL, CLEANSTACK and STRICTENC close malleability and encoding loopholes. Turning them off for everyone reopens all of that. Turning them off for one fixed 4,696-byte script reopens it for exactly one known program, whose worst-case cost is a constant that can be benchmarked once.

**Why two stages.** Stage 1 fixes "a willing miner cannot include it" with no effect on the network at all: nothing is relayed. It is useful on its own and can be judged on its own. Stage 2 is the larger ask and can wait for stage 1 to be used.

**Why reserved peer slots.** A transaction that only opt-in nodes carry has to find a path made entirely of opt-in nodes. With ordinary random peering that path mostly does not exist until a large share of the network opts in. Measured with the model in `pqbrelay/netsim.py` (2,000 nodes, 8 outbound peers each, 30 trials per row; a connectivity model, not a network measurement):

| Nodes opted in | Opt-in nodes reached, random peering | Reached, 2 reserved slots |
|---|---|---|
| 1% | 1.6% | 100% |
| 2% | 1.1% | 100% |
| 5% | 2.1% | 100% |
| 10% | 32.1% | 100% |
| 20% | 83.5% | 100% |
| 30% | 96.1% | 100% |

Without reserved slots, stage 2 would do almost nothing below roughly one node in ten.

**Why exactly one input and one output.** That is what the scheme produces (Cited, §9, "Single input"), and the narrower the rule, the less room for anything else to pass through it.

**Why this helps the property the paper asks for.** §9 says the four flags must never become consensus, or PQB outputs stop being spendable. A documented, opt-in policy rule that names the template makes that dependency visible to the people who maintain those flags.

## 6. Objections I expect

1. **"Policy should not special-case one company's research format."** Fair. That is why both options default to off, why the rule is tied to one versioned template hash, and why a second version of the format would need a fresh review, not an automatic pass.
2. **"Each unspent PQB output adds 4.7 kB to the set of unspent outputs every node stores."** True, and I have no good answer. An ordinary output is a few dozen bytes. The dust floor scales with size (14,565 sats, Measured) but that is a low bar. This is the strongest argument against relaying lock transactions.
3. **"3,080 bytes of each script are free-form. It is a data channel."** Also true (Measured). It is a poor one: the bytes pay full non-witness price, come in 20-byte slices inside a fixed frame, and data stuffed there burns the coins unless the "data" really is a set of hash commitments someone holds secrets for. But poor is not zero.
4. **"Relaying an unaudited scheme looks like endorsing it."** A node relaying a transaction says nothing about whether the script is wise. Wallet authors may read it differently. Open.
5. **"Legacy script is where Bitcoin Core wants less surface, not more."** Yes. The template bounds the surface but does not shrink it.
6. **"Other pools will add private endpoints, so this is unnecessary."** Possibly. Private endpoints still do not relay, do not handle reorgs for the holder, and do not help a solo miner.
7. **"The real fix is post-quantum signatures in consensus."** Agreed. See §2.3.

## 7. Backward compatibility

Nodes that do not set either option behave exactly as today. Blocks containing PQB transactions are already valid for every node: two such transactions are in the chain (Measured: `vectors/`).

## 8. Security considerations

- **The check is static.** Matching the template says the script is the known program. It does not say the scheme behind the program is secure.
- **The template must come from the reference implementation.** The grammar and hash in this repository were written from the paper's description and pinned to a single mainnet example. That is enough to show the idea and not enough to ship (open question 1).
- **Relay shows the unlocking data to more parties before confirmation.** The paper already assumes the attacker sees it and can reach a miner directly (Cited, §5 and §8.2), so the security argument does not rest on keeping it private.
- **Two different spends of one locking script** in the mempool mean a second witness exists and the hash-based half is weakened for that output. A node cannot repair that. First-seen applies.
- **Validation cost** is bounded by the fixed script, but the bound has not been benchmarked here.

## 9. What exists in this repository

| Piece | State |
|---|---|
| Static template check, run against both mainnet transactions | Working, 31 tests |
| Rules L1 to L3 and S1 to S5 as code (`pqbrelay/shape.py`, `classify`) | Working |
| Rule S6 (running the script with four flags removed) | Not built. This repository contains no script interpreter. |
| Relay reach model | Working, a model only |
| Toy lock and spend at small sizes | Working, a teaching model only |
| Node patch | Does not exist. `docs/core-patch-sketch.md` says where one would go. |

## 10. Open questions

1. Replace the single-example skeleton with the template exported by the reference implementation, and check it against every PQB lock on chain.
2. Benchmark worst-case validation time of a spend under legacy signature hashing, and set the mempool cap from it.
3. Should stage 2 relay lock transactions at all, given objection 2, or only spends (which remove a large output from the set)?
4. How to advertise the option to peers without spending a service bit.
5. Does anything in pending consensus-cleanup work touch the legacy paths this depends on?
6. Is rule S4 too tight for scripts the reference wallet can produce (65-byte keys are allowed in some positions, Cited §9)? The 72-byte cap covers them; the item count needs checking against more than one spend.

## 11. Path

Unposted. The usual order for a policy idea is a discussion post (the Bitcoin development mailing list or Delving Bitcoin), then, if it survives, a pull request against a node implementation. Step zero is items 1 and 2 above.

## 12. Credits

PQB is the work of Oren Yomtov at Fireblocks. It builds on Binohash (Robin Linus) and QSB (Avihu Levy, StarkWare). This proposal is independent and is not affiliated with or endorsed by any of them, by MARA, or by the Bitcoin Core project.

- Whitepaper and reference code: https://github.com/fireblocks-labs/pqb
- Launch post: https://www.fireblocks.com/blog/post-quantum-bitcoin-pqb-launch
