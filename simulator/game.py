"""One-hand state machine: deal, draw, discard, calls, kongs, flowers,
wall exhaustion, win declaration. Seat 0 is the dealer (East)."""
from hand import shanten, waits as compute_waits, INF
from scoring import Ctx, score, flower_win, is_legal_win
from tiles import Wall, is_flower, N_KINDS


class IllegalAction(Exception):
    pass


class Player:
    __slots__ = ("seat", "counts", "melds", "flowers", "discards", "bot",
                 "waits", "drew_once")

    def __init__(self, seat, bot):
        self.seat = seat
        self.counts = [0] * N_KINDS
        self.melds = []
        self.flowers = []
        self.discards = []
        self.bot = bot
        self.waits = ()
        self.drew_once = False

    def n_tiles(self):
        return sum(self.counts)


class Result:
    __slots__ = ("outcome", "winner", "loser", "score", "self_draw", "draws",
                 "turns", "win_tile")

    def __init__(self, outcome, winner=None, loser=None, score=None,
                 self_draw=False, draws=0, turns=0, win_tile=None):
        self.outcome = outcome
        self.winner = winner
        self.loser = loser
        self.score = score
        self.self_draw = self_draw
        self.draws = draws
        self.turns = turns
        self.win_tile = win_tile


class Game:
    def __init__(self, wall_tiles, bots, cfg, prevailing_wind=0, observer=None,
                 check_invariants=False):
        self.cfg = cfg
        self.wall = Wall(list(wall_tiles), cfg["wall"]["dead_wall_reserve"])
        self.players = [Player(s, bots[s]) for s in range(4)]
        self.prevailing = 27 + prevailing_wind
        self.visible = [0] * N_KINDS
        self.dealer = 0
        self.turn = 0
        self.turns = 0
        self.any_call = False
        self.dealer_discards = 0
        self.last_draw_taken = False
        self.observer = observer
        self.check_invariants = check_invariants
        self.seven_pairs = cfg["house_rules"]["seven_pairs"].get("enabled", True)
        self.chow_left_only = cfg["calls"].get("chow_from_left_only", True)

    # ------------------------------------------------------------------ views
    def unseen(self, seat):
        c = self.players[seat].counts
        v = self.visible
        return [4 - v[k] - c[k] for k in range(N_KINDS)]

    def remaining(self):
        return self.wall.remaining()

    # -------------------------------------------------------------- helpers
    def _refresh_waits(self, p):
        k = len(p.melds)
        if shanten(p.counts, k) == 0:
            p.waits = frozenset(compute_waits(p.counts, k, self.seven_pairs))
        else:
            p.waits = frozenset()

    def _ctx(self, p, tile, self_draw, kong_chain=0, robbing=False, last=False,
             earthly=False):
        first = self_draw and kong_chain == 0 and not self.any_call
        heavenly = first and p.seat == self.dealer and not p.drew_once
        human = first and p.seat != self.dealer and not p.drew_once
        return Ctx(tile, self_draw=self_draw, seat=p.seat, prevailing=self.prevailing,
                   flowers=p.flowers, last_tile=last, kong_chain=kong_chain,
                   robbing_kong=robbing, heavenly=heavenly, earthly=earthly,
                   human=human)

    def _score_with(self, p, tile, ctx):
        p.counts[tile] += 1
        s = score(p.counts, p.melds, ctx, self.cfg)
        p.counts[tile] -= 1
        return s

    def check_declaration(self, seat, tile, self_draw):
        """Engine-side legality check for a declared win (used by tests)."""
        p = self.players[seat]
        s = self._score_with(p, tile, self._ctx(p, tile, self_draw))
        return is_legal_win(s, self.cfg)

    def conservation(self):
        total = self.wall.remaining()
        for p in self.players:
            total += sum(p.counts) + len(p.flowers) + len(p.discards)
            for (t, k, _) in p.melds:
                total += 4 if t == "kong" else 3
        return total

    def _assert(self):
        if self.conservation() != 144:
            raise AssertionError("tile conservation broken: %d" % self.conservation())

    def _win(self, winner, loser, s, self_draw, tile):
        return Result("win", winner, loser, s, self_draw, self.wall.draws,
                      self.turns, tile)

    def _wall_game(self):
        return Result("wall", draws=self.wall.draws, turns=self.turns)

    # --------------------------------------------------------------- flowers
    def _take_flowers(self, p, tile):
        """Set aside flowers, drawing replacements from the back. Returns
        (tile, flower_result)."""
        while is_flower(tile):
            p.flowers.append(tile)
            if len(p.flowers) >= 7:
                return tile, self._win(p.seat, None, flower_win(len(p.flowers), self.cfg),
                                       True, tile)
            if self.wall.remaining() == 0:
                return None, self._wall_game()
            tile = self.wall.draw_back()
        return tile, None

    # ------------------------------------------------------------------ deal
    def deal(self):
        n = self.cfg["wall"]["hand_size"]
        for _ in range(n):
            for p in self.players:
                t = self.wall.deal()
                if is_flower(t):
                    p.flowers.append(t)
                else:
                    p.counts[t] += 1
        for p in self.players:
            while sum(p.counts) < n:
                t = self.wall.draw_back()
                if is_flower(t):
                    p.flowers.append(t)
                else:
                    p.counts[t] += 1
            self._refresh_waits(p)
        for p in self.players:
            if len(p.flowers) >= 7:
                return self._win(p.seat, None, flower_win(len(p.flowers), self.cfg),
                                 True, None)
        return None

    # ------------------------------------------------------------- the turn
    def _after_tile(self, p, tile, kong_chain):
        """Player p has just added `tile` (draw or replacement). Handles the
        self-draw win check and self-kongs. Returns a Result or None."""
        last = not self.wall.can_draw()
        if tile in p.waits:
            ctx = self._ctx(p, tile, True, kong_chain, last=last)
            s = score(p.counts, p.melds, ctx, self.cfg)
            if is_legal_win(s, self.cfg) and p.bot.decide_win(self, p.seat, s):
                return self._win(p.seat, None, s, True, tile)
        p.drew_once = True
        while True:
            opts = []
            for k in range(N_KINDS):
                if p.counts[k] == 4:
                    opts.append(("concealed", k))
            for (t, k, _) in p.melds:
                if t == "pung" and p.counts[k] >= 1:
                    opts.append(("added", k))
            if not opts or self.wall.remaining() == 0:
                return None
            choice = p.bot.decide_kong(self, p.seat, opts)
            if not choice:
                return None
            if choice not in opts:
                raise IllegalAction("kong %r not in %r" % (choice, opts))
            kind, k = choice
            if kind == "added":
                # robbing the kong
                for o in self._others(p.seat):
                    q = self.players[o]
                    if k in q.waits:
                        ctx = self._ctx(q, k, False, robbing=True)
                        s = self._score_with(q, k, ctx)
                        if is_legal_win(s, self.cfg) and q.bot.decide_win(self, o, s):
                            # the robbed tile goes out like a discard, so all 144 stay accounted for
                            p.counts[k] -= 1
                            p.discards.append(k)
                            return self._win(o, p.seat, s, False, k)
                p.counts[k] -= 1
                idx = p.melds.index(("pung", k, False))
                p.melds[idx] = ("kong", k, False)
                self.visible[k] += 1
            else:
                p.counts[k] -= 4
                p.melds.append(("kong", k, True))
                self.visible[k] += 4
            self.any_call = True
            self._refresh_waits(p)
            kong_chain += 1
            t = self.wall.draw_back()
            t, fr = self._take_flowers(p, t)
            if fr:
                return fr
            p.counts[t] += 1
            last = not self.wall.can_draw()
            if t in p.waits:
                ctx = self._ctx(p, t, True, kong_chain, last=last)
                s = score(p.counts, p.melds, ctx, self.cfg)
                if is_legal_win(s, self.cfg) and p.bot.decide_win(self, p.seat, s):
                    return self._win(p.seat, None, s, True, t)

    def _others(self, seat):
        return ((seat + 1) % 4, (seat + 2) % 4, (seat + 3) % 4)

    def _discard(self, p):
        d = p.bot.decide_discard(self, p.seat)
        if not (0 <= d < N_KINDS) or p.counts[d] <= 0:
            raise IllegalAction("seat %d discarded %r not in hand" % (p.seat, d))
        p.counts[d] -= 1
        p.discards.append(d)
        self.visible[d] += 1
        self._refresh_waits(p)
        if p.seat == self.dealer:
            self.dealer_discards += 1
        if self.observer:
            self.observer(self, p.seat)
        return d

    def _claims(self, seat, d, last):
        """Resolve claims on discard d. Returns (Result|None, claim|None)."""
        earthly = (seat == self.dealer and self.dealer_discards == 1
                   and not self.any_call)
        for o in self._others(seat):
            q = self.players[o]
            if d in q.waits:
                ctx = self._ctx(q, d, False, last=last, earthly=earthly)
                s = self._score_with(q, d, ctx)
                if is_legal_win(s, self.cfg) and q.bot.decide_win(self, o, s):
                    return self._win(o, seat, s, False, d), None
        for o in self._others(seat):
            q = self.players[o]
            if q.counts[d] >= 2:
                opts = ["pung"] + (["kong"] if q.counts[d] >= 3 else [])
                ch = q.bot.decide_call(self, o, d, opts)
                if ch:
                    if ch not in opts:
                        raise IllegalAction("call %r not in %r" % (ch, opts))
                    return None, (o, ch, d)
        left = (seat + 1) % 4
        cands = [left] if self.chow_left_only else list(self._others(seat))
        if d < 27:
            for o in cands:
                q = self.players[o]
                c = q.counts
                r = d % 9
                opts = []
                for low in (d - 2, d - 1, d):
                    lr = r - (d - low)
                    if 0 <= lr <= 6:
                        need = [low + i for i in range(3) if low + i != d]
                        if all(c[x] > 0 for x in need):
                            opts.append(("chow", low))
                if opts:
                    ch = q.bot.decide_call(self, o, d, opts)
                    if ch:
                        if ch not in opts:
                            raise IllegalAction("chow %r not in %r" % (ch, opts))
                        return None, (o, ch, d)
        return None, None

    def play(self):
        r = self.deal()
        if r:
            return r
        need_draw = True
        pending_kong = False
        while True:
            p = self.players[self.turn]
            self.turns += 1
            if need_draw or pending_kong:
                if pending_kong:
                    t = self.wall.draw_back()
                    kc = 1
                else:
                    if not self.wall.can_draw():
                        return self._wall_game()
                    t = self.wall.draw()
                    kc = 0
                    if not self.wall.can_draw():
                        self.last_draw_taken = True
                t, fr = self._take_flowers(p, t)
                if fr:
                    return fr
                p.counts[t] += 1
                r = self._after_tile(p, t, kc)
                if r:
                    return r
            pending_kong = False
            if self.check_invariants:
                self._assert()
            d = self._discard(p)
            last = self.last_draw_taken
            r, claim = self._claims(p.seat, d, last)
            self.last_draw_taken = False
            if r:
                return r
            if claim:
                o, ch, d = claim
                q = self.players[o]
                p.discards.pop()
                self.any_call = True
                if ch == "pung":
                    q.counts[d] -= 2
                    q.melds.append(("pung", d, False))
                    self.visible[d] += 2
                    need_draw = False
                elif ch == "kong":
                    q.counts[d] -= 3
                    q.melds.append(("kong", d, False))
                    self.visible[d] += 3
                    need_draw = False
                    pending_kong = True
                    if self.wall.remaining() == 0:
                        return self._wall_game()
                else:
                    low = ch[1]
                    for x in range(low, low + 3):
                        if x != d:
                            q.counts[x] -= 1
                            self.visible[x] += 1
                    q.melds.append(("chow", low, False))
                    need_draw = False
                self._refresh_waits(q)
                self.turn = o
            else:
                self.turn = (self.turn + 1) % 4
                need_draw = True


def play_hand(wall_tiles, bots, cfg, **kw):
    return Game(wall_tiles, bots, cfg, **kw).play()
