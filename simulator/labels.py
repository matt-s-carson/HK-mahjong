"""Classify a winning hand for the distribution tables.

main label : the highest-fan pattern item (ties by PATTERN_ORDER); limit and
             flower hands use their own name; wins whose fan comes only from
             situational items get "situational only".
combo      : every pattern item in the win, in PATTERN_ORDER.
Situational items (self-draw, concealed, flowers, last tile, kong and
robbing wins) are excluded from both; they appear in the item tables.
"""
PATTERN_ORDER = [
    "great_three_dragons", "all_concealed_pungs", "full_flush", "small_four_winds",
    "small_three_dragons", "seven_pairs", "mixed_terminals", "all_pungs",
    "half_flush", "all_chows", "voided_suit", "value_pungs",
]
SITUATIONAL = {"self_draw", "concealed_hand", "no_flowers", "last_tile", "robbing_kong",
               "win_on_kong", "double_kong_win"}
VALUE_ITEMS = {"dragon_pung", "seat_wind_pung", "prevailing_wind_pung"}


def pattern_items(items):
    """{pattern name: fan} with value pungs merged; situational items dropped."""
    out = {}
    for k, v in items.items():
        if k in SITUATIONAL or k.startswith("seat_flower") or k.startswith("full_flower_set"):
            continue
        if k in VALUE_ITEMS:
            out["value_pungs"] = out.get("value_pungs", 0) + v
        else:
            out[k] = v
    return out


def classify(score):
    if score.fan == 0:
        return "chicken_hand", "chicken_hand"
    if score.shape.startswith("limit:") or score.shape.startswith("flower:"):
        name = score.shape.split(":", 1)[1]
        return name, name
    pats = pattern_items(score.items)
    if not pats:
        return "situational only", "situational only"
    order = {k: i for i, k in enumerate(PATTERN_ORDER)}
    main = max(pats, key=lambda k: (pats[k], -order.get(k, 99)))
    combo = " + ".join(sorted(pats, key=lambda k: order.get(k, 99)))
    return main, combo
