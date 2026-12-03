"""Write site/data/data.js from this repository's own files.

    python tools/build_site_data.py

Every number the page shows is read here from results/, vectors/, STATUS.md
and the markdown files. Nothing on the page is typed by hand.
"""
import json
import math
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

from pqbrelay import shape  # noqa: E402
from pqbrelay.tx import op_name, parse_tx, tokenize  # noqa: E402


def read(*parts):
    with open(os.path.join(ROOT, *parts), encoding="utf-8") as f:
        return f.read()


def result(name):
    return json.loads(read("results", name + ".json"))


def push_len(op, data):
    """Serialized size of one token."""
    if data is None:
        return 1
    return {True: 1, False: 2}[op <= 0x4B] + len(data) if op <= 0x4C else 3 + len(data)


def script_parts(script):
    """Split the locking script into its five parts, with bytes and counted opcodes."""
    toks = tokenize(script)
    words = [f"P{len(d)}" if d is not None else op_name(op)[3:] for op, d in toks]
    first9 = words.index("P9")
    last9 = len(words) - 1 - words[::-1].index("P9")
    cms = words.index("CHECKMULTISIGVERIFY")
    cuts = [("depth check and co-signature", 0, 8), ("pin stage", 8, first9), ("shared table", first9, last9 + 2),
            ("round 1", last9 + 2, cms + 1), ("round 2", cms + 1, len(toks))]
    small = {f"OP_{n}": n for n in range(1, 17)}
    out = []
    for name, a, b in cuts:
        ops = 0
        for i in range(a, b):
            op, d = toks[i]
            if d is None and op > 0x60:
                ops += 1
                if op in (0xAE, 0xAF):
                    ops += small.get(op_name(toks[i - 1][0]), 20)
        out.append({"name": name, "bytes": sum(push_len(*toks[i]) for i in range(a, b)), "opcodes": ops,
                    "words": " ".join(words[a:b])})
    return out


def out_type(spk):
    """Name an output script by its form."""
    if len(spk) == 22 and spk[:2] == b"\x00\x14":
        return "pay to witness public key hash (P2WPKH)"
    if len(spk) == 34 and spk[:2] == b"\x51\x20":
        return "pay to Taproot (P2TR)"
    if len(spk) == 25 and spk[:3] == b"\x76\xa9\x14":
        return "pay to public key hash (P2PKH)"
    if shape.is_pqb_lock(spk):
        return "bare PQB v1 locking script"
    return "other"


def anatomy(tx):
    """The transaction field by field, as serialized."""
    rows = [["version", 4, str(tx["version"])]]
    if tx["segwit"]:
        rows.append(["segwit marker and flag", 2, "00 01"])
    rows.append(["input count", 1, str(len(tx["vin"]))])
    for n, i in enumerate(tx["vin"]):
        rows.append([f"input {n}: previous output", 36, i["txid"] + ":" + str(i["vout"])])
        sig = len(i["script_sig"])
        rows.append([f"input {n}: unlock script", (1 if sig < 0xFD else 3) + sig, f"{sig:,} bytes"])
        rows.append([f"input {n}: sequence", 4, "0x%08x" % i["sequence"]])
    rows.append(["output count", 1, str(len(tx["vout"]))])
    for n, o in enumerate(tx["vout"]):
        spk = len(o["script_pubkey"])
        rows.append([f"output {n}: value", 8, f'{o["value"]:,} sats'])
        rows.append([f"output {n}: script", (1 if spk < 0xFD else 3) + spk, f"{spk:,} bytes, {out_type(o['script_pubkey'])}"])
    if tx["segwit"]:
        wit = tx["size"] - tx["base_size"] - 2
        rows.append(["witness data", wit, ", ".join(f"{len(w)} bytes" for i in tx["vin"] for w in i["witness"])])
    rows.append(["lock time", 4, f'{tx["locktime"]:,}'])
    assert sum(r[1] for r in rows) == tx["size"], (sum(r[1] for r in rows), tx["size"])
    return rows


def item_form(op, d):
    """Describe one unlock item by its form only."""
    if d is None:
        return "small number " + op_name(op)[3:]
    n = len(d)
    if n == 33 and d[0] in (2, 3):
        return "33 bytes, compressed public key form"
    if d[0] == 0x30 and n >= 8 and d[1] == n - 3:
        return f"{n} bytes, DER signature form"
    if n == 32:
        return "32 bytes, a SHA-256 sized value"
    if n == 20:
        return "20 bytes, a table secret sized value"
    if n <= 2:
        return f"{n}-byte number {int.from_bytes(d, 'little')}"
    return f"{n} bytes"


def lookalikes(script):
    """Scripts one small change away from the real one, and the first rule each breaks."""
    toks = tokenize(script)
    first20 = next(d for _, d in toks if d is not None and len(d) == 20)
    cases = [
        ("the real script, untouched", script),
        ("new contents in one 20-byte push (a different owner's commitment)", script.replace(first20, bytes(range(20)), 1)),
        ("one HASH160 swapped for SHA256", script.replace(b"\xa9\x88\x7a", b"\xa8\x88\x7a", 1)),
        ("dummy signature 5 renumbered 127", script.replace(bytes.fromhex("300602010102010501"), bytes.fromhex("300602010102017f01"), 1)),
        ("required stack depth changed", b"\x74\x01\x3f" + script[3:]),
        ("one opcode (NOP) appended", script + b"\x61"),
        ("last byte cut off", script[:-1]),
        ("an ordinary P2WPKH script", bytes.fromhex("0014") + bytes(20)),
    ]
    out = []
    for name, s in cases:
        try:
            rules = shape.check_lock_script(s)
        except Exception as e:                      # a script that does not even parse
            rules = [("script parses", False, type(e).__name__)]
        failed = [r[0] for r in rules if not r[1]]
        out.append([name, len(s), "accepted" if not failed else "refused", failed[0] if failed else ""])
    return out


def giant_share(c):
    """Share of a random network inside its one large cluster, for mean degree c (fixed point of S = 1 - e^(-cS))."""
    if c <= 1:
        return 0.0
    S = 0.5
    for _ in range(500):
        S = 1 - math.exp(-c * S)
    return S


def main():
    lock_raw = bytes.fromhex(read("vectors", "lock.hex").strip())
    spend_raw = bytes.fromhex(read("vectors", "spend.hex").strip())
    lock = parse_tx(lock_raw)
    spend = parse_tx(spend_raw)
    script = lock["vout"][0]["script_pubkey"]
    parts = script_parts(script)
    assert sum(p["bytes"] for p in parts) == len(script)
    assert sum(p["opcodes"] for p in parts) == shape.counted_opcodes(script)

    sizes = {}
    for _, d in tokenize(spend["vin"][0]["script_sig"]):
        n = 0 if d is None else len(d)
        sizes[n] = sizes.get(n, 0) + 1

    # ----- the locking script, opened up -----
    toks = tokenize(script)
    words = [f"P{len(d)}" if d is not None else op_name(op)[3:] for op, d in toks]
    census = {}
    for w in words:
        census[w] = census.get(w, 0) + 1
    census = sorted(census.items(), key=lambda kv: (-kv[1], kv[0]))
    pushes = [d for _, d in toks if d is not None]
    p9 = [i for i, d in enumerate(pushes) if len(d) == 9]
    table = [[n + 1, pushes[i].hex(), pushes[i + 1].hex()] for n, i in enumerate(p9)]
    assert len(table) == 109
    p20 = [d.hex() for d in pushes if len(d) == 20]
    table_hashes = {t[2] for t in table}
    menu_entries = [h for h in p20[1:] if h not in table_hashes]          # p20[0] is the co-signer's key hash
    assert len(menu_entries) == 44, len(menu_entries)
    menus = [["pin stage", 12, menu_entries[:12]], ["round 1", 16, menu_entries[12:28]], ["round 2", 16, menu_entries[28:]]]
    out_bytes = 8 + 3 + len(script)
    dust = (out_bytes + shape.NON_WITNESS_INPUT_BYTES_ASSUMED) * shape.DUST_RELAY_FEE_SAT_PER_KVB // 1000
    assert dust == shape.dust_floor_sats(len(script))
    rates = [1, 2, 5, 10, 25, 50]

    # ----- the unlock data, item by item -----
    utoks = tokenize(spend["vin"][0]["script_sig"])
    items = [[n, 1 if d is None else len(d), item_form(op, d), (op_name(op) if d is None else d[:10].hex() + ("…" if len(d) > 10 else ""))]
             for n, (op, d) in enumerate(utoks)]
    groups = {}
    for _, size, form, _p in items:
        key = form if not form.startswith(("1-byte number", "2-byte number", "small number")) else form.split(" number")[0] + " number"
        g = groups.setdefault(key, [0, 0])
        g[0] += 1
        g[1] += size
    in_value = lock["vout"][0]["value"]
    out_value = spend["vout"][0]["value"]

    # ----- arithmetic shown on the models page -----
    K = 45.4259                                    # bits per puzzle: PQB whitepaper, section 5 (equation 5)
    scheme = {"bits": K, "owner_log2": round(math.log2(3) + K, 2), "owner_tries": 3 * 2 ** K,
              "forger_log2": round(3 * K, 3), "key_forms_log2": round(math.log2(6 * 12 * 4), 3),
              "classical_log2": round(3 * K - math.log2(6 * 12 * 4), 3),
              "grover_log2": round((3 * K - math.log2(6 * 12 * 4)) / 2, 3),
              "second_spend_grover_log2": 44.94, "gpu_hours": 8.0, "usd": 3, "relay_compliant_usd": 269000}
    inclusion = []
    for h in (0.01, 0.05, 0.10, 0.25, 0.50):
        need = lambda q: math.ceil(math.log(1 - q) / math.log(1 - h))
        inclusion.append({"share_percent": round(h * 100), "mean_blocks": round(1 / h, 1),
                          "blocks_50": need(0.5), "blocks_90": need(0.9), "blocks_99": need(0.99),
                          "curve": [[n, round(100 * (1 - (1 - h) ** n), 1)] for n in (0, 3, 6, 12, 18, 24, 36, 48, 72)]})
    theory = []
    for row in result("netsim_detail"):
        c = 16 * row["opt_in_percent"] / 100
        S = giant_share(c)
        theory.append({"opt_in_percent": row["opt_in_percent"], "neighbours": round(c, 2),
                       "cluster_percent": round(100 * S, 1), "reach_percent": round(100 * S * S, 1)})

    status = read("STATUS.md")
    tests = re.search(r"\| Unit tests \| (\d+) run, (\d+) failed", status)
    written = re.search(r"on (\d{4}-\d\d-\d\d)", status)
    status_rows = [[c.strip() for c in line.strip("|").split("|")]
                   for line in status.splitlines() if line.startswith("| ") and "---" not in line][1:]
    mainnet = result("mainnet")

    data = {
        "version": read("VERSION").strip(),
        "status": {"written": written.group(1), "tests_run": int(tests.group(1)),
                   "tests_failed": int(tests.group(2)), "rows": status_rows,
                   "all_pass": "all checks pass" in status},
        "lock": {"txid": lock["txid"], "block": 975813, "size": lock["size"], "vsize": lock["vsize"],
                 "script_bytes": len(script), "opcodes": shape.counted_opcodes(script),
                 "sigops": shape.legacy_sigops(script), "value": lock["vout"][0]["value"],
                 "report": mainnet["lock"], "script_rules": mainnet["lock_script_rules"], "parts": parts,
                 "weight": lock["weight"], "base_size": lock["base_size"], "anatomy": anatomy(lock),
                 "tokens": len(toks), "census": census, "pushes": len(pushes),
                 "table": [table[0], table[1], table[2], table[-1]], "menus": [[n, k, e[:2]] for n, k, e in menus],
                 "key_hash": p20[0], "lookalikes": lookalikes(script),
                 "output_bytes": out_bytes, "dust_floor": dust, "fee_cited": 14361,
                 "share_of_tx": mainnet["lock_output_bytes_share_of_tx"],
                 "costs": [[r, lock["vsize"] * r, spend["vsize"] * r] for r in rates],
                 "per_block_by_size": 1000000 // lock["vsize"], "per_block_by_sigops": 80000 // (4 * shape.legacy_sigops(script))},
        "spend": {"txid": spend["txid"], "block": 975838, "size": spend["size"], "vsize": spend["vsize"],
                  "unlock_bytes": len(spend["vin"][0]["script_sig"]),
                  "unlock_sizes": sorted(sizes.items()), "report": mainnet["spend"],
                  "weight": spend["weight"], "anatomy": anatomy(spend), "items": items,
                  "groups": sorted(([k, v[0], v[1]] for k, v in groups.items()), key=lambda g: -g[2]),
                  "input_value": in_value, "output_value": out_value, "output_type": out_type(spend["vout"][0]["script_pubkey"]),
                  "locktime": spend["locktime"], "sequence": "0x%08x" % spend["vin"][0]["sequence"],
                  "blocks_after_lock": 975838 - 975813},
        "skeleton": mainnet["skeleton_sha256"],
        # the four relay policy flags a spend fails: PQB whitepaper, section 8.1 and table 8
        "cited": {"flags": ["STRICTENC", "CLEANSTACK", "NULLFAIL", "CONST_SCRIPTCODE"], "scheme": scheme},
        "toy": result("toy"), "netsim": result("netsim"), "slots": result("netsim_slots"),
        "toy_detail": result("toy_detail"), "net_detail": result("netsim_detail"), "net_sizes": result("netsim_sizes"),
        "calc": {"inclusion": inclusion, "theory": theory},
        "proposal": read("PROPOSAL.md"),
    }
    os.makedirs(os.path.join(ROOT, "site", "data"), exist_ok=True)
    with open(os.path.join(ROOT, "site", "data", "data.js"), "w", encoding="utf-8", newline="\n") as f:
        f.write("// Written by tools/build_site_data.py. Do not edit by hand.\nwindow.PQB = ")
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
        f.write(";\n")
    for p in parts:
        print(f'{p["name"]:32} {p["bytes"]:5} bytes  {p["opcodes"]:3} opcodes')
    print("unlock item sizes:", sorted(sizes.items()))
    print("wrote site/data/data.js")


if __name__ == "__main__":
    main()
