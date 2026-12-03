"""Re-run everything this repository claims, and compare with results/.

    python verify.py            re-run and compare with the stored results
    python verify.py --write    re-run and store the results

Standard library only. Takes about half a minute. Writes STATUS.md.
"""
import datetime
import json
import os
import sys
import unittest

ROOT = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ROOT)

from pqbrelay import netsim, shape, toy  # noqa: E402
from pqbrelay.tx import parse_tx  # noqa: E402


def _vector(name):
    with open(os.path.join(ROOT, "vectors", name + ".hex")) as f:
        return bytes.fromhex(f.read().strip())


def mainnet():
    lock_raw, spend_raw = _vector("lock"), _vector("spend")
    lock = parse_tx(lock_raw)
    script = lock["vout"][0]["script_pubkey"]
    key = lock["txid"] + ":0"
    spend = shape.classify(spend_raw, {key: script}, {key: lock["vout"][0]["value"]})
    lock_rep = shape.classify(lock_raw)
    return {
        "lock": lock_rep, "spend": spend,
        "lock_script_bytes": len(script),
        "lock_script_rules": shape.check_lock_script(script),
        "lock_output_bytes_share_of_tx": round(len(script) / lock["size"], 3),
        "skeleton_sha256": shape.skeleton_hash(script),
        "unlock_bytes": len(parse_tx(spend_raw)["vin"][0]["script_sig"]),
    }


def main(argv):
    write = "--write" in argv
    lines, ok_all = [], True

    print("1/8 unit tests")
    suite = unittest.defaultTestLoader.discover(os.path.join(ROOT, "tests"))
    result = unittest.TextTestRunner(verbosity=0).run(suite)
    tests_ok = result.wasSuccessful()
    ok_all &= tests_ok
    lines.append(f"| Unit tests | {result.testsRun} run, {len(result.failures) + len(result.errors)} failed |"
                 f" {'pass' if tests_ok else 'FAIL'} |")

    runs = [("mainnet", "2/8 the two mainnet transactions", mainnet),
            ("toy", "3/8 toy lock and spend (the slow one)", toy.measure),
            ("toy_detail", "4/8 toy lock and spend, per stage and spread", toy.measure_detail),
            ("netsim", "5/8 relay reach model", netsim.measure),
            ("netsim_slots", "6/8 relay reach by reserved slots", netsim.measure_slots),
            ("netsim_detail", "7/8 relay hops, spread and neighbours", netsim.measure_detail),
            ("netsim_sizes", "8/8 relay reach by network size", netsim.measure_sizes)]
    for name, label, fn in runs:
        print(label)
        fresh = json.loads(json.dumps(fn()))          # normalise tuples to lists
        path = os.path.join(ROOT, "results", name + ".json")
        if write or not os.path.exists(path):
            with open(path, "w", newline="\n") as f:
                json.dump(fresh, f, indent=1)
                f.write("\n")
            verdict = "stored"
        else:
            with open(path) as f:
                same = json.load(f) == fresh
            verdict = "matches results/" if same else "DIFFERS from results/"
            ok_all &= same
        lines.append(f"| {name} | re-run | {verdict} |")

    m = mainnet()
    shape_ok = m["lock"]["passes"] and m["spend"]["passes"]
    ok_all &= shape_ok
    lines.append(f"| Mainnet lock and spend inside the template rule | both checked |"
                 f" {'pass' if shape_ok else 'FAIL'} |")

    today = datetime.date.today().isoformat()
    with open(os.path.join(ROOT, "STATUS.md"), "w", newline="\n") as f:
        f.write(f"# Status\n\nWritten by `python verify.py` on {today}.\n\n"
                "| Check | What ran | Result |\n|---|---|---|\n" + "\n".join(lines) + "\n\n"
                f"Overall: **{'all checks pass' if ok_all else 'SOMETHING FAILED'}**\n")
    print("\n".join(lines))
    print("OVERALL:", "all checks pass" if ok_all else "SOMETHING FAILED")
    return 0 if ok_all else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
