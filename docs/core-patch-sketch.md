# Where a node patch would go

**A sketch. Never compiled, never run.** File and function names are from my reading of the Bitcoin Core source tree and must be checked against the release a patch targets.

## Stage 1: accept and mine

1. **New option** `-pqbaccept` (default 0), read once at start-up into the mempool options.

2. **Template check**, a new pure function next to the other script-type checks:

   ```
   bool IsPQBv1Lock(const CScript& script)
     - size must be exactly 4696
     - walk the script once; compare opcode by opcode against the template
     - every 20-byte push is a wildcard; everything else must match
   ```

   `pqbrelay/shape.py` is the same check in Python. The template bytes must be the ones exported by the reference implementation.

3. **Outputs** (`IsStandardTx` in `src/policy/policy.cpp`): when the option is on, an output for which `IsPQBv1Lock` is true counts as standard. Allow at most one per transaction. The existing dust check already scales with output size.

4. **Inputs** (`AreInputsStandard`, same file): when the option is on and the previous output is a PQB v1 lock, require one input, one output, a push-only unlocking script of exactly 62 items, none over 72 bytes.

5. **Script flags** (the policy script check in `src/validation.cpp`): for an input whose previous output is a PQB v1 lock, verify with

   ```
   STANDARD_SCRIPT_VERIFY_FLAGS
     & ~SCRIPT_VERIFY_STRICTENC
     & ~SCRIPT_VERIFY_CLEANSTACK
     & ~SCRIPT_VERIFY_NULLFAIL
     & ~SCRIPT_VERIFY_CONST_SCRIPTCODE
   ```

   All other inputs keep the full standard set. The consensus re-check that follows is unchanged.

6. **Relay**: in stage 1, mark the transaction so it is not announced to peers.

## Stage 2: relay

7. **New option** `-pqbrelay` (default 0, implies `-pqbaccept`).
8. **Signalling**: advertise the option to peers (mechanism open, see PROPOSAL.md, open question 4).
9. **Announcement filter**: announce PQB transactions only to peers that advertised it.
10. **Peer selection**: keep two outbound slots for peers that advertised it.
11. **Reorgs**: transactions returned to the mempool from disconnected blocks already go through the acceptance path; with the option on, PQB transactions pass it again.

## Tests a real patch would need

- The two mainnet transactions accepted with the option on, refused with it off.
- Each look-alike in `tests/test_all.py` refused with the option on.
- A spend with any one of the four flags restored: refused (shows each exemption is needed).
- A non-PQB transaction that fails one of the four flags: still refused with the option on (shows the exemption does not leak).
- Worst-case validation time of a spend, measured.
