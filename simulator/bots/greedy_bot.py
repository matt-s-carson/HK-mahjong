"""Tier 2: shanten-greedy. Discards the tile that minimises shanten for its
shape metric, breaking ties by ukeire (unseen tiles that improve the hand),
then at random. Calls only when the call reduces shanten.

metric 'std' = standard four-sets-and-pair shanten (fan-blind).
metric '7p'  = seven-pairs shanten (never calls or kongs)."""
from hand import shanten_std, shanten_seven_pairs, ukeire, INF


class GreedyBot:
    tier = 2

    def __init__(self, rng, metric="std"):
        self.rng = rng
        self.metric = metric

    def _fn(self, k):
        if self.metric == "7p":
            return lambda c: shanten_seven_pairs(c, k)
        return lambda c: shanten_std(c, k)

    def _best_after_discard(self, c, fn):
        best = INF
        for d in range(34):
            if c[d]:
                c[d] -= 1
                s = fn(c)
                c[d] += 1
                if s < best:
                    best = s
        return best

    def decide_discard(self, state, seat):
        p = state.players[seat]
        c = p.counts
        fn = self._fn(len(p.melds))
        scored = []
        for d in range(34):
            if c[d]:
                c[d] -= 1
                scored.append((fn(c), d))
                c[d] += 1
        best = min(s for s, _ in scored)
        cands = [d for s, d in scored if s == best]
        if len(cands) > 1:
            unseen = state.unseen(seat)
            uk = []
            for d in cands:
                c[d] -= 1
                uk.append(ukeire(c, len(p.melds), fn, unseen, best))
                c[d] += 1
            top = max(uk)
            cands = [d for d, u in zip(cands, uk) if u == top]
        return cands[0] if len(cands) == 1 else self.rng.choice(cands)

    def decide_call(self, state, seat, discard, options):
        if self.metric == "7p":
            return None
        p = state.players[seat]
        c = p.counts
        k = len(p.melds)
        cur = shanten_std(c, k)
        fn1 = self._fn(k + 1)
        if "kong" in options:
            c[discard] -= 3
            s = fn1(c)
            c[discard] += 3
            if s <= cur:
                return "kong"
        best, choice = cur, None
        for opt in options:
            if opt == "kong":
                continue
            if opt == "pung":
                take = [discard, discard]
            else:
                low = opt[1]
                take = [x for x in range(low, low + 3) if x != discard]
            for x in take:
                c[x] -= 1
            s = self._best_after_discard(c, fn1)
            for x in take:
                c[x] += 1
            if s < best:
                best, choice = s, opt
        return choice

    def decide_kong(self, state, seat, options):
        if self.metric == "7p":
            return None
        p = state.players[seat]
        c = p.counts
        k = len(p.melds)
        cur = self._best_after_discard(c, self._fn(k))
        for (kind, t) in options:
            if kind == "concealed":
                c[t] -= 4
                s = shanten_std(c, k + 1)
                c[t] += 4
            else:
                c[t] -= 1
                s = shanten_std(c, k)
                c[t] += 1
            if s <= cur:
                return (kind, t)
        return None

    def decide_win(self, state, seat, score):
        return True
