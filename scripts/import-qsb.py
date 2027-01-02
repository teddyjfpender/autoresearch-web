#!/usr/bin/env python3
"""Snapshot the QSB design challenge's judged runs into the site's content.

    python3 -I scripts/import-qsb.py /path/to/qsb/research

Prefers the published branch (origin/main of teddyjfpender/qsb-research). While the challenge is
not yet pushed there, it reads the local checkout instead and records that the snapshot is
unpublished, so the page can say so.

The board is the challenge's own leaderboard.py logic, ported: only accepted runs under the current
judge manifest count, one entry per distinct design (its deep run preferred, then the earliest), and
the frontier is the deep-verified designs no other deep-verified design dominates over
(sats, 2nd-preimage bits). An exact tie goes to the earlier run.
"""

import hashlib
import json
import pathlib
import re
import subprocess
import sys

REF = "origin/main"
OUT = pathlib.Path(__file__).resolve().parent.parent / "apps/web/src/data/content/qsb/board.json"
RUNS = "challenge/leaderboard/runs"
BITS_AT = (85, 90, 100, 110, 116, 120, 128)
REF_SATS, REF_BITS = 250000, 80.0


def git(repo: pathlib.Path, *args: str, check: bool = True) -> str:
    out = subprocess.run(["git", "-C", str(repo), *args], capture_output=True, text=True, check=False)
    if check and out.returncode != 0:
        raise RuntimeError(out.stderr)
    return out.stdout if out.returncode == 0 else ""


class Source:
    """Files at the published ref when the challenge is there, else the local working tree."""

    def __init__(self, repo: pathlib.Path):
        self.repo = repo
        subprocess.run(["git", "-C", str(repo), "fetch", "-q", "origin"], check=False)
        listed = git(repo, "ls-tree", "-r", "--name-only", REF, "--", RUNS, check=False).split()
        self.published = any(name.endswith(".json") for name in listed)

    def read(self, path: str) -> str:
        if self.published:
            return git(self.repo, "show", f"{REF}:{path}")
        return (self.repo / path).read_text()

    def read_bytes(self, path: str) -> bytes:
        if self.published:
            return subprocess.run(
                ["git", "-C", str(self.repo), "show", f"{REF}:{path}"], capture_output=True, check=True
            ).stdout
        return (self.repo / path).read_bytes()

    def runs(self) -> list[str]:
        if self.published:
            names = git(self.repo, "ls-tree", "-r", "--name-only", REF, "--", RUNS).split()
        else:
            names = [str(p.relative_to(self.repo)) for p in (self.repo / RUNS).glob("*.json")]
        return sorted(n for n in names if n.endswith(".json"))


def vec(r: dict) -> list[float]:
    return [r["score"]["sats"], -r["score"]["preimage_bits"]]


def dominates(a: tuple[str, dict], b: tuple[str, dict]) -> bool:
    va, vb = vec(a[1]), vec(b[1])
    if any(x > y for x, y in zip(va, vb)):
        return False
    return va != vb or a[0] < b[0]


def hypervolume(front: list[tuple[str, dict]]) -> float:
    pts = sorted(((r["score"]["preimage_bits"], r["score"]["sats"]) for _, r in front), reverse=True)
    hv, best = 0.0, REF_SATS
    for i, (bits, sats) in enumerate(pts):
        best = min(best, sats)
        nxt = pts[i + 1][0] if i + 1 < len(pts) else REF_BITS
        if bits > REF_BITS and best < REF_SATS:
            hv += (min(bits, 200) - max(nxt, REF_BITS)) * (REF_SATS - best)
    return hv


def stamp(name: str) -> str:
    """'20260926T092150Z_front_90b_19_deep.json' -> '2026-09-26T09:21:50Z'."""
    m = re.match(r"(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z", pathlib.Path(name).name)
    return f"{m[1]}-{m[2]}-{m[3]}T{m[4]}:{m[5]}:{m[6]}Z" if m else ""


def config_a(src: Source) -> dict:
    """Paper Config A (recounted) on Layr's tuned kernels, from the GPU write-up's table."""
    for i, line in enumerate(src.read("gpu/README.md").splitlines(), 1):
        if line.startswith("| Paper Config A") and line.count("|") == 8:
            cells = [c.strip().strip("*") for c in line.strip("|").split("|")]
            shots = re.search(r"2\^([\d.]+)", cells[2])
            out = {
                "label": cells[0],
                "preimageBits": float(cells[1]),
                "honestShotsLog2": float(shots[1]) if shots else None,
                "gpuHours": float(cells[4]),
                "source": f"gpu/README.md:{i}",
                "note": cells[6],
            }
            break
    else:
        raise RuntimeError("Config A row not found in gpu/README.md")
    for line in src.read("QSB_IMPROVEMENTS.md").splitlines():
        if line.startswith("| paper Config A"):
            cells = [c.strip() for c in line.strip("|").split("|")]
            out["ops"] = int(cells[2])
            out["scriptBytes"] = cells[3]
            break
    return out


def entry(name: str, r: dict, kind: str, judge: str, current: bool) -> dict:
    g = r["gates"]
    return {
        "id": r["submission"],
        "kind": kind,
        "judge": judge,
        "current": current,
        "file": pathlib.Path(name).name,
        "at": stamp(name),
        "mode": r.get("mode"),
        "seconds": r.get("seconds"),
        "design": r["design"],
        "designSha256": r.get("design_sha256"),
        "score": r["score"],
        "proof": r.get("proof"),
        "cost": g["cost"],
        "static": {k: g["static"].get(k) for k in ("ops", "bytes", "test_bytes", "max_stack")},
        "security": {"P": g["security"].get("P"), "E": g["security"].get("E"), "S": g["security"].get("S")},
        "audit": {
            "seeds": g["audit"].get("seeds"),
            "runs": g["audit"].get("runs"),
            "honestSamples": (g["audit"].get("honest_space") or {}).get("samples"),
        },
        "consensus": {
            "vectors": g["consensus"].get("vectors"),
            "core": g["consensus"].get("core"),
            "leanBuilder": g["consensus"].get("lean_builder"),
        },
        "diagnostics": r.get("diagnostics"),
    }


def main(repo: pathlib.Path) -> None:
    src = Source(repo)
    digest = hashlib.sha256(src.read_bytes("challenge/judge/MANIFEST.sha256")).hexdigest()[:16]
    constants = json.loads(src.read("challenge/judge/constants.json"))
    baselines = {
        p.split("/")[2]
        for p in (
            git(repo, "ls-tree", "-r", "--name-only", REF, "--", "challenge/baselines").split()
            if src.published
            else [str(p.relative_to(repo)) for p in (repo / "challenge/baselines").glob("*/design.json")]
        )
    }

    # Archived releases (challenge/judge/releases/<name>/MANIFEST.sha256): digest -> name.
    release_paths = (
        git(repo, "ls-tree", "-r", "--name-only", REF, "--", "challenge/judge/releases").split()
        if src.published
        else [str(p.relative_to(repo)) for p in (repo / "challenge/judge/releases").glob("*/MANIFEST.sha256")]
    )
    archived = {
        hashlib.sha256(src.read_bytes(p)).hexdigest()[:16]: p.split("/")[3]
        for p in release_paths
        if re.fullmatch(r"challenge/judge/releases/[^/]+/MANIFEST\.sha256", p)
    }

    all_runs = [(name, json.loads(src.read(name))) for name in src.runs()]
    current = [
        (pathlib.Path(n).name, r)
        for n, r in all_runs
        if r.get("verdict") == "accepted" and r.get("manifest_digest") == digest and "score" in r
    ]
    def by_design(runs):
        out: dict[str, tuple[str, dict]] = {}
        for name, r in runs:
            key = json.dumps(r["design"], sort_keys=True)
            cur = out.get(key)
            if cur is None or (r.get("mode") == "deep" and cur[1].get("mode") != "deep"):
                out[key] = (name, r)
        return out

    by_current = by_design(current)
    pts = list(by_current.values())
    deep = [p for p in pts if p[1].get("mode") == "deep"]
    front = {p[0] for p in deep if not any(dominates(o, p) for o in deep if o is not p)}

    judge_name = constants.get("version") or "current judge"
    designs = []
    for name, r in sorted(pts, key=lambda p: (p[1]["score"]["sats"], p[0])):
        e = entry(name, r, "baseline" if r["submission"] in baselines else "submission", judge_name, True)
        e["frontier"] = name in front
        doms = [o for o in deep if o is not (name, r) and dominates(o, (name, r))]
        best = min(doms, key=lambda o: (o[1]["score"]["sats"], o[0])) if doms else None
        e["dominatedBy"] = best[1]["submission"] if best else None
        designs.append(e)

    # History: archived-release runs for designs the current judge hasn't re-run. Shown, never ranked.
    seen_ids = {r["submission"] for _, r in pts}
    hist_runs = [
        (pathlib.Path(n).name, r)
        for n, r in all_runs
        if r.get("verdict") == "accepted" and "score" in r
        and r.get("manifest_digest") in archived and r.get("manifest_digest") != digest
    ]
    history = [
        entry(name, r, "baseline" if r["submission"] in baselines else "submission",
              archived[r["manifest_digest"]], False) | {"frontier": False, "dominatedBy": None}
        for key, (name, r) in sorted(by_design(hist_runs).items(), key=lambda kv: kv[1][1]["score"]["sats"])
        if key not in by_current and r["submission"] not in seen_ids
    ]

    cheapest = []
    for b in BITS_AT:
        ok = [p for p in deep if p[1]["score"]["preimage_bits"] >= b]
        best = min(ok, key=lambda p: p[1]["score"]["sats"]) if ok else None
        cheapest.append({"bits": b, "id": best[1]["submission"] if best else None})

    redteam = json.loads(src.read("challenge/tests/redteam_results.json"))
    head = git(repo, "rev-parse", "HEAD").strip()
    origin = git(repo, "rev-parse", REF, check=False).strip() or None
    snapshot = {
        "source": {
            "repo": "teddyjfpender/qsb-research",
            "ref": REF if src.published else "local working tree",
            "commit": origin if src.published else head,
            "originCommit": origin,
            "published": src.published,
        },
        "judge": {
            "name": judge_name,
            "digest": digest,
            "feeSatPerVbyte": constants["fee_sat_per_vbyte"],
            "gpuSatsPerHour": constants["gpu_sats_per_hour"],
            "txOverheadVbytes": constants["tx_overhead_vbytes"],
            "admissible": {k: v for k, v in constants["admissible"].items() if not k.startswith("_")},
            "minExpectedSolutions": constants["min_expected_solutions_per_round"],
        },
        "runs": {
            "total": len(all_runs),
            "current": len(current),
            "deep": sum(1 for _, r in current if r.get("mode") == "deep"),
            "designs": len(pts),
            "deepDesigns": len(deep),
            "submissions": len(
                {r.get("submission") for _, r in all_runs if r.get("submission") not in baselines}
            ),
            "history": len(history),
        },
        "redteam": {"cases": len(redteam), "ok": sum(1 for c in redteam if c.get("ok"))},
        "hypervolume": hypervolume([p for p in deep if p[0] in front]),
        "cheapest": cheapest,
        "configA": config_a(src),
        "designs": designs + history,
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(snapshot, separators=(",", ":")) + "\n")
    print(
        f"{len(designs)} designs ({len(front)} on the frontier) + {len(history)} history from {len(all_runs)} runs, "
        f"{'published ' + REF if src.published else 'LOCAL working tree (not on ' + REF + ')'} "
        f"-> {OUT} ({OUT.stat().st_size // 1024} KB)"
    )


if __name__ == "__main__":
    main(pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "../qsb/research").resolve())
