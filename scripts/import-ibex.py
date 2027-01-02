#!/usr/bin/env python3
"""Snapshot the Ibex RISC-V core challenge into the site's content.

    python3 -I scripts/import-ibex.py /path/to/ibex-autoresearch-challenge

The challenge has no published remote yet, so this reads the local working tree and marks the
snapshot unpublished. Two sources:

- results/results.tsv, the append-only ledger: rows the trusted `record` command accepted.
- artifacts/<track>/<id>/<run>/evidence.json, every run the harness has made. A run that isn't in
  the ledger is shown as "measured, not recorded"; a rejected run keeps its reason.

Areas are mapped-synthesis kGE and delays are OpenSTA critical-path proxies (Nangate45, pre-route),
exactly as the evidence states them. Nothing is estimated here.
"""

import csv
import json
import re
import pathlib
import subprocess
import sys

OUT = pathlib.Path(__file__).resolve().parent.parent / "apps/web/src/data/content/ibex/board.json"


def num(value):
    if value in (None, ""):
        return None
    try:
        return float(value)
    except ValueError:
        return None


def worst_path(report: pathlib.Path, csv_report: pathlib.Path) -> dict | None:
    """The first (worst) path of an OpenSTA overall report: every gate with its delay."""
    if not report.exists():
        return None
    lines = report.read_text().splitlines()
    try:
        start = next(i for i, l in enumerate(lines) if l.startswith("Startpoint:"))
    except StopIteration:
        return None
    gates, arrival, external = [], None, None
    for line in lines[start:]:
        m = re.match(r"\s+(-?[\d.]+)\s+([\d.]+)\s+[v^]\s+(\S+)\s+\((\S+)\)", line)
        if m:
            gates.append({"delay": float(m[1]), "at": float(m[2]), "pin": m[3], "cell": m[4]})
            continue
        m = re.match(r"\s+([\d.]+)\s+data arrival time", line)
        if m and arrival is None:
            arrival = float(m[1])
        m = re.match(r"\s+(-?[\d.]+)\s+[\d.]+\s+output external delay", line)
        if m:
            external = -float(m[1])
            break
        if "slack" in line:
            break
    names = csv_report.read_text().splitlines()[1].split(",") if csv_report.exists() else []
    return {
        "from": names[0] if names else None,
        "to": names[1] if len(names) > 1 else None,
        "arrivalNs": arrival,
        "externalNs": external,
        "gates": [g for g in gates if g["cell"] not in ("out", "in")],
    }


V1 = "ibex-small-rv32imc-v1"
V2 = "ibex-core-search-v2"
COMBINED = "Combined leader (prefix004 ALU + Booth002 multiplier)"


def epoch_runs(repo: pathlib.Path) -> list[dict]:
    """Runs in the v2 core-search epoch: new tracks, screened against the combined v1 leader.

    v2 does not rank yet. A screened run is one paired whole-core synthesis of the candidate
    against the combined leader in the same run; its ratio is shown, labelled unranked.
    """
    ledger = repo / "results/epochs" / f"{V2}.tsv"
    if not ledger.exists():
        return []
    out = []
    for row in csv.DictReader(ledger.open(), delimiter="\t"):
        evidence = repo / row["evidence_path"]
        d = json.loads(evidence.read_text()) if evidence.exists() else {}
        points = (d.get("screen") or {}).get("points") or []
        base = next((p for p in points if p.get("design") == "combined-baseline"), {})
        cand = next((p for p in points if p.get("design") == row["submission_id"]), {})
        b = base.get("raw_pre_route") or {}
        c = cand.get("raw_pre_route") or {}
        ba, bd, ca, cd = (num(b.get("area_kge")), num(b.get("critical_ns_proxy")),
                          num(c.get("area_kge")), num(c.get("critical_ns_proxy")))
        improvement = (ba * bd) / (ca * cd) if None not in (ba, bd, ca, cd) and ca * cd > 0 else None
        disposition = row["disposition"]
        proof = row["proof_status"]
        out.append(
            {
                "track": row["track"],
                "id": row["submission_id"],
                "runId": row["run_id"],
                "at": row["run_utc"],
                "architecture": (d.get("manifest") or {}).get("architecture") or row["track"],
                "status": disposition,
                "recorded": False,
                "error": d.get("error"),
                "gates": {
                    "proof": "proved" if proof == "proved" else ("rejected" if proof == "counterexample" else proof),
                    "build": row["core_build_status"],
                    "synthesis": "pass" if row["screen_status"].startswith("complete") else row["screen_status"],
                    "physical": (d.get("physical") or {}).get("status", "not-run"),
                },
                "proofKind": (d.get("proof") or {}).get("acceptance"),
                "baseline": {"areaKge": ba, "delayNs": bd, "slackNs": num(b.get("wns_ns"))},
                "candidate": {"areaKge": ca, "delayNs": cd, "slackNs": num(c.get("wns_ns"))},
                "improvement": improvement,
                "clockNs": num(c.get("clock_constraint_ns")),
                "timingClosed": cand.get("target_setup_closed"),
                "toolchain": None,
                "epoch": V2,
                "baselineName": COMBINED,
            }
        )
    return out


def routed_metrics(m: dict) -> dict:
    setup = ((m.get("clock_checks") or {}).get("checks") or {}).get("setup") or {}
    hold = ((m.get("clock_checks") or {}).get("checks") or {}).get("hold") or {}
    return {
        "cellUm2": m.get("cell_area_um2"),
        "coreUm2": m.get("core_area_um2"),
        "dieUm2": m.get("die_area_um2"),
        "setupNs": setup.get("worst_reported_slack_ns"),
        "holdNs": hold.get("worst_reported_slack_ns"),
    }


def physical_pairs(repo: pathlib.Path) -> list[dict]:
    """Matched routed pairs that passed every timing, electrical, DRC and equivalence check.

    Each pair shares one comparison fingerprint (same flow, clock and seed); pairs from different
    fingerprints are separate comparisons and are never multiplied together.
    """
    out = []
    checker = repo / "artifacts/physical-checker-v1"
    ref = checker / "sixhour-01-reference-4000ps-s42/result.json"
    cand = checker / "sixhour-13-booth002-prefix004-4000ps-s42/result.json"
    if ref.exists() and cand.exists():
        r, c = json.loads(ref.read_text()), json.loads(cand.read_text())
        if r["comparison_fingerprint_sha256"] == c["comparison_fingerprint_sha256"] and all(
            "qualified" in x["status"] for x in (r, c)
        ):
            out.append(
                {
                    "id": "booth002-prefix004",
                    "title": "Prefix ALU + Booth multiplier",
                    "components": ["alu-prefix-bit-004", "mul-booth-002"],
                    "baselineName": "lowRISC Ibex",
                    "periodNs": 4.0,
                    "seeds": [42],
                    "baseline": routed_metrics(r["metrics"]),
                    "candidate": routed_metrics(c["metrics"]),
                }
            )
    rf = repo / "results/RF006_ROUTED_2026-10-28.json"
    if rf.exists():
        d = json.loads(rf.read_text())
        pts = d["points"]
        if "qualified" in d["status"] and "combined-baseline" in pts and "rf-valid-ff-portable-006" in pts:
            out.append(
                {
                    "id": "rf006",
                    "title": "Valid-bit flip-flop register file",
                    "components": ["rf-valid-ff-portable-006"],
                    "baselineName": "Prefix ALU + Booth multiplier",
                    "periodNs": d["period_ns"],
                    "seeds": d["seeds"],
                    "baseline": routed_metrics(pts["combined-baseline"]["metrics"]),
                    "candidate": routed_metrics(pts["rf-valid-ff-portable-006"]["metrics"]),
                }
            )
    return out


def git(repo: pathlib.Path, *args: str) -> str:
    out = subprocess.run(["git", "-C", str(repo), *args], capture_output=True, text=True, check=False)
    return out.stdout.strip() if out.returncode == 0 else ""


def main(repo: pathlib.Path) -> None:
    contract = json.loads((repo / "config/contract.json").read_text())
    architectures = json.loads((repo / "config/architectures.json").read_text())["architectures"]

    ledger = list(csv.DictReader((repo / "results/results.tsv").open(), delimiter="\t"))
    recorded_runs = {r["run_id"] for r in ledger}

    runs = []
    for path in sorted((repo / "artifacts").glob("*/*/*/evidence.json")):
        d = json.loads(path.read_text())
        track = path.parts[-4]
        syn = d.get("synthesis") or {}
        base = syn.get("baseline") or {}
        cand = syn.get("candidate") or {}
        runs.append(
            {
                "track": track,
                "id": d.get("submission_id") or path.parts[-3],
                "runId": d.get("run_id"),
                "at": d.get("run_utc"),
                "architecture": d.get("architecture"),
                "status": d.get("status"),
                "recorded": d.get("run_id") in recorded_runs,
                "error": d.get("error"),
                "gates": {
                    "proof": (d.get("proof") or {}).get("status", "not-run"),
                    "build": (d.get("core_build") or {}).get("status", "not-run"),
                    "synthesis": syn.get("status", "not-run"),
                    "physical": (d.get("physical") or {}).get("status", "not-run"),
                },
                "proofKind": (d.get("proof") or {}).get("kind"),
                "baseline": {
                    "areaKge": num(base.get("area_kge")),
                    "delayNs": num(base.get("critical_ns_proxy")),
                    "slackNs": num(base.get("wns_ns")),
                },
                "candidate": {
                    "areaKge": num(cand.get("area_kge")),
                    "delayNs": num(cand.get("critical_ns_proxy")),
                    "slackNs": num(cand.get("wns_ns")),
                },
                "improvement": num(syn.get("area_delay_improvement")),
                "clockNs": num(base.get("clock_constraint_ns")) or num(contract["synthesis"]["clock_constraint_ns"]),
                "timingClosed": syn.get("timing_closed"),
                "toolchain": (d.get("toolchain") or {}).get("fingerprint"),
                "epoch": V1,
                "baselineName": "lowRISC Ibex",
            }
        )

    runs += epoch_runs(repo)

    submissions = {}
    paths = sorted((repo / "submissions").glob("*/*/submission.json"))
    paths += sorted((repo / "submissions/epochs").glob("*/*/*/submission.json"))
    for path in paths:
        s = json.loads(path.read_text())
        notes = path.parent / "NOTES.md"
        title = None
        if notes.exists():
            first = next((l for l in notes.read_text().splitlines() if l.startswith("# ")), None)
            title = first[2:].strip() if first else None
        track = s.get("track") or path.parts[-3]
        sid = s.get("id") or s.get("submission_id") or path.parts[-2]
        submissions[f"{track}/{sid}"] = {
            "track": track,
            "id": sid,
            "architecture": s.get("architecture"),
            "parent": s.get("parent"),
            "title": title,
            "author": s.get("author"),
        }

    # The worst timing path of the reference and of the best candidate, per track, from the same
    # run (so both share one flow): the data behind the board view's critical-path trace.
    paths = {}
    for track in ("alu", "multiplier"):
        ranked = [r for r in runs if r["track"] == track and r["status"] == "ranked-proxy" and r["improvement"]]
        ranked = [r for r in ranked if r["architecture"] != "upstream-ibex"]
        if not ranked:
            continue
        best = max(ranked, key=lambda r: r["improvement"])
        run_dir = repo / "artifacts" / track / best["id"] / best["runId"]
        paths[track] = {
            "runId": best["runId"],
            "candidateId": best["id"],
            "reference": worst_path(run_dir / "baseline/syn_reports/timing/overall.rpt", run_dir / "baseline/syn_reports/timing/overall.csv.rpt"),
            "candidate": worst_path(run_dir / "candidate/syn_reports/timing/overall.rpt", run_dir / "candidate/syn_reports/timing/overall.csv.rpt"),
        }

    head = git(repo, "rev-parse", "HEAD")
    remote = git(repo, "remote", "get-url", "origin")
    slug = remote.removeprefix("https://github.com/").removesuffix(".git") if remote else ""
    visibility = (
        subprocess.run(
            ["gh", "repo", "view", slug, "--json", "visibility", "--jq", ".visibility"],
            capture_output=True,
            text=True,
            check=False,
        ).stdout.strip()
        if slug
        else ""
    )
    snapshot = {
        "source": {
            "repo": (remote.removesuffix(".git") if remote else None),
            "commit": head or None,
            "published": visibility == "PUBLIC",
            "dirty": bool(git(repo, "status", "--porcelain")),
        },
        "contract": {
            "epoch": contract["epoch"],
            "upstream": contract["upstream"],
            "interface": contract["interface"],
            "tracks": {
                k: {
                    "verification": v["verification"],
                    "ranked": v["eligible_for_proxy_ranking"],
                    "editable": v["editable_paths"],
                }
                for k, v in contract["tracks"].items()
            },
            "synthesis": contract["synthesis"],
        },
        "architectures": architectures,
        "ledger": [
            {
                "id": r["submission_id"],
                "track": r["track"],
                "architecture": r["architecture"],
                "status": r["status"],
                "runId": r["run_id"],
                "baselineKge": num(r["synth_baseline_kge"]),
                "candidateKge": num(r["synth_candidate_kge"]),
                "baselineNs": num(r["sta_baseline_critical_ns"]),
                "candidateNs": num(r["sta_candidate_critical_ns"]),
                "improvement": num(r["proxy_ad_improvement"]),
                "at": r["run_utc"],
            }
            for r in ledger
        ],
        "runs": runs,
        "submissions": submissions,
        "criticalPaths": paths,
        "physical": physical_pairs(repo),
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    # Logs quote absolute paths; keep them relative to the challenge repository.
    text = json.dumps(snapshot, separators=(",", ":")).replace(f"{repo}/", "")
    OUT.write_text(text + "\n")
    print(f"{len(ledger)} ledger rows, {len(runs)} runs, {len(submissions)} submissions -> {OUT}")


if __name__ == "__main__":
    main(pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "../ibex-autoresearch-challenge").resolve())
