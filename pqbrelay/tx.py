"""Raw Bitcoin transaction parser and script tokenizer. Standard library only.

Reads the bytes; does not execute scripts and does not check signatures.
"""
from .hashes import sha256d

OP_NAMES = {
    0x00: "OP_0", 0x4F: "OP_1NEGATE", 0x61: "OP_NOP", 0x63: "OP_IF", 0x64: "OP_NOTIF",
    0x67: "OP_ELSE", 0x68: "OP_ENDIF", 0x69: "OP_VERIFY", 0x6A: "OP_RETURN",
    0x6B: "OP_TOALTSTACK", 0x6C: "OP_FROMALTSTACK", 0x6D: "OP_2DROP", 0x6E: "OP_2DUP",
    0x6F: "OP_3DUP", 0x70: "OP_2OVER", 0x71: "OP_2ROT", 0x72: "OP_2SWAP", 0x73: "OP_IFDUP",
    0x74: "OP_DEPTH", 0x75: "OP_DROP", 0x76: "OP_DUP", 0x77: "OP_NIP", 0x78: "OP_OVER",
    0x79: "OP_PICK", 0x7A: "OP_ROLL", 0x7B: "OP_ROT", 0x7C: "OP_SWAP", 0x7D: "OP_TUCK",
    0x82: "OP_SIZE", 0x87: "OP_EQUAL", 0x88: "OP_EQUALVERIFY", 0x8B: "OP_1ADD",
    0x8C: "OP_1SUB", 0x8F: "OP_NEGATE", 0x90: "OP_ABS", 0x91: "OP_NOT", 0x92: "OP_0NOTEQUAL",
    0x93: "OP_ADD", 0x94: "OP_SUB", 0x9A: "OP_BOOLAND", 0x9B: "OP_BOOLOR", 0x9C: "OP_NUMEQUAL",
    0x9D: "OP_NUMEQUALVERIFY", 0x9E: "OP_NUMNOTEQUAL", 0x9F: "OP_LESSTHAN",
    0xA0: "OP_GREATERTHAN", 0xA1: "OP_LESSTHANOREQUAL", 0xA2: "OP_GREATERTHANOREQUAL",
    0xA3: "OP_MIN", 0xA4: "OP_MAX", 0xA5: "OP_WITHIN", 0xA6: "OP_RIPEMD160", 0xA7: "OP_SHA1",
    0xA8: "OP_SHA256", 0xA9: "OP_HASH160", 0xAA: "OP_HASH256", 0xAB: "OP_CODESEPARATOR",
    0xAC: "OP_CHECKSIG", 0xAD: "OP_CHECKSIGVERIFY", 0xAE: "OP_CHECKMULTISIG",
    0xAF: "OP_CHECKMULTISIGVERIFY", 0xB1: "OP_CHECKLOCKTIMEVERIFY", 0xB2: "OP_CHECKSEQUENCEVERIFY",
}
for _n in range(1, 17):
    OP_NAMES[0x50 + _n] = f"OP_{_n}"


class ParseError(ValueError):
    pass


class _Reader:
    def __init__(self, b: bytes):
        self.b = b
        self.i = 0

    def take(self, n: int) -> bytes:
        if n < 0 or self.i + n > len(self.b):
            raise ParseError("ran past the end of the data")
        out = self.b[self.i:self.i + n]
        self.i += n
        return out

    def u(self, n: int) -> int:
        return int.from_bytes(self.take(n), "little")

    def varint(self) -> int:
        first = self.u(1)
        if first < 0xFD:
            return first
        return self.u({0xFD: 2, 0xFE: 4, 0xFF: 8}[first])


def _ser_varint(n: int) -> bytes:
    if n < 0xFD:
        return bytes([n])
    if n <= 0xFFFF:
        return b"\xfd" + n.to_bytes(2, "little")
    if n <= 0xFFFFFFFF:
        return b"\xfe" + n.to_bytes(4, "little")
    return b"\xff" + n.to_bytes(8, "little")


def parse_tx(raw: bytes) -> dict:
    """Parse a serialized transaction (legacy or segwit)."""
    r = _Reader(raw)
    version = r.u(4)
    segwit = False
    n_in = r.varint()
    if n_in == 0:
        if r.u(1) != 1:
            raise ParseError("bad segwit flag")
        segwit = True
        n_in = r.varint()
    vin = []
    for _ in range(n_in):
        prev = r.take(32)[::-1].hex()
        vout_n = r.u(4)
        script_sig = r.take(r.varint())
        vin.append({"txid": prev, "vout": vout_n, "script_sig": script_sig,
                    "sequence": r.u(4), "witness": []})
    vout = []
    for _ in range(r.varint()):
        value = r.u(8)
        vout.append({"value": value, "script_pubkey": r.take(r.varint())})
    if segwit:
        for item in vin:
            item["witness"] = [r.take(r.varint()) for _ in range(r.varint())]
    locktime = r.u(4)
    if r.i != len(raw):
        raise ParseError("trailing bytes after the transaction")

    # serialization without witness data, used for the txid and the weight
    base = version.to_bytes(4, "little") + _ser_varint(len(vin))
    for item in vin:
        base += bytes.fromhex(item["txid"])[::-1] + item["vout"].to_bytes(4, "little")
        base += _ser_varint(len(item["script_sig"])) + item["script_sig"]
        base += item["sequence"].to_bytes(4, "little")
    base += _ser_varint(len(vout))
    for o in vout:
        base += o["value"].to_bytes(8, "little")
        base += _ser_varint(len(o["script_pubkey"])) + o["script_pubkey"]
    base += locktime.to_bytes(4, "little")

    weight = len(base) * 3 + len(raw)
    return {
        "version": version, "segwit": segwit, "vin": vin, "vout": vout, "locktime": locktime,
        "size": len(raw), "base_size": len(base), "weight": weight, "vsize": -(-weight // 4),
        "txid": sha256d(base)[::-1].hex(),
    }


def tokenize(script: bytes) -> list:
    """Split a script into (opcode, data) pairs. data is None for non-push opcodes."""
    r = _Reader(script)
    out = []
    while r.i < len(script):
        op = r.u(1)
        if 1 <= op <= 0x4B:
            out.append((op, r.take(op)))
        elif op == 0x4C:
            out.append((op, r.take(r.u(1))))
        elif op == 0x4D:
            out.append((op, r.take(r.u(2))))
        elif op == 0x4E:
            out.append((op, r.take(r.u(4))))
        else:
            out.append((op, None))
    return out


def op_name(op: int) -> str:
    return OP_NAMES.get(op, f"OP_0x{op:02x}")


def is_push_only(script: bytes) -> bool:
    """True when every opcode is a push (anything up to and including OP_16)."""
    try:
        return all(op <= 0x60 for op, _ in tokenize(script))
    except ParseError:
        return False
