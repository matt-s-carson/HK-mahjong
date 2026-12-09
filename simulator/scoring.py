"""Fan calculator. Values come from config.yaml (Section 5 of the handoff).

score(c, melds, ctx, cfg) -> Score or None (None = not a legal shape).
`c` is the concealed counts INCLUDING the winning tile. The engine applies
min_fan as a legality check via is_legal_win(). No fan cap is applied.
"""
from hand import decompositions, shanten_seven_pairs, shanten_orphans, shanten_std
from tiles import (DRAGONS, WINDS, is_honor, is_terminal, flower_number,
                   flower_set, SUIT_NAMES, DRAGON_NAMES)


class Ctx:
    """Win context."""
    __slots__ = ("win_tile", "self_draw", "seat", "seat_wind", "prevailing",
                 "flowers", "last_tile", "kong_chain", "robbing_kong",
                 "heavenly", "earthly", "human")

    def __init__(self, win_tile, self_draw=False, seat=0, prevailing=27,
                 flowers=(), last_tile=False, kong_chain=0, robbing_kong=False,
                 heavenly=False, earthly=False, human=False):
        self.win_tile = win_tile
        self.self_draw = self_draw
        self.seat = seat
        self.seat_wind = 27 + seat
        self.prevailing = prevailing
        self.flowers = tuple(flowers)
        self.last_tile = last_tile
        self.kong_chain = kong_chain
        self.robbing_kong = robbing_kong
        self.heavenly = heavenly
        self.earthly = earthly
        self.human = human


class Score:
    __slots__ = ("fan", "items", "shape", "is_limit")

    def __init__(self, fan, items, shape, is_limit=False):
        self.fan = fan
        self.items = items
        self.shape = shape
        self.is_limit = is_limit

    def __repr__(self):
        return "Score(%d, %s, %s)" % (self.fan, self.shape, self.items)


def _situational(ctx, std, items):
    """Self-draw / kong / last tile / robbing kong items."""
    if ctx.self_draw:
        if ctx.kong_chain >= 2:
            items["double_kong_win"] = std["double_kong_win"]
        elif ctx.kong_chain == 1:
            items["win_on_kong"] = std["win_on_kong"]
        else:
            items["self_draw"] = std["self_draw"]
    if ctx.robbing_kong:
        items["robbing_kong"] = std["robbing_kong"]
    if ctx.last_tile:
        items["last_tile"] = std["last_tile"]


def _flower_items(ctx, cfg, items):
    if not cfg["table"].get("flower_table"):
        return
    std = cfg["standard_items"]
    if not ctx.flowers:
        items["no_flowers"] = std["no_flowers"]
        return
    seatno = ctx.seat + 1
    for st in (0, 1):
        mine = [f for f in ctx.flowers if flower_set(f) == st]
        if len(mine) == 4:
            items["full_flower_set_%d" % st] = std["full_flower_set"]
        elif any(flower_number(f) == seatno for f in mine):
            items["seat_flower_%d" % st] = std["seat_flower"]


def _suit_profile(all_c):
    suits = set()
    honors = False
    for k in range(34):
        if all_c[k]:
            if k >= 27:
                honors = True
            else:
                suits.add(k // 9)
    return suits, honors


def _flush_items(suits, honors, cfg, items, skip_half=False):
    std = cfg["standard_items"]
    vs = cfg["house_rules"]["voided_suit"]
    if len(suits) == 1:
        if honors:
            if not skip_half:
                items["half_flush"] = std["half_flush"]
        else:
            items["full_flush"] = std["full_flush"]
    elif len(suits) == 2 and vs.get("enabled"):
        items["voided_suit"] = vs["fan"]


def _limits_tile_level(all_c, melds, c, ctx, cfg):
    """Limit hands that depend only on the tile set / context. Returns dict."""
    lim = cfg["limit_items"]
    out = {}
    kinds = [k for k in range(34) if all_c[k]]
    if kinds and all(k >= 27 for k in kinds):
        out["all_honours"] = lim["all_honours"]
    if kinds and all(is_terminal(k) for k in kinds):
        out["pure_terminals"] = lim["pure_terminals"]
    if sum(1 for m in melds if m[0] == "kong") == 4:
        out["all_kongs"] = lim["all_kongs"]
    if not melds:
        if shanten_orphans(c) == -1:
            out["thirteen_orphans"] = lim["thirteen_orphans"]
        suits = {k // 9 for k in kinds if k < 27}
        if len(suits) == 1 and not any(k >= 27 for k in kinds):
            s = suits.pop() * 9
            pat = (3, 1, 1, 1, 1, 1, 1, 1, 3)
            if all(c[s + i] >= pat[i] for i in range(9)):
                out["nine_gates"] = lim["nine_gates"]
    if ctx.heavenly:
        out["heavenly_hand"] = lim["heavenly_hand"]
    if ctx.earthly:
        out["earthly_hand"] = lim["earthly_hand"]
    if ctx.human:
        out["human_hand"] = lim["human_hand"]
    jd = cfg["house_rules"]["jade_dragons"]
    if jd.get("enabled"):
        for p in jd["pairings"]:
            s = SUIT_NAMES[p["suit"]]
            d = DRAGON_NAMES[p["dragon"]]
            ok = all((k // 9 == s and k < 27) or k == d for k in kinds)
            if ok and all_c[d] >= 3:
                out[p["name"] + "_dragon"] = jd["fan"]
    return out


def _std_fan(pair, sets, melds, ctx, cfg, suits, honors):
    """Fan for one standard decomposition. sets: concealed sets from the hand."""
    std = cfg["standard_items"]
    interp = cfg.get("interpretations", {})
    items = {}
    allsets = [(t, k, False, True) for (t, k) in sets] + \
              [(t, k, True, conc) for (t, k, conc) in melds]
    # (type, kind, declared_meld, concealed)
    chows = [s for s in allsets if s[0] == "chow"]
    pungs = [s for s in allsets if s[0] != "chow"]
    pung_kinds = [s[1] for s in pungs]
    concealed_hand = not melds
    lim = {}

    if concealed_hand:
        items["concealed_hand"] = std["concealed_hand"]
    if len(chows) == 4:
        items["all_chows"] = std["all_chows"]

    # dragons
    dp = sum(1 for k in pung_kinds if k in DRAGONS)
    if dp == 3:
        items["great_three_dragons"] = std["great_three_dragons"]
    elif dp == 2 and pair in DRAGONS:
        items["small_three_dragons"] = std["small_three_dragons"]
    elif dp:
        items["dragon_pung"] = std["dragon_pung"] * dp

    # winds
    wp = sum(1 for k in pung_kinds if k in WINDS)
    sfw = False
    if wp == 4:
        lim["great_four_winds"] = cfg["limit_items"]["great_four_winds"]
    if wp == 3 and pair in WINDS:
        sfw = True
        items["small_four_winds"] = std["small_four_winds"]
    if wp and (not sfw or interp.get("small_four_winds_adds_wind_pungs", True)):
        if ctx.seat_wind in pung_kinds:
            items["seat_wind_pung"] = std["seat_wind_pung"]
        if ctx.prevailing in pung_kinds:
            items["prevailing_wind_pung"] = std["prevailing_wind_pung"]

    # pungs family
    if len(pungs) == 4:
        tiles_th = all(is_honor(k) or is_terminal(k) for k in pung_kinds + [pair])
        if tiles_th and honors and suits:
            items["mixed_terminals"] = std["mixed_terminals"]
        elif not sfw or interp.get("small_four_winds_adds_all_pungs", True):
            items["all_pungs"] = std["all_pungs"]
        # all concealed pungs: no claimed sets; a pung completed by a discard
        # counts as claimed unless the winning tile completes the pair.
        claimed = any(s[2] and not s[3] for s in pungs)
        if not ctx.self_draw and ctx.win_tile != pair:
            claimed = True
        if not claimed:
            items["all_concealed_pungs"] = std["all_concealed_pungs"]
            items.pop("all_pungs", None)
            items.pop("concealed_hand", None)
            if "mixed_terminals" in items:
                # mixed terminals includes all pungs (3); keep only its excess
                items["mixed_terminals"] = std["mixed_terminals"] - std["all_pungs"]

    skip_half = sfw and interp.get("small_four_winds_includes_half_flush", True)
    _flush_items(suits, honors, cfg, items, skip_half)
    _situational(ctx, std, items)
    _flower_items(ctx, cfg, items)
    # House rule (user's choice 2026-12-08): a flat bonus per kong on top of
    # normal scoring, e.g. an East kong as East seat in the East round is
    # 2 (winds) + 1. Off unless house_rules.kong_fan is present and enabled.
    kf = cfg.get("house_rules", {}).get("kong_fan")
    if kf and kf.get("enabled"):
        nk = sum(1 for (t, _k, _c) in melds if t == "kong")
        if nk:
            items["kongs"] = kf.get("fan", 1) * nk
    return items, lim


def score(c, melds, ctx, cfg):
    """Best-scoring interpretation of a complete hand, or None if incomplete."""
    k = len(melds)
    all_c = list(c)
    for (t, kd, _) in melds:
        if t == "chow":
            all_c[kd] += 1
            all_c[kd + 1] += 1
            all_c[kd + 2] += 1
        else:
            all_c[kd] += 4 if t == "kong" else 3
    suits, honors = _suit_profile(all_c)
    hr = cfg["house_rules"]
    interp = cfg.get("interpretations", {})

    candidates = []
    decs = decompositions(c) if shanten_std(c, k) == -1 else []
    for (pair, sets) in decs:
        items, lim = _std_fan(pair, sets, melds, ctx, cfg, suits, honors)
        candidates.append(Score(sum(items.values()), items, "standard"))
        for name, v in lim.items():
            candidates.append(Score(v, {name: v}, "limit:" + name, True))
    if not melds and hr["seven_pairs"].get("enabled") and shanten_seven_pairs(c) == -1:
        items = {"seven_pairs": hr["seven_pairs"]["fan"]}
        if interp.get("seven_pairs_adds_concealed", False):
            items["concealed_hand"] = cfg["standard_items"]["concealed_hand"]
        _flush_items(suits, honors, cfg, items)
        _situational(ctx, cfg["standard_items"], items)
        _flower_items(ctx, cfg, items)
        candidates.append(Score(sum(items.values()), items, "seven_pairs"))
    complete = bool(decs) or bool(candidates) or (not melds and shanten_orphans(c) == -1)
    if not complete:
        return None
    for name, v in _limits_tile_level(all_c, melds, c, ctx, cfg).items():
        if name.endswith("_dragon") and not interp.get("jade_dragons_is_limit", True):
            continue
        candidates.append(Score(v, {name: v}, "limit:" + name, True))
    if not candidates:
        return None
    best = max(candidates, key=lambda s: (s.fan, s.is_limit))
    return best


def flower_win(n_flowers, cfg):
    std = cfg["standard_items"]
    if n_flowers >= 8:
        return Score(std["big_flower_hand"], {"big_flower_hand": std["big_flower_hand"]},
                     "flower:big_flower_hand", True)
    return Score(std["flower_hand"], {"flower_hand": std["flower_hand"]},
                 "flower:flower_hand", True)


def is_legal_win(s, cfg):
    return s is not None and s.fan >= cfg["table"]["min_fan"]
