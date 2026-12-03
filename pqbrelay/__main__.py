"""Command line:

    python -m pqbrelay check TX.hex [--prev PREVTX.hex]
        Say whether a raw transaction is a PQB lock, a PQB spend or neither,
        and list every rule result. For a spend, pass the transaction that
        created the output it spends with --prev.

    python -m pqbrelay script TX.hex [output-number]
        Print the locking script of an output in readable form.

    python -m pqbrelay toy
        Run one toy lock, spend and redirect attempt and print each step.
"""
import sys

from . import shape, toy
from .rng import Stream
from .tx import parse_tx


def _read(path: str) -> bytes:
    with open(path) as f:
        return bytes.fromhex(f.read().strip())


def _check(args):
    raw = _read(args[0])
    scripts, values = {}, {}
    if "--prev" in args:
        prev = parse_tx(_read(args[args.index("--prev") + 1]))
        for n, out in enumerate(prev["vout"]):
            scripts[f'{prev["txid"]}:{n}'] = out["script_pubkey"]
            values[f'{prev["txid"]}:{n}'] = out["value"]
    rep = shape.classify(raw, scripts, values)
    print(f'txid   {rep["txid"]}')
    print(f'kind   {rep["kind"]}')
    print(f'size   {rep["size"]} bytes, {rep["vsize"]} vB, weight {rep["weight"]}')
    for key in ("fee_sats", "feerate_sat_per_vb", "output_counted_opcodes", "output_legacy_sigops",
                "free_form_bytes"):
        if key in rep:
            print(f"{key.replace('_', ' ')}: {rep[key]}")
    for name, ok, detail in rep["rules"]:
        print(f'  [{"pass" if ok else "FAIL"}] {name}' + (f"  ({detail})" if detail else ""))
    if rep["kind"] == "other":
        print("Not PQB-shaped: a template-scoped rule would leave this to the normal policy.")
    else:
        print("RESULT:", "inside the template rule" if rep["passes"] else "REJECTED by the template rule")
    return 0 if rep["passes"] or rep["kind"] == "other" else 1


def _script(args):
    tx = parse_tx(_read(args[0]))
    n = int(args[1]) if len(args) > 1 else 0
    script = tx["vout"][n]["script_pubkey"]
    print(f"{len(script)} bytes")
    print(shape.token_string(script))
    return 0


def _toy(_args):
    bits = 5
    secrets, commitments = toy.keygen(b"demo-wallet")
    print(f"lock: {len(commitments)} commitments, puzzle size {bits} bits (the real one is about 45.4)")
    w, tries = toy.spend(secrets, b"owner-destination", 12987, 4743, bits, Stream("demo"))
    print(f"owner's search: {tries[0]} + {tries[1]} + {tries[2]} = {sum(tries)} tries")
    print(f'  round 1 opened entries {w["picks1"]}')
    print(f'  round 2 opened entries {w["picks2"]}')
    print("spend verifies:", toy.verify(commitments, w, bits))
    print("same spend, destination changed:", toy.verify(commitments, dict(w, dest=b"thief-destination"), bits))
    forged, used = toy.redirect(commitments, w, b"thief-destination", bits, 40 * (1 << (3 * bits)))
    print(f"redirector's search: {used} tries, {'found one' if forged else 'gave up'}"
          f" (expected about {1 << (3 * bits)})")
    return 0


def main(argv):
    commands = {"check": _check, "script": _script, "toy": _toy}
    if len(argv) < 1 or argv[0] not in commands:
        print(__doc__)
        return 2
    return commands[argv[0]](argv[1:])


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
