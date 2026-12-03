"""How far does an opt-in transaction travel?

A PQB transaction can only hop between two nodes that both accept it. This
model builds a random peer graph, switches a fraction of the nodes to the
opt-in policy, drops a transaction at one opt-in node and counts how many of
the other opt-in nodes ever hear about it.

Two ways of choosing peers are compared:
  random        opt-in nodes pick their 8 outbound peers like everyone else;
  preferential  opt-in nodes reserve some outbound slots for other opt-in
                nodes (they can tell them apart by an advertised flag).

It is a model of connectivity only: no latency, no hash power, no churn. The
node count and slot counts are assumptions and are printed with the result.
"""
from .rng import Stream

OUTBOUND = 8


def reach(n_nodes: int, opt_in_fraction: float, reserved: int, rng: Stream) -> float:
    """Fraction of opt-in nodes reached from one random opt-in node."""
    n_opt = max(2, round(n_nodes * opt_in_fraction))
    opt = set(rng.sample(list(range(n_nodes)), n_opt))
    opt_list = sorted(opt)
    links = {i: set() for i in opt}          # only links between two opt-in nodes matter
    for i in range(n_nodes):
        slots = OUTBOUND
        if i in opt and reserved:
            others = [j for j in opt_list if j != i]
            for j in rng.sample(others, min(reserved, len(others))):
                links[i].add(j)
                links[j].add(i)
            slots -= reserved
        for _ in range(slots):
            j = rng.below(n_nodes)
            if j != i and i in opt and j in opt:
                links[i].add(j)
                links[j].add(i)
    start = opt_list[rng.below(len(opt_list))]
    seen, frontier = {start}, [start]
    while frontier:
        nxt = []
        for a in frontier:
            for b in links[a]:
                if b not in seen:
                    seen.add(b)
                    nxt.append(b)
        frontier = nxt
    return (len(seen) - 1) / (n_opt - 1)


def measure(n_nodes: int = 2000, fractions=(0.01, 0.02, 0.05, 0.10, 0.20, 0.30),
            reserved_slots: int = 2, trials: int = 30) -> list:
    rows = []
    for f in fractions:
        row = {"opt_in_percent": round(f * 100, 1), "nodes": n_nodes, "trials": trials}
        for label, reserved in (("random", 0), ("preferential", reserved_slots)):
            rng = Stream(f"net-{label}-{f}")
            vals = [reach(n_nodes, f, reserved, rng) for _ in range(trials)]
            row[f"{label}_mean_reach_percent"] = round(100 * sum(vals) / trials, 1)
        rows.append(row)
    return rows


def measure_slots(n_nodes: int = 2000, fractions=(0.02, 0.05, 0.10), slots=(0, 1, 2, 3, 4),
                  trials: int = 30) -> list:
    """Reach as a function of how many outbound slots are reserved."""
    rows = []
    for f in fractions:
        for k in slots:
            rng = Stream(f"slots-{f}-{k}")
            vals = [reach(n_nodes, f, k, rng) for _ in range(trials)]
            rows.append({"opt_in_percent": round(f * 100, 1), "reserved_slots": k, "nodes": n_nodes,
                         "trials": trials, "mean_reach_percent": round(100 * sum(vals) / trials, 1)})
    return rows
