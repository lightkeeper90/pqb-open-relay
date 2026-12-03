"""Run with:  python -m unittest discover -s tests -v"""
import os
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

from pqbrelay import netsim, shape, toy  # noqa: E402
from pqbrelay.hashes import hash160, ripemd160, ripemd160_py, sha256  # noqa: E402
from pqbrelay.rng import Stream  # noqa: E402
from pqbrelay.tx import parse_tx, tokenize  # noqa: E402

LOCK_TXID = "7bad128d9968b6256977061ea896b838fd2564a51d1dd6ecc9c95bc4c0d66788"
SPEND_TXID = "0b2b0ea10d58adf4e35e6010ad345d53ff0c40b75ef0c9b5d6082223b1611757"


def _vector(name):
    with open(os.path.join(ROOT, "vectors", name + ".hex")) as f:
        return bytes.fromhex(f.read().strip())


LOCK_RAW = _vector("lock")
SPEND_RAW = _vector("spend")
LOCK_SCRIPT = parse_tx(LOCK_RAW)["vout"][0]["script_pubkey"]
PREV = LOCK_TXID + ":0"


def _legacy_tx(script_sig: bytes, outputs: list, prev_txid=LOCK_TXID) -> bytes:
    """Build a one-input legacy transaction by hand, for negative tests."""
    def varint(n):
        return bytes([n]) if n < 0xFD else b"\xfd" + n.to_bytes(2, "little")
    raw = (2).to_bytes(4, "little") + b"\x01" + bytes.fromhex(prev_txid)[::-1] + (0).to_bytes(4, "little")
    raw += varint(len(script_sig)) + script_sig + b"\xff\xff\xff\xff" + varint(len(outputs))
    for value, spk in outputs:
        raw += value.to_bytes(8, "little") + varint(len(spk)) + spk
    return raw + (0).to_bytes(4, "little")


class Hashes(unittest.TestCase):
    VECTORS = {
        b"": "9c1185a5c5e9fc54612808977ee8f548b2258d31",
        b"abc": "8eb208f7e05d987a9b044a8e98c6b087f15a0bfc",
        b"message digest": "5d0689ef49d2fae572b881b123a85ffa21595f36",
        b"a" * 1000000: "52783243c1697bdbe16d37f97f68f08325dc1528",
    }

    def test_ripemd160_published_vectors(self):
        for msg, want in self.VECTORS.items():
            if len(msg) <= 1000:
                self.assertEqual(ripemd160_py(msg).hex(), want)
            self.assertEqual(ripemd160(msg).hex(), want)

    def test_plain_python_matches_on_block_edges(self):
        for n in (55, 56, 63, 64, 65, 119, 120, 128):
            self.assertEqual(ripemd160_py(b"x" * n), ripemd160(b"x" * n))

    def test_hash160(self):
        self.assertEqual(hash160(b""), ripemd160(sha256(b"")))


class MainnetVectors(unittest.TestCase):
    def test_txids_and_sizes(self):
        lock, spend = parse_tx(LOCK_RAW), parse_tx(SPEND_RAW)
        self.assertEqual(lock["txid"], LOCK_TXID)
        self.assertEqual(spend["txid"], SPEND_TXID)
        self.assertEqual((lock["vsize"], spend["vsize"]), (4786, 1508))
        self.assertEqual(spend["vin"][0]["txid"], LOCK_TXID)
        self.assertEqual(len(LOCK_SCRIPT), 4696)

    def test_lock_script_passes_every_rule(self):
        for name, ok, detail in shape.check_lock_script(LOCK_SCRIPT):
            self.assertTrue(ok, f"{name}: {detail}")
        self.assertEqual(shape.counted_opcodes(LOCK_SCRIPT), 199)
        self.assertEqual(shape.legacy_sigops(LOCK_SCRIPT), 45)

    def test_lock_and_spend_classify(self):
        lock = shape.classify(LOCK_RAW)
        self.assertEqual((lock["kind"], lock["passes"]), ("pqb-lock", True))
        spend = shape.classify(SPEND_RAW, {PREV: LOCK_SCRIPT}, {PREV: 17730})
        self.assertEqual((spend["kind"], spend["passes"]), ("pqb-spend", True))
        self.assertEqual(spend["fee_sats"], 4743)

    def test_spend_without_its_prevout_is_just_other(self):
        self.assertEqual(shape.classify(SPEND_RAW)["kind"], "other")


class LookAlikes(unittest.TestCase):
    """Scripts that are close to the template must not pass."""

    def _mutate(self, find: bytes, put: bytes, count=1) -> bytes:
        self.assertIn(find, LOCK_SCRIPT)
        return LOCK_SCRIPT.replace(find, put, count)

    def test_new_commitments_still_pass(self):
        toks = tokenize(LOCK_SCRIPT)
        first20 = next(d for _, d in toks if d is not None and len(d) == 20)
        self.assertTrue(shape.is_pqb_lock(self._mutate(first20, bytes(range(20)))))

    def test_swapped_hash_opcode_fails(self):
        # the first OP_HASH160 OP_EQUALVERIFY OP_ROLL of round 1 -> OP_SHA256 ...
        self.assertFalse(shape.is_pqb_lock(self._mutate(b"\xa9\x88\x7a", b"\xa8\x88\x7a")))

    def test_renumbered_dummy_signature_fails(self):
        self.assertFalse(shape.is_pqb_lock(
            self._mutate(bytes.fromhex("300602010102010501"), bytes.fromhex("300602010102017f01"))))

    def test_changed_stack_depth_fails(self):
        self.assertFalse(shape.is_pqb_lock(b"\x74\x01\x3f" + LOCK_SCRIPT[3:]))

    def test_appended_opcode_fails(self):
        self.assertFalse(shape.is_pqb_lock(LOCK_SCRIPT + b"\x61"))

    def test_truncated_script_fails(self):
        self.assertFalse(shape.is_pqb_lock(LOCK_SCRIPT[:-1]))

    def test_ordinary_scripts_are_not_pqb(self):
        self.assertFalse(shape.is_pqb_lock(bytes.fromhex("0014") + bytes(20)))
        self.assertFalse(shape.is_pqb_lock(b""))


class SpendRules(unittest.TestCase):
    P2WPKH = bytes.fromhex("0014") + bytes(20)
    SIG = parse_tx(SPEND_RAW)["vin"][0]["script_sig"]

    def _report(self, raw):
        return shape.classify(raw, {PREV: LOCK_SCRIPT}, {PREV: 17730})

    def _failed(self, raw):
        return [name for name, ok, _ in self._report(raw)["rules"] if not ok]

    def test_rebuilt_spend_passes(self):
        self.assertTrue(self._report(_legacy_tx(self.SIG, [(12987, self.P2WPKH)]))["passes"])

    def test_two_outputs_fail(self):
        raw = _legacy_tx(self.SIG, [(6000, self.P2WPKH), (6000, self.P2WPKH)])
        self.assertEqual(self._failed(raw), ["exactly one output"])

    def test_spend_into_a_new_lock_fails(self):
        raw = _legacy_tx(self.SIG, [(12987, LOCK_SCRIPT)])
        self.assertIn("no PQB output created by the spend", self._failed(raw))

    def test_extra_unlock_item_fails(self):
        self.assertIn("62 unlock items", self._failed(_legacy_tx(self.SIG + b"\x01\x07", [(12987, self.P2WPKH)])))

    def test_non_push_unlock_fails(self):
        self.assertIn("unlock data is pushes only",
                      self._failed(_legacy_tx(self.SIG + b"\x76", [(12987, self.P2WPKH)])))

    def test_oversized_unlock_fails(self):
        big = self.SIG + b"\x48" + bytes(72) + b"\x48" + bytes(72) + b"\x48" + bytes(72) + b"\x48" + bytes(72)
        self.assertIn("unlock data within the standard 1,650 bytes",
                      self._failed(_legacy_tx(big, [(12987, self.P2WPKH)])))

    def test_zero_fee_fails(self):
        self.assertIn("fee rate at least 1 sat/vB", self._failed(_legacy_tx(self.SIG, [(17730, self.P2WPKH)])))

    def test_dust_lock_fails(self):
        raw = _legacy_tx(b"", [(1000, LOCK_SCRIPT)], prev_txid="11" * 32)
        report = shape.classify(raw)
        self.assertEqual(report["kind"], "pqb-lock")
        self.assertFalse(report["passes"])


class Toy(unittest.TestCase):
    BITS = 3

    def setUp(self):
        self.secrets, self.commitments = toy.keygen(b"test-wallet")
        self.witness, self.tries = toy.spend(self.secrets, b"owner", 1000, 10, self.BITS, Stream("t"))

    def test_honest_spend_verifies(self):
        self.assertTrue(toy.verify(self.commitments, self.witness, self.BITS))
        self.assertEqual(len(set(self.witness["picks1"]) & set(self.witness["picks2"])), 0)

    def test_changing_the_destination_breaks_it(self):
        self.assertFalse(toy.verify(self.commitments, dict(self.witness, dest=b"thief"), self.BITS))

    def test_changing_the_fee_breaks_it(self):
        self.assertFalse(toy.verify(self.commitments, dict(self.witness, fee=11), self.BITS))

    def test_wrong_opening_fails(self):
        bad = dict(self.witness, open1=[bytes(20)] + self.witness["open1"][1:])
        self.assertFalse(toy.verify(self.commitments, bad, self.BITS))

    def test_round2_needs_the_half_opening_not_the_secret(self):
        i = self.witness["picks2"][0]
        bad = dict(self.witness, open2=[self.secrets[i]] + self.witness["open2"][1:])
        self.assertFalse(toy.verify(self.commitments, bad, self.BITS))

    def test_reusing_an_entry_in_both_rounds_fails(self):
        bad = dict(self.witness, picks2=[self.witness["picks1"][0]] + self.witness["picks2"][1:])
        self.assertFalse(toy.verify(self.commitments, bad, self.BITS))

    def test_redirector_needs_all_three_at_once(self):
        forged, used = toy.redirect(self.commitments, self.witness, b"thief", self.BITS, 200000)
        self.assertIsNotNone(forged)
        self.assertTrue(toy.verify(self.commitments, forged, self.BITS))
        self.assertGreater(used, sum(self.tries))


class NetSim(unittest.TestCase):
    def test_same_numbers_every_run(self):
        a = netsim.measure(n_nodes=300, fractions=(0.05, 0.3), trials=5)
        self.assertEqual(a, netsim.measure(n_nodes=300, fractions=(0.05, 0.3), trials=5))

    def test_reserved_slots_never_hurt(self):
        for row in netsim.measure(n_nodes=300, fractions=(0.05, 0.3), trials=5):
            self.assertGreaterEqual(row["preferential_mean_reach_percent"], row["random_mean_reach_percent"])

    def test_spread_agrees_with_reach(self):
        a = netsim.reach(300, 0.2, 2, netsim.Stream("same-seed"))
        b = netsim.spread(300, 0.2, 2, netsim.Stream("same-seed"))
        self.assertEqual(a, b["reach"])
        self.assertGreaterEqual(b["hops_max"], b["hops_mean"])

    def test_reserved_slots_give_every_node_two_neighbours(self):
        for row in netsim.measure_detail(n_nodes=300, fractions=(0.05, 0.3), trials=5):
            self.assertGreaterEqual(row["reserved_neighbours"], 2)
            self.assertEqual(row["reserved_reach_min"], 100.0)


class ToyDetail(unittest.TestCase):
    def test_stages_add_up_to_the_owner_total(self):
        summary = toy.measure(bits_list=(3,), runs=6)[0]
        detail = toy.measure_detail(bits_list=(3,), runs=6)[0]
        self.assertAlmostEqual(sum(detail["stage_mean_tries"]), summary["owner_mean_tries"], delta=0.2)
        self.assertLessEqual(detail["owner_min"], detail["owner_median"])
        self.assertLessEqual(detail["owner_median"], detail["owner_max"])


if __name__ == "__main__":
    unittest.main()
