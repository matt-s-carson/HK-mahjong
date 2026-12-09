"""Points settlement: half-spicy table with a payout fan cap.

Two schemes, chosen by config `payout_scheme`:

- ``half_gun`` (current, decided 2026-12-03): on a discard win the discarder
  pays 2 x base and each of the other two players pays 1 x base.
- ``full_gun`` (earlier runs; the default when the key is missing): the
  discarder pays 4 x base alone.

Either way the winner collects 4 x base on a discard win. Self-draw (and
flower instant win): each other player pays `self_draw_pay` x base (config;
2 when the key is missing). The user set it to 1 on 2026-12-08: self-draw
already scores +1 fan, so doubling the payment too counted it twice. Robbing a kong is paid
like a discard, with the kong declarer as the discarder (the engine records
them as the loser). Wall game: no payments. Every hand sums to zero. Base
points come from config `points_at_fan_limit_10`; fan above `payout_fan_cap`
(default 10) pays the cap.
"""

SCHEMES = ("half_gun", "full_gun")


def scheme(cfg):
    s = cfg.get("payout_scheme", "full_gun") or "full_gun"
    if s not in SCHEMES:
        raise ValueError("unknown payout_scheme %r (use %s)" % (s, " or ".join(SCHEMES)))
    return s


def self_draw_pay(cfg):
    """What each other player pays on a self-draw, in multiples of base."""
    m = cfg.get("self_draw_pay", 2)
    return 2 if m is None else m


def winner_take(self_draw, cfg):
    """What the winner collects, in multiples of base: 4 on a discard win
    (either scheme), 3 x self_draw_pay on a self-draw."""
    return 3 * self_draw_pay(cfg) if self_draw else 4


def base_points(fan, cfg):
    table = cfg["points_at_fan_limit_10"]
    cap = cfg.get("payout_fan_cap", 10) or 10
    f = min(int(fan), cap)
    if f < min(table):
        return 0
    return table[f]


def settle(outcome, winner, loser, fan, self_draw, cfg):
    """Net points per seat [s0, s1, s2, s3]."""
    net = [0, 0, 0, 0]
    if outcome != "win":
        return net
    b = base_points(fan, cfg)
    if self_draw or loser is None or loser == "":
        m = self_draw_pay(cfg)
        for s in range(4):
            if s != winner:
                net[s] -= m * b
                net[winner] += m * b
    elif scheme(cfg) == "half_gun":
        loser = int(loser)
        for s in range(4):
            if s != winner:
                pay = 2 * b if s == loser else b
                net[s] -= pay
                net[winner] += pay
    else:
        net[int(loser)] -= 4 * b
        net[winner] += 4 * b
    return net


def settle_result(r, cfg):
    if r.outcome != "win":
        return [0, 0, 0, 0]
    return settle("win", r.winner, r.loser, r.score.fan, r.self_draw or r.loser is None, cfg)
