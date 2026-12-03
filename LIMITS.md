# What this does not do

## The proposal

- **It does not make PQB safe.** The scheme's authors call it unaudited research code that is not meant to hold funds on mainnet. A node that relays a transaction says nothing about the script inside it.
- **It does not protect coins already sitting in ordinary addresses.** Those must first be moved into a PQB output with an ordinary signature, while ordinary signatures still hold. Addresses whose public key is already visible on chain get nothing from this.
- **It does not let a holder raise the fee.** The fee is fixed before the search. More reachable miners is the only help on offer.
- **It does not allow a second spend.** One locking script, one spend, ever. A second, different spend weakens the hash-based half sharply.
- **It does not replace post-quantum signatures in consensus.** That needs a soft fork and is the real fix.
- **It does not shrink the cost to every node.** An unspent PQB output is about 4.7 kB that every full node stores until it is spent.
- **It does not change consensus.** If the four relay flags it relaxes were ever made consensus rules, existing PQB outputs would become unspendable, with or without this proposal.

## This repository

- **No node patch.** `docs/core-patch-sketch.md` is a sketch that has never been compiled.
- **Nothing was tested on the Bitcoin network**, on testnet, signet or regtest.
- **No script is executed.** The checker is static: it parses bytes and matches a template. The claim that a spend fails exactly four relay flags is the paper's (Table 8), not re-run here.
- **The template comes from one example.** The grammar was written from the paper's description and matches the one mainnet locking script byte for byte. Whether every locking script the reference wallet can produce shares those fixed parts is unverified.
- **The toy is a toy.** It swaps the real puzzle for a simpler one and has no co-signature, no signature menus and no real transaction format.
- **The relay model is a model.** 2,000 nodes, fixed peer counts, no latency, no hash power, no churn. It answers one question, whether a path exists, and nothing else.
- **Policy constants are from my reading of Bitcoin Core** (1,650-byte unlocking script limit, the dust formula). They need checking against the release a patch would target.
- **Not posted anywhere.** No Bitcoin developer has reviewed this.
