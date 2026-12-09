"""Summaries, 95% confidence intervals and paired differences.

usage: python3 analysis.py results/deals.csv [--out results/summary.md]
"""
import argparse
import csv
import json
import math
import os
from collections import defaultdict, Counter

Z = 1.959964


def wilson(k, n):
    if n == 0:
        return (float("nan"),) * 3
    p = k / n
    d = 1 + Z * Z / n
    c = (p + Z * Z / (2 * n)) / d
    h = Z * math.sqrt(p * (1 - p) / n + Z * Z / (4 * n * n)) / d
    return p, c - h, c + h


def mean_ci(xs):
    n = len(xs)
    if n == 0:
        return (float("nan"),) * 3
    m = sum(xs) / n
    if n == 1:
        return m, float("nan"), float("nan")
    sd = math.sqrt(sum((x - m) ** 2 for x in xs) / (n - 1))
    h = Z * sd / math.sqrt(n)
    return m, m - h, m + h


def pct(t):
    return "%.2f%% [%.2f, %.2f]" % tuple(100 * x for x in t)


def num(t, f="%.2f"):
    return (f + " [" + f + ", " + f + "]") % t


def load(path):
    with open(path, newline="") as fh:
        return list(csv.DictReader(fh))


def summarise(rows):
    by = defaultdict(list)
    for r in rows:
        by[(int(r["tier"]), r["policy"])].append(r)
    stats = {}
    for key, rs in sorted(by.items()):
        n = len(rs)
        wins = [r for r in rs if r["outcome"] == "focal_win"]
        reached = [r for r in rs if r["target_reached"] == "1"]
        wins_reached = [r for r in reached if r["outcome"] == "focal_win"]
        walls = [r for r in rs if r["outcome"] == "wall"]
        shapes = Counter(r["shape"].split(":")[0] for r in wins)
        stats[key] = {
            "n": n,
            "p_win": wilson(len(wins), n),
            "p_reached": wilson(len(reached), n),
            "p_win_given_reached": wilson(len(wins_reached), len(reached)),
            "p_win_target_shape": wilson(
                sum(1 for r in wins if _is_target_shape(key[1], r)), n),
            "mean_fan": mean_ci([int(r["fan"]) for r in wins]),
            "p_wall": wilson(len(walls), n),
            "p_dealin": wilson(sum(1 for r in rs if r["focal_dealin"] == "1"), n),
            "p_self_draw_win": wilson(sum(1 for r in wins if r["self_draw"] == "1"), n),
            "draws_all": mean_ci([int(r["draws"]) for r in rs]),
            "draws_wall": mean_ci([int(r["draws"]) for r in walls]),
            "shapes": dict(shapes),
            "n_wins": len(wins),
        }
    return stats


def _is_target_shape(policy, r):
    if policy == "A":
        return r["shape"] == "seven_pairs"
    return r["shape"] == "standard"


def paired(rows, metric):
    """Per-seed A minus B for a 0/1 metric. Returns (mean, lo, hi, n, a_only, b_only)."""
    by = defaultdict(dict)
    for r in rows:
        by[(int(r["tier"]), int(r["seed"]))][r["policy"]] = r
    out = {}
    tiers = sorted({k[0] for k in by})
    for t in tiers:
        ds, ao, bo = [], 0, 0
        for (tt, s), d in by.items():
            if tt != t or "A" not in d or "B" not in d:
                continue
            a, b = metric(d["A"]), metric(d["B"])
            ds.append(a - b)
            ao += a and not b
            bo += b and not a
        m, lo, hi = mean_ci(ds)
        out[t] = (m, lo, hi, len(ds), ao, bo)
    return out


TIER_NAMES = {1: "Random legal", 2: "Shanten-greedy", 3: "Target-aware"}


def report(path, out_md, meta=None):
    rows = load(path)
    st = summarise(rows)
    gap = paired(rows, lambda r: int(r["outcome"] == "focal_win"))
    gap_dealin = paired(rows, lambda r: int(r["focal_dealin"] == "1"))
    L = []
    L.append("# Results: all pairs (Target A) vs 3-fan minimum (Target B)\n")
    L.append("**Target A uses the DEFAULT definition (seven pairs, 4 fan). "
             "Open item 1 is unconfirmed; every Target A number below carries this flag.**\n")
    if meta:
        L.append("Run: %d paired deals per tier, seeds %d-%d, config hash `%s`, "
                 "code version `%s`, Python %s, %.0f s.\n" % (
                     meta["deals"], meta["seed_start"],
                     meta["seed_start"] + meta["deals"] - 1, meta["config_hash"],
                     meta["code_version"], meta["python"], meta["seconds"]))
    L.append("## Headline: paired difference in P(win), A minus B\n")
    L.append("| Tier | A − B (pp) | 95% CI (pp) | Seeds | A-only wins | B-only wins |")
    L.append("|---|---|---|---|---|---|")
    for t, (m, lo, hi, n, ao, bo) in gap.items():
        L.append("| %d %s | %+.2f | [%+.2f, %+.2f] | %d | %d | %d |" % (
            t, TIER_NAMES[t], 100 * m, 100 * lo, 100 * hi, n, ao, bo))
    L.append("")
    L.append("## Policy comparison\n")
    L.append("| Tier | Policy | P(win) | P(target reached) | P(win \\| target reached) "
             "| Mean fan at win | P(wall game) | P(focal deals in) |")
    L.append("|---|---|---|---|---|---|---|---|")
    for (t, pol), s in st.items():
        L.append("| %d | %s | %s | %s | %s | %s | %s | %s |" % (
            t, pol + (" (default)" if pol == "A" else ""), pct(s["p_win"]),
            pct(s["p_reached"]), pct(s["p_win_given_reached"]),
            num(s["mean_fan"]) if s["n_wins"] > 1 else "n/a",
            pct(s["p_wall"]), pct(s["p_dealin"])))
    L.append("")
    L.append("## Win shapes and supporting figures\n")
    L.append("| Tier | Policy | Wins | Win shapes | P(win on target shape) "
             "| Self-draw share of wins | Mean draws/deal | Mean draws, wall games |")
    L.append("|---|---|---|---|---|---|---|---|")
    for (t, pol), s in st.items():
        sd = s["p_self_draw_win"][0] * s["n"] / s["n_wins"] if s["n_wins"] else float("nan")
        L.append("| %d | %s | %d | %s | %s | %.1f%% | %.1f | %.2f |" % (
            t, pol, s["n_wins"], ", ".join("%s %d" % kv for kv in sorted(s["shapes"].items())),
            pct(s["p_win_target_shape"]), 100 * sd, s["draws_all"][0], s["draws_wall"][0]))
    L.append("")
    L.append("## Paired difference in deal-in rate, A minus B\n")
    L.append("| Tier | A − B (pp) | 95% CI (pp) |")
    L.append("|---|---|---|")
    for t, (m, lo, hi, n, ao, bo) in gap_dealin.items():
        L.append("| %d | %+.2f | [%+.2f, %+.2f] |" % (t, 100 * m, 100 * lo, 100 * hi))
    L.append("")
    L.append("## Bot-tier sensitivity\n")
    signs = {t: (1 if lo > 0 else -1 if hi < 0 else 0) for t, (m, lo, hi, *_r) in gap.items()}
    for t, (m, lo, hi, *_r) in gap.items():
        verdict = {1: "A ahead, CI excludes zero", -1: "B ahead, CI excludes zero",
                   0: "CI includes zero"}[signs[t]]
        L.append("- Tier %d (%s): %+.2f pp, %s." % (t, TIER_NAMES[t], 100 * m, verdict))
    L.append("")
    with open(out_md, "w") as fh:
        fh.write("\n".join(L))
    return st, gap


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("csv")
    ap.add_argument("--out")
    a = ap.parse_args()
    meta_path = os.path.splitext(a.csv)[0] + "_meta.json"
    meta = json.load(open(meta_path)) if os.path.exists(meta_path) else None
    out = a.out or os.path.join(os.path.dirname(a.csv), "summary.md")
    report(a.csv, out, meta)
    print(open(out).read())


if __name__ == "__main__":
    main()
