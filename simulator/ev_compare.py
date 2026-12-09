"""Compare the all-EV table with the win-maximising baseline on the same seeds.

usage: python3 ev_compare.py results/table results/ev/run_a [--out results/ev/comparison.md]
"""
import argparse
import csv
import math
import os
from collections import Counter

import yaml_lite
from analysis import wilson
from payouts import settle

ROOT = os.path.dirname(os.path.abspath(__file__))
HIGH = {"full_flush", "jade_dragon", "thirteen_orphans", "dragons_winds"}


def load(d):
    r = {x["seed"]: x for x in csv.DictReader(open(os.path.join(d, "rounds.csv")))}
    p = list(csv.DictReader(open(os.path.join(d, "players.csv"))))
    return r, p


def paired(a, b, f):
    d = [f(a[s]) - f(b[s]) for s in a if s in b]
    m = sum(d) / len(d)
    sd = math.sqrt(sum((x - m) ** 2 for x in d) / (len(d) - 1))
    h = 1.96 * sd / math.sqrt(len(d))
    return m, m - h, m + h


def stats(R, P, cfg):
    rs = list(R.values())
    n = len(rs)
    w = [x for x in rs if x["outcome"] == "win"]
    pts = []
    for x in w:
        net = settle("win", int(x["winner"]), x["loser"] if x["loser"] != "" else None,
                     int(x["fan"]), x["win_type"] in ("self_draw", "flower"), cfg)
        pts.append(net[int(x["winner"])])
    oc = {x["seed"]: x["outcome"] for x in rs}
    nonw = [p for p in P if p["result"] != "win" and oc[p["seed"]] == "win"]
    tiep = [p for p in P if oc[p["seed"]] == "wall"]
    fans = [int(x["fan"]) for x in w]
    live = sorted(int(x["live_left"]) for x in w)
    starts = [p for p in P if p["target_at_deal"] in HIGH]
    return {
        "n": n, "wins": len(w), "ties": n - len(w),
        "labels": Counter(x["label"] for x in w), "combos": Counter(x["combo"] for x in w),
        "fan_mean": sum(fans) / len(fans), "fan": Counter(min(f, 10) for f in fans),
        "pts_mean": sum(pts) / len(pts), "pts": pts,
        "self_draw": sum(1 for x in w if x["win_type"] == "self_draw") / len(w),
        "live_mean": sum(live) / len(live), "live_median": live[len(live) // 2],
        "nonw_tenpai": sum(int(p["tenpai"]) for p in nonw) / len(nonw),
        "nonw_dist": sum(int(p["distance"]) for p in nonw) / len(nonw),
        "tie_legal": sum(int(p["legal_tenpai"]) for p in tiep) / max(1, len(tiep)),
        "changed": sum(1 for x in w if x["winner_target_at_deal"] != x["winner_target_end"])
        / len(w),
        "switches": sum(int(x["winner_switches"]) for x in w) / len(w),
        "deal": Counter(p["target_at_deal"] for p in P),
        "high_starts": len(starts),
        "claims": sum(int(x["claims"]) for x in rs) / n if "claims" in rs[0] else float("nan"),
        "ups": sum(int(p["upgrades"]) for p in P if p.get("upgrades") not in (None, "")),
        "downs": sum(int(p["downgrades"]) for p in P if p.get("downgrades") not in (None, "")),
        "players": len(P),
    }


def report(base_dir, ev_dir, out):
    cfg = yaml_lite.load(os.path.join(ROOT, "config.yaml"))
    BR, BP = load(base_dir)
    ER, EP = load(ev_dir)
    b, e = stats(BR, BP, cfg), stats(ER, EP, cfg)
    L = ["# EV-maximising bots vs win-maximising bots (same 10,000 walls)\n"]
    tie = paired(ER, BR, lambda x: int(x["outcome"] == "wall"))
    L.append("| | Win-maximising | EV-maximising | Change |")
    L.append("|---|---|---|---|")
    L.append("| Ties | %.1f%% | %.1f%% | %+.1f pp [%+.1f, %+.1f] |" % (
        100 * b["ties"] / b["n"], 100 * e["ties"] / e["n"], 100 * tie[0], 100 * tie[1],
        100 * tie[2]))
    L.append("| Win rate per seat | %.1f%% | %.1f%% | |" % (
        100 * b["wins"] / b["n"] / 4, 100 * e["wins"] / e["n"] / 4))
    L.append("| Mean fan at win | %.2f | %.2f | |" % (b["fan_mean"], e["fan_mean"]))
    L.append("| Points collected per win | %.1f | %.1f | %+.0f%% |" % (
        b["pts_mean"], e["pts_mean"], 100 * (e["pts_mean"] / b["pts_mean"] - 1)))
    L.append("| Self-draw share of wins | %.0f%% | %.0f%% | |" % (
        100 * b["self_draw"], 100 * e["self_draw"]))
    L.append("| Live tiles left at win (mean / median) | %.1f / %d | %.1f / %d | |" % (
        b["live_mean"], b["live_median"], e["live_mean"], e["live_median"]))
    L.append("| Claims per hand | %.2f | %.2f | |" % (b["claims"], e["claims"]))
    L.append("| Non-winners tenpai when someone wins | %.1f%% | %.1f%% | |" % (
        100 * b["nonw_tenpai"], 100 * e["nonw_tenpai"]))
    L.append("| Players in legal tenpai at a tie | %.1f%% | %.1f%% | |" % (
        100 * b["tie_legal"], 100 * e["tie_legal"]))
    L.append("| Winners who changed target | %.0f%% | %.0f%% | |" % (
        100 * b["changed"], 100 * e["changed"]))
    L.append("| Target switches per winner | %.2f | %.2f | |" % (b["switches"], e["switches"]))
    L.append("| Starts on a >4-fan target (of 40,000) | %d | %d | |" % (
        b["high_starts"], e["high_starts"]))
    L.append("")
    L.append("## Winning hands by main label\n")
    L.append("| Hand | Win-max wins | Share | EV wins | Share | Change in share (pp) |")
    L.append("|---|---|---|---|---|---|")
    keys = sorted(set(b["labels"]) | set(e["labels"]),
                  key=lambda k: -(e["labels"].get(k, 0) + b["labels"].get(k, 0)))
    for k in keys:
        bv, ev = b["labels"].get(k, 0), e["labels"].get(k, 0)
        L.append("| %s | %d | %.1f%% | %d | %.1f%% | %+.1f |" % (
            k, bv, 100 * bv / b["wins"], ev, 100 * ev / e["wins"],
            100 * (ev / e["wins"] - bv / b["wins"])))
    L.append("")
    L.append("## Fan at win (share of wins)\n")
    L.append("| Fan | " + " | ".join(str(f) if f < 10 else "10+" for f in range(3, 11)) + " |")
    L.append("|---|" + "---|" * 8)
    for name, s in (("Win-max", b), ("EV", e)):
        L.append("| %s | " % name + " | ".join("%.1f%%" % (100 * s["fan"].get(f, 0) / s["wins"])
                                                for f in range(3, 11)) + " |")
    L.append("")
    L.append("## Top combinations (EV run)\n")
    L.append("| Combination | EV share | Win-max share |")
    L.append("|---|---|---|")
    for k, v in e["combos"].most_common(12):
        L.append("| %s | %.1f%% | %.1f%% |" % (k, 100 * v / e["wins"],
                                             100 * b["combos"].get(k, 0) / b["wins"]))
    L.append("")
    L.append("## Target at the first discard (share of player-hands)\n")
    L.append("| Target family | Win-max | EV |")
    L.append("|---|---|---|")
    for k in sorted(set(b["deal"]) | set(e["deal"]), key=lambda k: -e["deal"].get(k, 0)):
        L.append("| %s | %.1f%% | %.1f%% |" % (k, 100 * b["deal"].get(k, 0) / b["players"],
                                               100 * e["deal"].get(k, 0) / e["players"]))
    L.append("\nEV run target changes classed by prior value: %d upgrades, %d downgrades.\n" % (
        e["ups"], e["downs"]))
    est = os.path.join(ev_dir, "estimates.csv")
    if os.path.exists(est):
        rows = list(csv.DictReader(open(est)))
        L.append("## EV bot estimate checks (out of sample)\n")
        L.append("| Win-chance estimate | Decisions | Mean estimate | Observed |")
        L.append("|---|---|---|---|")
        lo = 0.0
        for up in (0.05, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.8, 1.0):
            sel = [x for x in rows if lo < float(x["calibrated"]) <= up or
                   (lo == 0 and float(x["calibrated"]) == 0)]
            if sel:
                L.append("| (%.2f, %.2f] | %d | %.3f | %.3f |" % (
                    lo, up, len(sel), sum(float(x["calibrated"]) for x in sel) / len(sel),
                    sum(int(x["won"]) for x in sel) / len(sel)))
            lo = up
        won = [x for x in rows if x["won"] == "1"]
        pv = sum(float(x["v_pred"]) for x in won) / len(won)
        rv = sum(float(x["points_won"]) for x in won) / len(won)
        L.append("\nPayout estimate on decisions in hands the bot went on to win: predicted "
                 "%.1f, realised %.1f (%+.1f%%).\n" % (pv, rv, 100 * (pv / rv - 1)))
    with open(out, "w") as fh:
        fh.write("\n".join(L))
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("base")
    ap.add_argument("ev")
    ap.add_argument("--out")
    a = ap.parse_args()
    out = a.out or os.path.join(a.ev, "comparison.md")
    report(a.base, a.ev, out)
    print(open(out).read())


if __name__ == "__main__":
    main()
