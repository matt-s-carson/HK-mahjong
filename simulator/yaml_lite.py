"""Minimal YAML-subset loader (standard library only).

Supports what config.yaml uses: nested block mappings (space indentation),
block lists ("- item"), flow mappings ({a: 1, b: x}), flow lists ([1, 2]),
scalars (int, float, true/false, null, strings), and # comments.
"""


def _strip_comment(line):
    out, q = [], None
    for ch in line:
        if q:
            if ch == q:
                q = None
        elif ch in "\"'":
            q = ch
        elif ch == "#":
            break
        out.append(ch)
    return "".join(out).rstrip()


def _scalar(s):
    s = s.strip()
    if s == "" or s in ("null", "~", "None"):
        return None
    if s in ("true", "True"):
        return True
    if s in ("false", "False"):
        return False
    if (s[0] == s[-1]) and s[0] in "\"'" and len(s) >= 2:
        return s[1:-1]
    if s.startswith("{"):
        return _flow_map(s)
    if s.startswith("["):
        return [_scalar(x) for x in _split_flow(s[1:-1])]
    try:
        return int(s)
    except ValueError:
        pass
    try:
        return float(s)
    except ValueError:
        return s


def _split_flow(body):
    parts, depth, cur = [], 0, []
    for ch in body:
        if ch in "[{":
            depth += 1
        elif ch in "]}":
            depth -= 1
        if ch == "," and depth == 0:
            parts.append("".join(cur))
            cur = []
        else:
            cur.append(ch)
    if "".join(cur).strip():
        parts.append("".join(cur))
    return [p.strip() for p in parts if p.strip()]


def _flow_map(s):
    d = {}
    for part in _split_flow(s.strip()[1:-1]):
        k, v = part.split(":", 1)
        d[_scalar(k)] = _scalar(v)
    return d


def loads(text):
    lines = []
    for raw in text.splitlines():
        line = _strip_comment(raw)
        if line.strip():
            lines.append((len(line) - len(line.lstrip(" ")), line.strip()))
    pos = [0]

    def parse_block(indent):
        if pos[0] >= len(lines):
            return None
        ind, content = lines[pos[0]]
        if content.startswith("- "):
            out = []
            while pos[0] < len(lines):
                ind, content = lines[pos[0]]
                if ind != indent or not content.startswith("- "):
                    break
                pos[0] += 1
                out.append(_scalar(content[2:]))
            return out
        out = {}
        while pos[0] < len(lines):
            ind, content = lines[pos[0]]
            if ind < indent:
                break
            if ind > indent:
                raise ValueError("bad indentation near: " + content)
            key, _, rest = content.partition(":")
            key = _scalar(key)
            pos[0] += 1
            if rest.strip():
                out[key] = _scalar(rest)
            else:
                if pos[0] < len(lines) and lines[pos[0]][0] > indent:
                    out[key] = parse_block(lines[pos[0]][0])
                elif (pos[0] < len(lines) and lines[pos[0]][0] == indent
                      and lines[pos[0]][1].startswith("- ")):
                    out[key] = parse_block(indent)
                else:
                    out[key] = None
        return out

    return parse_block(lines[0][0] if lines else 0) or {}


def load(path):
    with open(path, encoding="utf-8") as f:
        return loads(f.read())
