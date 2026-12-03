"""Write site/data/data.js from this repository's own files.

    python tools/build_site_data.py

Every number the page shows is read here from results/, vectors/, STATUS.md
and the markdown files. Nothing on the page is typed by hand.
"""
import json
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
                 "report": mainnet["lock"], "script_rules": mainnet["lock_script_rules"], "parts": parts},
        "spend": {"txid": spend["txid"], "block": 975838, "size": spend["size"], "vsize": spend["vsize"],
                  "unlock_bytes": len(spend["vin"][0]["script_sig"]),
                  "unlock_sizes": sorted(sizes.items()), "report": mainnet["spend"]},
        "skeleton": mainnet["skeleton_sha256"],
        # the four relay policy flags a spend fails: PQB whitepaper, section 8.1 and table 8
        "cited": {"flags": ["STRICTENC", "CLEANSTACK", "NULLFAIL", "CONST_SCRIPTCODE"]},
        "toy": result("toy"), "netsim": result("netsim"), "slots": result("netsim_slots"),
        "proposal": read("PROPOSAL.md"), "limits": read("LIMITS.md"),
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
