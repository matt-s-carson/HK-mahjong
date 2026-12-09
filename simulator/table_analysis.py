"""Summaries for the four-adaptive-bot table.

usage: python3 table_analysis.py results/table [--out results/table/summary.md]

Reports: winning hand distribution (main label and full combination), fan at
win, win type, wall games (no winner), tiles left in the wall at each win,
other players' distance from winning at the end of each round, target
switching, and safety-rule activity. 95% CIs (Wilson for proportions).
"""
import argparse
import csv
import json
import os
from collections import Counter

from analysis import wilson, mean_ci, pct


def load(path):
    with open(path, newline="") as fh:
        return list(csv.DictReader(fh))


def hist(values, edges):
    out = Counter()
    for v in values:
        for lo, hi in edges:
            if lo <= v <= hi:
                out["%d-%d" % (lo, hi)] += 1
                break
    return out


def report(d, out_md):
    rounds = load(os.path.join(d, "rounds.csv"))
    players = load(os.path.join(d, "players.csv"))
    meta = json.load(open(os.path.join(d, "meta.json")))
    n = len(rounds)
    wins = [r for r in rounds if r["outcome"] == "win"]
    walls = [r for r in rounds if r["outcome"] == "wall"]
    nw = len(wins)
    L = ["# Adaptive table: winning hand distribution\n",
         "%d rounds, seeds %d-%d, code `%s`, %.0f s. All four seats run the adaptive bot. "
         "Seven pairs is on the menu (default 'all pairs' definition).\n" % (
             n, meta["seed_start"], meta["seed_start"] + n - 1, meta["code_version"],
             meta["seconds"])]

    L.append("## Outcomes\n")
    L.append("| | Count | Share of rounds |")
    L.append("|---|---|---|")
    L.append("| Won | %d | %s |" % (nw, pct(wilson(nw, n))))
    L.append("| Wall game (no winner) | %d | %s |" % (len(walls), pct(wilson(len(walls), n))))
    L.append("")

    L.append("## Winning hands by main label\n")
    L.append("| Hand | Wins | Share of wins | Mean fan |")
    L.append("|---|---|---|---|")
    lab = Counter(r["label"] for r in wins)
    for k, v in lab.most_common():
        fans = [int(r["fan"]) for r in wins if r["label"] == k]
        L.append("| %s | %d | %s | %.2f |" % (k, v, pct(wilson(v, nw)), sum(fans) / len(fans)))
    L.append("")
    L.append("## Top 15 full combinations\n")
    L.append("| Combination | Wins | Share of wins |")
    L.append("|---|---|---|")
    for k, v in Counter(r["combo"] for r in wins).most_common(15):
        L.append("| %s | %d | %.1f%% |" % (k, v, 100 * v / nw))
    L.append("")

    L.append("## Fan at win and win type\n")
    fc = Counter(int(r["fan"]) for r in wins)
    L.append("| Fan | " + " | ".join(str(f) for f in sorted(fc)) + " |")
    L.append("|---|" + "---|" * len(fc))
    L.append("| Share | " + " | ".join("%.1f%%" % (100 * fc[f] / nw) for f in sorted(fc)) + " |")
    L.append("")
    for k, v in Counter(r["win_type"] for r in wins).most_common():
        L.append("- %s: %d (%.1f%%)" % (k, v, 100 * v / nw))
    L.append("")

    L.append("## Tiles left in the wall at each win\n")
    live = [int(r["live_left"]) for r in wins]
    m, lo, hi = mean_ci(live)
    s = sorted(live)
    L.append("Live tiles left (excluding the 14-tile reserve): mean %.1f [%.1f, %.1f], "
             "median %d, 0 = won on the last tile.\n" % (m, lo, hi, s[len(s) // 2]))
    edges = [(70, 78), (60, 69), (50, 59), (40, 49), (30, 39), (20, 29), (10, 19), (0, 9)]
    h = hist(live, edges)
    L.append("| Live tiles left | " + " | ".join("%d-%d" % e for e in edges) + " |")
    L.append("|---|" + "---|" * len(edges))
    L.append("| Share of wins | " + " | ".join("%.1f%%" % (100 * h["%d-%d" % e] / nw)
                                              for e in edges) + " |")
    L.append("")
    L.append("| Hand | Mean live tiles left at win |")
    L.append("|---|---|")
    for k, _ in lab.most_common(8):
        xs = [int(r["live_left"]) for r in wins if r["label"] == k]
        L.append("| %s | %.1f |" % (k, sum(xs) / len(xs)))
    L.append("")

    L.append("## Other players' distance from winning at round end\n")
    L.append("Distance = shanten (0 = one tile from a complete hand). Plan distance "
             "counts only hands that reach 3 fan. Legal tenpai = waiting on at least one "
             "live tile that gives a legal win.\n")
    oc = {r["seed"]: r["outcome"] for r in rounds}
    for title, sel in (("Rounds with a winner (the three non-winners)",
                        [p for p in players if p["result"] != "win" and oc[p["seed"]] == "win"]),
                       ("Wall games (all four players)",
                        [p for p in players if oc[p["seed"]] == "wall"])):
        if not sel:
            continue
        dc = Counter(min(int(p["distance"]), 4) for p in sel)
        L.append("**%s** (%d player-rounds)\n" % (title, len(sel)))
        L.append("| Distance | 0 (tenpai) | 1 | 2 | 3 | 4+ |")
        L.append("|---|---|---|---|---|---|")
        L.append("| Share | " + " | ".join("%.1f%%" % (100 * dc[i] / len(sel))
                                         for i in range(5)) + " |")
        lt = sum(int(p["legal_tenpai"]) for p in sel)
        L.append("\nLegal tenpai: %s. Mean distance %.2f.\n" % (
            pct(wilson(lt, len(sel))), sum(int(p["distance"]) for p in sel) / len(sel)))
    dealt = [p for p in players if p["result"] == "dealt_in"]
    if dealt:
        dc = Counter(min(int(p["distance"]), 4) for p in dealt)
        L.append("Players who dealt in: tenpai %.1f%%, mean distance %.2f.\n" % (
            100 * dc[0] / len(dealt), sum(int(p["distance"]) for p in dealt) / len(dealt)))

    L.append("## Target switching\n")
    changed = sum(1 for r in wins if r["winner_target_at_deal"] != r["winner_target_end"])
    L.append("- Winners whose target family at the win differs from the deal: %s" %
             pct(wilson(changed, nw)))
    sw = [int(r["winner_switches"]) for r in wins]
    L.append("- Mean target switches per winner: %.2f" % (sum(sw) / nw))
    L.append("- Mean switches per player-round (all players): %.2f\n" % (
        sum(int(p["switches"]) for p in players) / len(players)))
    L.append("| Target at deal → at win (winners) | Wins |")
    L.append("|---|---|")
    for (a, b), v in Counter((r["winner_target_at_deal"], r["winner_target_end"])
                             for r in wins).most_common(12):
        L.append("| %s → %s | %d |" % (a, b, v))
    L.append("")

    est_path = os.path.join(d, "estimates.csv")
    if os.path.exists(est_path):
        ev = load(est_path)
        L.append("## Estimator check (out of sample)\n")
        L.append("Each discard decision's corrected win estimate against whether that "
                 "bot won the round. The table was fitted on separate pilot seeds.\n")
        L.append("| Estimate | Decisions | Mean estimate | Observed win rate |")
        L.append("|---|---|---|---|")
        lo = 0.0
        for up in (0.02, 0.05, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.8, 1.0):
            sel = [e for e in ev if lo < float(e["calibrated"]) <= up or
                   (lo == 0.0 and float(e["calibrated"]) == 0.0)]
            if sel:
                L.append("| (%.2f, %.2f] | %d | %.3f | %.3f |" % (
                    lo, up, len(sel), sum(float(e["calibrated"]) for e in sel) / len(sel),
                    sum(int(e["won"]) for e in sel) / len(sel)))
            lo = up
        brier = sum((float(e["calibrated"]) - int(e["won"])) ** 2 for e in ev) / len(ev)
        L.append("\nBrier score %.4f over %d decisions.\n" % (brier, len(ev)))

    L.append("## Safety rule\n")
    trig = sum(int(r["safety_triggers"]) for r in rounds)
    sac = sum(int(r["sacrifices"]) for r in rounds)
    L.append("- Rounds with at least one trigger: %.1f%%" % (
        100 * sum(1 for r in rounds if int(r["safety_triggers"])) / n))
    L.append("- Triggers: %d; discards where the bot gave up its best line: %d\n" % (trig, sac))
    with open(out_md, "w") as fh:
        fh.write("\n".join(L))
    return out_md


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("dir")
    ap.add_argument("--out")
    a = ap.parse_args()
    out = a.out or os.path.join(a.dir, "summary.md")
    report(a.dir, out)
    print(open(out).read())


if __name__ == "__main__":
    main()
