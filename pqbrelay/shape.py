"""Is this script / transaction PQB-shaped?

A static check: it reads bytes, it never executes a script and never checks a
signature. It answers the question a relay rule would ask first: "is this the
one known template, and nothing else?"

The grammar below was written from the structure described in the PQB
whitepaper (sections 4 and 8) and then run against the mainnet locking script
in vectors/lock.hex. The authoritative template is the one exported by the
reference implementation (github.com/fireblocks-labs/pqb); a real node patch
must use that, not this file.
"""
import hashlib
import re

from .tx import ParseError, is_push_only, op_name, parse_tx, tokenize

# --- numbers this file relies on ---------------------------------------------

LOCK_SCRIPT_BYTES = 4696          # whitepaper, and measured on mainnet
TABLE_ENTRIES = 109               # shared table of hashed one-time secrets
MENU_SIZES = (12, 16, 16)         # SHA-1 menu entries: pin, round 1, round 2
ROUND_PICKS = (8, 9)              # entries opened in round 1 and round 2
UNLOCK_ITEMS = 62                 # the script's first check: OP_DEPTH 62
MAX_UNLOCK_ITEM_BYTES = 72        # longest item is the DER co-signature
CONSENSUS_OPCODE_LIMIT = 201
CONSENSUS_SCRIPT_BYTES = 10000
# Bitcoin Core policy constants, as I read src/policy/policy.h (to be
# re-checked against the release a patch targets):
MAX_STANDARD_SCRIPTSIG_SIZE = 1650
DUST_RELAY_FEE_SAT_PER_KVB = 3000
NON_WITNESS_INPUT_BYTES_ASSUMED = 148

# SHA-256 of the mainnet locking script with every 20-byte push zeroed.
# Pins the fixed parts the grammar does not spell out (stack depths, the dummy
# signatures). Derived from one mainnet example (PROPOSAL.md, open question 1).
SKELETON_V1_SHA256 = "f298beb86ad45a0c210e52a93bd1cf45d145899af88d8909f06840a60024d99b"

_OPEN_1 = "P2 ROLL DUP PICK P2 ROLL HASH160 EQUALVERIFY ROLL "
_OPEN_2 = "P2 ROLL DUP PICK P2 ROLL RIPEMD160 EQUALVERIFY ROLL "
_MENU_TAIL = "P2 ROLL P1 MIN ROLL P2 ROLL TUCK SHA1 EQUALVERIFY "

LOCK_GRAMMAR = re.compile(
    # exactly 62 unlock items, then the ordinary ECDSA co-signature
    r"DEPTH P1 EQUALVERIFY DUP HASH160 P20 EQUALVERIFY CHECKSIGVERIFY "
    # pin stage: puzzle 1 and its menu of 12
    r"2DUP CHECKSIGVERIFY SHA256 0 CHECKSIG (?:P20 ){12}"
    r"14 ROLL 11 MIN ROLL 13 ROLL SHA1 EQUALVERIFY 1 "
    # the shared table: 109 x (dummy signature, 20-byte commitment)
    r"(?:P9 P20 ){109}"
    # round 1: menu of 16, eight openings checked with HASH160, puzzle 2
    r"(?:P20 ){16}0 (?:" + _OPEN_1 + r"){8}" + _MENU_TAIL +
    r"9 (?:P2 ROLL ){9}DUP SHA256 0 CHECKSIG DROP 9 CHECKMULTISIGVERIFY "
    # round 2: menu of 16, nine openings checked with RIPEMD160, puzzle 3
    r"(?:P20 ){16}0 (?:" + _OPEN_2 + r"){9}" + _MENU_TAIL +
    r"10 (?:P2 ROLL ){10}SIZE P1 EQUALVERIFY DUP SHA256 0 CHECKSIG DROP 10 CHECKMULTISIG"
)

_SMALL_INT = {f"OP_{n}": n for n in range(1, 17)}


def token_string(script: bytes) -> str:
    """Script as words: pushes become P<length>, opcodes lose their OP_ prefix."""
    words = []
    for op, data in tokenize(script):
        words.append(f"P{len(data)}" if data is not None else op_name(op)[3:])
    return " ".join(words)


def skeleton(script: bytes) -> bytes:
    """The script with the contents of every 20-byte push set to zero."""
    out = bytearray()
    for op, data in tokenize(script):
        if data is None:
            out.append(op)
        elif len(data) == 20 and op == 20:
            out += bytes([20]) + bytes(20)
        else:
            # keep the original push encoding
            if op <= 0x4B:
                out += bytes([op]) + data
            elif op == 0x4C:
                out += bytes([op, len(data)]) + data
            elif op == 0x4D:
                out += bytes([op]) + len(data).to_bytes(2, "little") + data
            else:
                out += bytes([op]) + len(data).to_bytes(4, "little") + data
    return bytes(out)


def skeleton_hash(script: bytes) -> str:
    return hashlib.sha256(skeleton(script)).hexdigest()


def counted_opcodes(script: bytes) -> int:
    """Consensus opcode count if every opcode runs: opcodes above OP_16, plus
    the key count of each CHECKMULTISIG (read from the OP_n just before it)."""
    toks = tokenize(script)
    total = 0
    for i, (op, data) in enumerate(toks):
        if data is None and op > 0x60:
            total += 1
            if op in (0xAE, 0xAF) and i > 0:
                total += _SMALL_INT.get(op_name(toks[i - 1][0]), 20)
    return total


def legacy_sigops(script: bytes) -> int:
    """Legacy (inaccurate) sigop count used for a bare output: 1 per CHECKSIG,
    20 per CHECKMULTISIG."""
    n = 0
    for op, data in tokenize(script):
        if data is None:
            if op in (0xAC, 0xAD):
                n += 1
            elif op in (0xAE, 0xAF):
                n += 20
    return n


def check_lock_script(script: bytes) -> list:
    """Run every rule. Returns [(rule, passed, detail)]."""
    rules = []

    def add(name, ok, detail=""):
        rules.append((name, bool(ok), detail))

    add("size is 4,696 bytes", len(script) == LOCK_SCRIPT_BYTES, f"{len(script)} bytes")
    try:
        toks = tokenize(script)
    except ParseError as e:
        add("script parses", False, str(e))
        return rules
    add("script parses", True, f"{len(toks)} tokens")
    add("matches the lock grammar", LOCK_GRAMMAR.fullmatch(token_string(script)) is not None)

    dummies = [d for _, d in toks if d is not None and len(d) == 9]
    want = [bytes.fromhex("30060201010201") + bytes([i]) + b"\x01" for i in range(1, TABLE_ENTRIES + 1)]
    add("109 dummy signatures, numbered 1..109 in order", dummies == want, f"{len(dummies)} found")

    n_ops = counted_opcodes(script)
    add("counted opcodes within the consensus limit of 201", n_ops <= CONSENSUS_OPCODE_LIMIT, f"{n_ops}")
    add("skeleton hash equals the pinned v1 skeleton", skeleton_hash(script) == SKELETON_V1_SHA256,
        skeleton_hash(script)[:16] + "…")
    return rules


def is_pqb_lock(script: bytes) -> bool:
    return all(ok for _, ok, _ in check_lock_script(script))


def dust_floor_sats(script_len: int) -> int:
    """Core's generic dust formula for a non-witness output of this size."""
    varint = 1 if script_len < 0xFD else 3
    out_bytes = 8 + varint + script_len
    return (out_bytes + NON_WITNESS_INPUT_BYTES_ASSUMED) * DUST_RELAY_FEE_SAT_PER_KVB // 1000


def classify(raw_tx: bytes, prevout_scripts: dict = None, prevout_values: dict = None) -> dict:
    """Classify a raw transaction as 'pqb-lock', 'pqb-spend' or 'other' and list
    the rule results a template-scoped relay policy would look at.

    prevout_scripts / prevout_values map "txid:vout" to the spent output's
    script (bytes) and value (sats); a node has these in its coin database.
    """
    prevout_scripts = prevout_scripts or {}
    prevout_values = prevout_values or {}
    tx = parse_tx(raw_tx)
    report = {"txid": tx["txid"], "kind": "other", "size": tx["size"], "vsize": tx["vsize"],
              "weight": tx["weight"], "rules": []}

    def add(name, ok, detail=""):
        report["rules"].append((name, bool(ok), detail))

    lock_outs = [i for i, o in enumerate(tx["vout"]) if is_pqb_lock(o["script_pubkey"])]
    spends = [i for i, vin in enumerate(tx["vin"])
              if is_pqb_lock(prevout_scripts.get(f'{vin["txid"]}:{vin["vout"]}', b""))]

    if spends:
        report["kind"] = "pqb-spend"
        vin = tx["vin"][spends[0]]
        sig = vin["script_sig"]
        add("exactly one input", len(tx["vin"]) == 1, f'{len(tx["vin"])}')
        add("exactly one output", len(tx["vout"]) == 1, f'{len(tx["vout"])}')
        add("no PQB output created by the spend", not lock_outs)
        add("unlock data is pushes only", is_push_only(sig))
        add("unlock data within the standard 1,650 bytes", len(sig) <= MAX_STANDARD_SCRIPTSIG_SIZE,
            f"{len(sig)} bytes")
        items = tokenize(sig) if is_push_only(sig) else []
        add("62 unlock items", len(items) == UNLOCK_ITEMS, f"{len(items)}")
        longest = max((len(d) for _, d in items if d is not None), default=0)
        add("no unlock item longer than 72 bytes", longest <= MAX_UNLOCK_ITEM_BYTES, f"longest {longest}")
        value = prevout_values.get(f'{vin["txid"]}:{vin["vout"]}')
        if value is not None:
            fee = value - sum(o["value"] for o in tx["vout"])
            report["fee_sats"] = fee
            report["feerate_sat_per_vb"] = round(fee / tx["vsize"], 3)
            add("fee rate at least 1 sat/vB", fee >= tx["vsize"], f'{report["feerate_sat_per_vb"]} sat/vB')
    elif lock_outs:
        report["kind"] = "pqb-lock"
        out = tx["vout"][lock_outs[0]]
        floor = dust_floor_sats(len(out["script_pubkey"]))
        add("exactly one PQB output", len(lock_outs) == 1, f"{len(lock_outs)}")
        add("PQB output above the dust floor", out["value"] >= floor, f'{out["value"]} sats, floor {floor}')
        report["output_legacy_sigops"] = legacy_sigops(out["script_pubkey"])
        report["output_counted_opcodes"] = counted_opcodes(out["script_pubkey"])
        report["free_form_bytes"] = 20 * sum(
            1 for op, d in tokenize(out["script_pubkey"]) if d is not None and len(d) == 20)

    report["passes"] = report["kind"] != "other" and all(ok for _, ok, _ in report["rules"])
    return report
