"""Game-level results for the defence-vs-EV study.

usage: python3 game_analysis.py results/games [--out results/games/summary.md]
"""
import argparse
import csv
import math
import os
from collections import Counter, defaultdict

Z = 1.959964


def mean_ci(xs):
    n = len(xs)
    m = sum(xs) / n
    sd = math.sqrt(sum((x - m) ** 2 for x in xs) / (n - 1))
    return m, m - Z * sd / math.sqrt(n), m + Z * sd / math.sqrt(n), sd


def pct(k, n):
    p = k / n
    h = Z * math.sqrt(p * (1 - p) / n)
    return "%.1f%% [%.1f, %.1f]" % (100 * p, 100 * (p - h), 100 * (p + h))


def quantile(xs, q):
    s = sorted(xs)
    return s[min(len(s) - 1, int(q * len(s)))]


def report(d, out):
    G = list(csv.DictReader(open(os.path.join(d, "games.csv"))))
    H = list(csv.DictReader(open(os.path.join(d, "hands.csv"))))
    arms = {a: [g for g in G if g["arm"] == a] for a in ("DEF", "EV")}
    hands = defaultdict(list)
    for h in H:
        hands[h["arm"]].append(h)
    L = ["# Defensive EV player vs three EV players: full games\n",
         "Full game: East, South, West and North rounds; the dealer keeps the deal on a "
         "dealer win or a wall game. Payouts: half-spicy, full gun, 10-fan limit. "
         "Opponents are EV bots in both arms. The control arm (EV focal) has expected "
         "focal score 0 by symmetry.\n"]

    L.append("## Headline: focal player's score per game\n")
    L.append("| Arm | Games | Mean score per game [95% CI] | SD | Points per hand | "
             "Mean rank (1 = best) | Finished 1st | Finished 4th |")
    L.append("|---|---|---|---|---|---|---|---|")
    for a in ("DEF", "EV"):
        gs = arms[a]
        if not gs:
            continue
        sc = [float(g["focal_score"]) for g in gs]
        m, lo, hi, sd = mean_ci(sc)
        nh = sum(int(g["hands"]) for g in gs)
        rk = [float(g["focal_rank"]) for g in gs]
        L.append("| %s | %d | %+.1f [%+.1f, %+.1f] | %.0f | %+.2f | %.2f | %s | %s |" % (
            "Defensive EV" if a == "DEF" else "EV (control)", len(gs), m, lo, hi, sd,
            sum(sc) / nh, sum(rk) / len(rk),
            pct(sum(1 for r in rk if r == 1.0), len(rk)),
            pct(sum(1 for r in rk if r == 4.0), len(rk))))
    both = {g["game"] for g in arms["EV"]}
    dg = {g["game"]: g for g in arms["DEF"]}
    eg = {g["game"]: g for g in arms["EV"]}
    if both:
        diffs = [float(dg[k]["focal_score"]) - float(eg[k]["focal_score"]) for k in both]
        m, lo, hi, sd = mean_ci(diffs)
        L.append("\nPaired difference on the %d games run in both arms (defensive minus "
                 "control): %+.1f points per game [%+.1f, %+.1f].\n" % (len(diffs), m, lo, hi))

    L.append("## Score distribution per game (focal player)\n")
    L.append("| Arm | 5th pct | 25th | Median | 75th | 95th | Worst | Best |")
    L.append("|---|---|---|---|---|---|---|---|")
    for a in ("DEF", "EV"):
        sc = [float(g["focal_score"]) for g in arms[a]]
        if sc:
            L.append("| %s | %.0f | %.0f | %.0f | %.0f | %.0f | %.0f | %.0f |" % (
                a, quantile(sc, .05), quantile(sc, .25), quantile(sc, .5), quantile(sc, .75),
                quantile(sc, .95), min(sc), max(sc)))
    L.append("")

    L.append("## Where the points come from (per hand, focal player)\n")
    L.append("| Arm | Hands | Hands per game | Win rate | Deal-in rate | Collected on wins | "
             "Paid on deal-ins | Paid on others' self-draws | Ties |")
    L.append("|---|---|---|---|---|---|---|---|---|")
    for a in ("DEF", "EV"):
        hs = hands[a]
        if not hs:
            continue
        n = len(hs)
        won = [h for h in hs if h["winner"] != "" and int(h["winner"]) == int(h["focal"])]
        dealt = [h for h in hs if h["loser"] != "" and int(h["loser"]) == int(h["focal"])]
        sd_paid = [h for h in hs if h["win_type"] in ("self_draw", "flower") and
                   int(h["winner"]) != int(h["focal"])]
        L.append("| %s | %d | %.1f | %.1f%% | %.1f%% | %+.2f | %.2f | %.2f | %.1f%% |" % (
            a, n, n / len(arms[a]), 100 * len(won) / n, 100 * len(dealt) / n,
            sum(int(h["focal_net"]) for h in won) / n,
            -sum(int(h["focal_net"]) for h in dealt) / n,
            -sum(int(h["focal_net"]) for h in sd_paid) / n,
            100 * sum(1 for h in hs if h["outcome"] == "wall") / n))
    L.append("")

    L.append("## Fan of hands the focal player dealt into\n")
    L.append("| Arm | Deal-ins | Mean fan | 6+ fan | 8+ fan | Mean payment |")
    L.append("|---|---|---|---|---|---|")
    for a in ("DEF", "EV"):
        dealt = [h for h in hands[a] if h["loser"] != "" and int(h["loser"]) == int(h["focal"])]
        if dealt:
            f = [int(h["fan"]) for h in dealt]
            L.append("| %s | %d | %.2f | %.1f%% | %.1f%% | %.1f |" % (
                a, len(dealt), sum(f) / len(f), 100 * sum(1 for x in f if x >= 6) / len(f),
                100 * sum(1 for x in f if x >= 8) / len(f),
                -sum(int(h["focal_net"]) for h in dealt) / len(dealt)))
    L.append("")

    dgs = arms["DEF"]
    tr = sum(int(g["focal_triggers"]) for g in dgs)
    wh = sum(int(g["focal_withholds"]) for g in dgs)
    th = sum(int(g["focal_withhold_threat_tile"]) for g in dgs)
    br = sum(int(g["focal_withhold_broke_tenpai"]) for g in dgs)
    nh = sum(int(g["hands"]) for g in dgs)
    L.append("## Defensive activity (focal, defensive arm)\n")
    L.append("- Safety triggers: %d (%.2f per hand); withholds that cost the bot its best "
             "line: %d (%.2f per hand)" % (tr, tr / nh, wh, wh / nh))
    if wh:
        L.append("- Withheld tile was a threat's winning tile at that moment: %d (%.1f%%)" %
                 (th, 100 * th / wh))
        L.append("- Withholds that broke the bot's own tenpai: %d (%.1f%%)" % (br, 100 * br / wh))
    L.append("")
    with open(out, "w") as fh:
        fh.write("\n".join(L))
    return out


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
