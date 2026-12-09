"""Tier 1: random legal play. Discards a random tile; wins whenever legal.
Never calls or declares kongs. Target A variant only avoids breaking pairs
(the smallest possible nod to the target, so tier 1 stays a floor)."""


class RandomBot:
    tier = 1

    def __init__(self, rng, target=None):
        self.rng = rng
        self.target = target

    def decide_discard(self, state, seat):
        c = state.players[seat].counts
        tiles = [k for k in range(34) for _ in range(c[k])]
        if self.target == "A":
            pool = [k for k in tiles if c[k] != 2]
            if pool:
                tiles = pool
        return self.rng.choice(tiles)

    def decide_call(self, state, seat, discard, options):
        return None

    def decide_kong(self, state, seat, options):
        return None

    def decide_win(self, state, seat, score):
        return True
