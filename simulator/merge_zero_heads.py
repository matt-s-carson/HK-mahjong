"""Apply calibrate.merge_zero_heads to a fitted P table (2026-12-09).

usage: python3 merge_zero_heads.py <calib json> [...]

New fits apply the merge themselves (calibrate._curve). This brings a table
fitted before that change into line without rerunning it: every curve that
starts with a zero bucket of under 200 decisions has that bucket pooled into
the next. The original is kept next to it as <name>.premerge.json.
"""
import json
import os
import shutil
import sys

from calibrate import merge_zero_heads


def main(paths):
    for path in paths:
        with open(path) as fh:
            data = json.load(fh)
        changed = []
        for k, pts in data.get("table", {}).items():
            new = merge_zero_heads(pts)
            if new != pts:
                data["table"][k] = new
                changed.append(k)
        if not changed:
            print(path, "unchanged")
            continue
        keep = path[:-5] + ".premerge.json"
        if not os.path.exists(keep):
            shutil.copyfile(path, keep)
        data["zero_heads_merged"] = changed
        with open(path, "w") as fh:
            json.dump(data, fh, indent=1)
        print(path, "merged", len(changed), "curves:", ", ".join(changed))


if __name__ == "__main__":
    main(sys.argv[1:])
