"""A toy model of the PQB lock-and-spend idea.

What it keeps from the real design (whitepaper sections 2 to 5):
  * a table of 109 commitments C_i = HASH160(s_i) to one-time secrets;
  * three hash puzzles solved one after another: the pin, round 1, round 2;
  * round 1 opens 8 entries with the secret itself (checked by HASH160),
    round 2 opens 9 of the remaining entries with SHA256(secret) (checked by
    RIPEMD160): one table opened at two depths;
  * which entries are opened changes the digest, so the choice is the nonce.

What it replaces, so that it runs in seconds on a laptop:
  * the real puzzle ("SHA256 of a recovered ECDSA key parses as strict DER",
    about 1 try in 2^45.43) becomes "the digest starts with k zero bits";
  * FindAndDelete inside Bitcoin Script becomes hashing the chosen indices
    into the digest directly;
  * no ECDSA co-signature, no signature menus, no real transaction format.

So this shows the shape of the argument (the owner's work adds up, a
redirector's odds multiply). It says nothing about the real scheme's numbers.
"""
from .hashes import hash160, ripemd160, sha256, sha256d
from .rng import Stream

N_TABLE = 109
T_ROUND1 = 8
T_ROUND2 = 9


def keygen(seed: bytes) -> tuple:
    """Returns (secrets, commitments)."""
    secrets = [sha256(seed + bytes([i]))[:20] for i in range(N_TABLE)]
    return secrets, [hash160(s) for s in secrets]


def _tx_bytes(dest: bytes, amount: int, fee: int, nonce: int) -> bytes:
    return dest + amount.to_bytes(8, "big") + fee.to_bytes(8, "big") + nonce.to_bytes(8, "big")


def _solved(digest: bytes, bits: int) -> bool:
    return int.from_bytes(sha256(digest)[:8], "big") >> (64 - bits) == 0


def _digests(tx: bytes, picks1, picks2):
    z0 = sha256d(b"pin" + tx)
    z1 = sha256d(b"round1" + tx + bytes(sorted(picks1)))
    z2 = sha256d(b"round2" + tx + bytes(sorted(picks1)) + bytes(sorted(picks2)))
    return z0, z1, z2


def spend(secrets, dest: bytes, amount: int, fee: int, bits: int, rng: Stream) -> tuple:
    """The owner's search. Returns (witness, tries_per_stage)."""
    tries = [0, 0, 0]
    # stage 1, the pin: grind a transaction field until puzzle 1 is solved
    nonce = 0
    while True:
        tries[0] += 1
        tx = _tx_bytes(dest, amount, fee, nonce)
        if _solved(sha256d(b"pin" + tx), bits):
            break
        nonce += 1
    # stage 2: try choices of 8 table entries until puzzle 2 is solved
    everything = list(range(N_TABLE))
    while True:
        tries[1] += 1
        picks1 = rng.sample(everything, T_ROUND1)
        if _solved(_digests(tx, picks1, [])[1], bits):
            break
    # stage 3: try choices of 9 of the remaining entries until puzzle 3 is solved
    rest = [i for i in everything if i not in picks1]
    while True:
        tries[2] += 1
        picks2 = rng.sample(rest, T_ROUND2)
        if _solved(_digests(tx, picks1, picks2)[2], bits):
            break
    witness = {
        "dest": dest, "amount": amount, "fee": fee, "nonce": nonce,
        "picks1": sorted(picks1), "open1": [secrets[i] for i in sorted(picks1)],
        "picks2": sorted(picks2), "open2": [sha256(secrets[i]) for i in sorted(picks2)],
    }
    return witness, tries


def verify(commitments, witness, bits: int) -> bool:
    """What the locking script checks, in the toy's terms."""
    p1, p2 = witness["picks1"], witness["picks2"]
    if len(p1) != T_ROUND1 or len(p2) != T_ROUND2 or len(set(p1) | set(p2)) != T_ROUND1 + T_ROUND2:
        return False
    if any(not 0 <= i < N_TABLE for i in p1 + p2):
        return False
    if len(witness["open1"]) != T_ROUND1 or len(witness["open2"]) != T_ROUND2:
        return False
    if any(hash160(s) != commitments[i] for i, s in zip(p1, witness["open1"])):
        return False
    if any(ripemd160(h) != commitments[i] for i, h in zip(p2, witness["open2"])):
        return False
    tx = _tx_bytes(witness["dest"], witness["amount"], witness["fee"], witness["nonce"])
    return all(_solved(z, bits) for z in _digests(tx, p1, p2))


def redirect(commitments, witness, new_dest: bytes, bits: int, max_tries: int) -> tuple:
    """Someone who saw one spend tries to send the coins elsewhere.

    They hold only the 8 secrets and 9 half-openings the spend revealed, so
    their choice of entries is fixed. All they can change is the transaction
    itself, and then all three puzzles have to come out solved on the same try.
    Returns (forged_witness_or_None, tries_used).
    """
    p1, p2 = witness["picks1"], witness["picks2"]
    for nonce in range(max_tries):
        tx = _tx_bytes(new_dest, witness["amount"], witness["fee"], nonce)
        if not _solved(sha256d(b"pin" + tx), bits):
            continue
        if all(_solved(z, bits) for z in _digests(tx, p1, p2)):
            forged = dict(witness, dest=new_dest, nonce=nonce)
            assert verify(commitments, forged, bits)
            return forged, nonce + 1
    return None, max_tries


def measure(bits_list=(3, 4, 5, 6), runs: int = 30) -> list:
    """Average tries for the owner and for a redirector at each puzzle size."""
    rows = []
    for bits in bits_list:
        owner_total, thief_total, thief_done = 0, 0, 0
        cap = 40 * (1 << (3 * bits))
        for r in range(runs):
            rng = Stream(f"toy-{bits}-{r}")
            secrets, commitments = keygen(f"wallet-{bits}-{r}".encode())
            w, tries = spend(secrets, f"owner-{bits}-{r}".encode(), 12987, 4743, bits, rng)
            assert verify(commitments, w, bits)
            owner_total += sum(tries)
            forged, used = redirect(commitments, w, f"thief-{bits}-{r}".encode(), bits, cap)
            thief_total += used
            thief_done += forged is not None
        rows.append({
            "puzzle_bits": bits, "runs": runs,
            "owner_mean_tries": round(owner_total / runs, 1),
            "owner_expected": 3 * (1 << bits),
            "redirector_mean_tries": round(thief_total / runs, 1),
            "redirector_expected": 1 << (3 * bits),
            "redirector_successes": thief_done,
        })
    return rows
