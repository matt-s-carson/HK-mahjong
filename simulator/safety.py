"""Light safety rule: read each opponent's public information (exposed sets
and discards) for signs of a high-fan hand, and list the tiles that would
feed it. Only a read at or above `high_fan_threshold` from an opponent who
looks close to winning triggers withholding.

Reads (public information only):
  - dragons: 2 dragon pungs exposed -> up to great three dragons (8); the
             missing dragon is dangerous (a pair of it gives 5, a pung 8)
  - winds:   3 wind pungs exposed -> up to great four winds (13); the
             missing wind is dangerous (a pair gives 6)
  - flush (exposed): 2+ sets, all number sets from one suit, at most one
             discard from that suit -> half flush (3); full flush (7) needs 3+
             sets, no honour sets and 3+ honours discarded. Tiles of that suit
             the opponent has not discarded are dangerous.
  - flush (concealed): 9+ discards, none from one suit, 2+ from each other
             suit -> half flush (3, never triggers alone); with 12+ discards
             and 3+ honours discarded -> full flush (7), counted as close only
             once fewer than 40 live tiles remain
  - all pungs: 3+ pung/kong sets and no chows -> +3
  - value pungs exposed: +1 each (seat/prevailing wind, dragons)
"""
from tiles import DRAGONS, WINDS


class Read:
    __slots__ = ("seat", "fan", "danger", "close", "reasons")

    def __init__(self, seat):
        self.seat = seat
        self.fan = 0
        self.danger = set()
        self.close = False
        self.reasons = []

    def threat(self, threshold):
        return self.close and self.fan >= threshold

    def __repr__(self):
        return "Read(seat=%d, fan=%d, close=%s, %s)" % (self.seat, self.fan, self.close,
                                                       ",".join(self.reasons))


def read_opponent(state, o, scfg):
    p = state.players[o]
    r = Read(o)
    melds = p.melds
    discards = p.discards
    pung_kinds = [kd for (mt, kd, _) in melds if mt != "chow"]
    has_chow = any(mt == "chow" for (mt, _, _) in melds)

    dr = [d for d in DRAGONS if d in pung_kinds]
    if len(dr) >= 2:
        r.fan += 8                  # the missing dragon completes 5 (pair) or 8 (pung)
        r.danger |= {d for d in DRAGONS if d not in dr}
        r.reasons.append("dragons")
    else:
        r.fan += len(dr)

    wd = [w for w in WINDS if w in pung_kinds]
    if len(wd) >= 3:
        r.fan += 13                 # the missing wind completes 6 (pair) or 13 (pung)
        r.danger |= {w for w in WINDS if w not in wd}
        r.reasons.append("winds")
    seat_wind, prev = 27 + o, state.prevailing
    r.fan += (seat_wind in pung_kinds) + (prev in pung_kinds)

    # flush reads
    suits = {kd // 9 for (mt, kd, _) in melds if kd < 27}
    honour_sets = any(kd >= 27 for (_, kd, _) in melds)
    honours_discarded = sum(1 for t in discards if t >= 27)
    per = [sum(1 for t in discards if t < 27 and t // 9 == s) for s in range(3)]
    flush_suit, full = None, False
    if len(melds) >= 2 and len(suits) == 1 and per[next(iter(suits))] <= 1:
        flush_suit = next(iter(suits))
        full = (not honour_sets and len(melds) >= scfg["full_flush_min_sets"]
                and honours_discarded >= 3)
    elif len(discards) >= scfg["discard_read_min"] and len(suits) <= 1:
        for s in range(3):
            if per[s] == 0 and all(per[x] >= 2 for x in range(3) if x != s) \
                    and (not suits or s in suits):
                flush_suit = s
                r.reasons.append("concealed_flush")
                if (len(discards) >= scfg["concealed_full_flush_discards"]
                        and not honour_sets and honours_discarded >= 3):
                    full = True
                    live = state.wall.remaining() - state.wall.reserve
                    if live < scfg["late_live_tiles"]:
                        r.close = True
                break
    if flush_suit is not None:
        r.fan += 7 if full else 3
        r.danger |= set(range(flush_suit * 9, flush_suit * 9 + 9)) - set(discards)
        r.reasons.append("full_flush" if full else "half_flush")

    if len(pung_kinds) >= 3 and not has_chow:
        r.fan += 3
        r.reasons.append("all_pungs")

    if len(melds) >= scfg["min_melds_close"]:
        r.close = True
    return r


def threats(state, seat, cfg):
    scfg = cfg["adaptive"]["safety"]
    if not scfg.get("enabled", True):
        return []
    out = []
    for o in range(4):
        if o != seat:
            rd = read_opponent(state, o, scfg)
            if rd.threat(scfg["high_fan_threshold"]) and rd.danger:
                out.append(rd)
    return out
