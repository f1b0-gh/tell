"""Reproduce the published draw addresses and rejection samples independently."""
import argparse
import json
from pathlib import Path
import struct
from blake3 import blake3

FIXTURE = Path(__file__).resolve().parents[1] / "fixtures/replay/draws-v2.json"


def reference(seed, domain, hour, a, b, bound):
    key = blake3(struct.pack("<Q", seed), derive_key_context="Tell solo rules v1").digest()
    if bound <= 1:
        return 0, 0
    retry = 0
    while True:
        msg = struct.pack("<BBQQI", domain, hour, a, b, retry)
        n = int.from_bytes(blake3(msg, key=key).digest(4), "little")
        if n >= (1 << 32) % bound:
            return retry, n % bound
        retry += 1


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--write", action="store_true")
    args = parser.parse_args()
    vectors = []
    for d in range(1, 21):
        for i, b in enumerate([0, 1, 3, 100, 10000, 2**31 + 1, 2**31 + 7, 2**32-1]):
            address = [(0, 19, 2**64 - 1, 10)[i % 4], d, (i*3) % 13, d*7, 126-i, b]
            vectors.append(address + list(reference(*address)))
    for path, rows in [
        (FIXTURE, vectors[:128]),
        (FIXTURE.with_name("draws-v3.json"), vectors[128:144]),
        (FIXTURE.with_name("draws-v4.json"), vectors[144:]),
    ]:
        if args.write:
            path.write_text("[\n" + ",\n".join(map(json.dumps, rows)) + "\n]\n")
        if json.loads(path.read_bytes()) != rows:
            raise SystemExit(f"Draw vector mismatch in {path}")
    print(f"{len(vectors)} independent draw vectors, {sum(row[6] > 0 for row in vectors)} required retries")


if __name__ == "__main__":
    main()
