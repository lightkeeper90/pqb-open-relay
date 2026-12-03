# Test vectors

Raw bytes of the two PQB transactions on Bitcoin mainnet. Public blockchain data.

| File | Transaction id | Block |
|---|---|---|
| `lock.hex` | `7bad128d9968b6256977061ea896b838fd2564a51d1dd6ecc9c95bc4c0d66788` | 975,813 |
| `spend.hex` | `0b2b0ea10d58adf4e35e6010ad345d53ff0c40b75ef0c9b5d6082223b1611757` | 975,838 |

Fetched on 2026-12-03 from `https://mempool.space/api/tx/<txid>/hex`. Any block explorer or your own node returns the same bytes; the tests recompute both transaction ids from them.

The transaction ids were published by the PQB authors (https://github.com/fireblocks-labs/pqb).
