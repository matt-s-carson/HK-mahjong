"""Tile representation, wall construction, seeded shuffle, flowers.

Kinds 0..33:
  0-8   characters 1-9 (suffix m)
  9-17  dots 1-9       (suffix p)
  18-26 bamboo 1-9     (suffix s)
  27-30 winds E S W N  (1z-4z)
  31-33 dragons Red, Green, White (5z, 6z, 7z)
Kinds 34..41: flowers 1-4 (34-37) and seasons 1-4 (38-41), one copy each.
"""
import random

N_KINDS = 34
SUITS = ("m", "p", "s")
SUIT_NAMES = {"characters": 0, "dots": 1, "bamboo": 2}
EAST, SOUTH, WEST, NORTH = 27, 28, 29, 30
RED, GREEN, WHITE = 31, 32, 33
DRAGONS = (RED, GREEN, WHITE)
WINDS = (EAST, SOUTH, WEST, NORTH)
DRAGON_NAMES = {"red": RED, "green": GREEN, "white": WHITE}
FLOWER_MIN = 34
HONOR_MIN = 27
TERMINALS = tuple(s * 9 for s in range(3)) + tuple(s * 9 + 8 for s in range(3))
TERMINALS_HONORS = TERMINALS + tuple(range(27, 34))
_HONOR_NAMES = ["E", "S", "W", "N", "Rd", "Gd", "Wd"]


def suit_of(k):
    return k // 9 if k < 27 else 3


def is_honor(k):
    return 27 <= k < 34


def is_terminal(k):
    return k < 27 and k % 9 in (0, 8)


def is_flower(k):
    return k >= FLOWER_MIN


def flower_number(k):
    """1..4 for flowers and seasons."""
    return (k - FLOWER_MIN) % 4 + 1


def flower_set(k):
    return 0 if k < 38 else 1


def name(k):
    if k < 27:
        return "%d%s" % (k % 9 + 1, SUITS[k // 9])
    if k < 34:
        return _HONOR_NAMES[k - 27]
    return ("F%d" if k < 38 else "S%d") % flower_number(k)


def parse(text):
    """Parse '123m 456p 11z' style notation into a list of kinds.
    z: 1=E 2=S 3=W 4=N 5=Red 6=Green 7=White. f1-f4 flowers, x1-x4 seasons."""
    out, digits = [], []
    for ch in text.replace(" ", ""):
        if ch.isdigit():
            digits.append(int(ch))
        elif ch in "mps":
            base = "mps".index(ch) * 9
            out += [base + d - 1 for d in digits]
            digits = []
        elif ch == "z":
            out += [26 + d for d in digits]
            digits = []
        elif ch == "f":
            out += [33 + d for d in digits]
            digits = []
        elif ch == "x":
            out += [37 + d for d in digits]
            digits = []
        else:
            raise ValueError("bad tile notation: " + text)
    if digits:
        raise ValueError("dangling digits in: " + text)
    return out


def counts_of(kinds):
    c = [0] * N_KINDS
    for k in kinds:
        c[k] += 1
    return c


def full_set():
    """All 144 tiles as kinds."""
    return [k for k in range(N_KINDS) for _ in range(4)] + list(range(34, 42))


def build_wall(seed):
    """Seeded shuffle of the 144-tile set. Front = live draws, back = replacements."""
    wall = full_set()
    random.Random(seed).shuffle(wall)
    return wall


class Wall:
    """Draws from the front; kong/flower replacements from the back.
    A normal draw is refused once only `reserve` tiles remain (wall game)."""

    __slots__ = ("tiles", "head", "tail", "reserve", "draws")

    def __init__(self, tiles, reserve=14):
        self.tiles = tiles
        self.head = 0
        self.tail = len(tiles)
        self.reserve = reserve
        self.draws = 0          # tiles taken after the initial deal

    def remaining(self):
        return self.tail - self.head

    def can_draw(self):
        return self.remaining() > self.reserve

    def deal(self):
        t = self.tiles[self.head]
        self.head += 1
        return t

    def draw(self):
        t = self.tiles[self.head]
        self.head += 1
        self.draws += 1
        return t

    def draw_back(self):
        if self.tail <= self.head:
            raise RuntimeError("wall exhausted on replacement draw")
        self.tail -= 1
        self.draws += 1
        return self.tiles[self.tail]
