"""A small deterministic random stream built on SHA-256, so every run prints
the same numbers on any machine and any Python version."""
import hashlib


class Stream:
    def __init__(self, seed: str):
        self._seed = seed.encode()
        self._n = 0
        self._buf = b""

    def _bytes(self, n: int) -> bytes:
        while len(self._buf) < n:
            self._buf += hashlib.sha256(self._seed + self._n.to_bytes(8, "big")).digest()
            self._n += 1
        out, self._buf = self._buf[:n], self._buf[n:]
        return out

    def below(self, n: int) -> int:
        """Uniform integer in [0, n)."""
        limit = (1 << 64) - ((1 << 64) % n)
        while True:
            v = int.from_bytes(self._bytes(8), "big")
            if v < limit:
                return v % n

    def chance(self, p: float) -> bool:
        return self.below(1 << 30) < p * (1 << 30)

    def sample(self, items: list, k: int) -> list:
        """k distinct items, by a partial Fisher-Yates shuffle."""
        pool = list(items)
        for i in range(k):
            j = i + self.below(len(pool) - i)
            pool[i], pool[j] = pool[j], pool[i]
        return pool[:k]
