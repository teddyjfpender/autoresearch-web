#!/usr/bin/env python3
"""Snapshot the Stwo Ethereum challenge and every complete basket it has recorded.

    python3 -I scripts/import-stwo-ethereum.py

Needs the GitHub CLI (`gh`), signed in with access to the challenge repository, which is private;
stwo-zig is public. So nothing internal may leave this script: hosts, process ids, paths, branch
names and binary hashes stay out of the snapshot, and it holds a link only where a signed-out visitor
can open it. `check_clean` fails on anything that slips through.

Sources, each at a pinned commit:

- the contract (`challenge.json`), the README and the records in `benchmarks/` on main;
- the two baskets reported in challenge PR #6 (`research.md` at its head). It is open, so unverified.

A round is a complete basket: the contract's 15 blocks, timed from ticket to root, every one accepted
by the independent CPU receiver. Two records stop short of that and go in `partial`, never on a score
line. `NOT_SCORED` names the rest, and a record this script does not know stops it.

The record's own means are recomputed from its blocks and must agree. Two spreads are kept apart:

- `interval` and `versus` resample the 15 blocks (see `statistics`). They say how much the blocks
  differ, not how much a run would differ if it were repeated.
- `trials` holds every timing of one block on one build, the basket's own first. Most have one.
"""

import csv
import io
import json
import math
import pathlib
import random
import re
import subprocess
import sys

CHALLENGE = "starknet-innovation/stwo-ethereum-challenge"
UPSTREAM = "https://github.com/starknet-innovation/stwo-zig"
CHALLENGE_COMMIT = "47c1130b783855cdfdac67df0d63ef10447ae863"
PR6_HEAD = "3707aceab2e88d5866bca21b639e196e1bf78ab3"
OUT = pathlib.Path(__file__).resolve().parent.parent / "apps/web/src/data/content/stwo-ethereum/board.json"

BASKET = 15
SEED = 20261124
RESAMPLES = 20_000

# What each complete record on main supports saying. The first sentence stands alone on the map.
RECORDS = {
    "rtx-pro-6000-20261209-ssz-inplace": {
        "id": "ssz-in-place",
        "hardware": "1x-pro6000",
        "label": "SSZ in place",
        "change": "Runs a guest that handles SSZ data in place; what else changed since the reference is not recorded.",
    },
    "rtx-pro-6000-20261209-cache-limit": {
        "id": "cache-limit",
        "hardware": "1x-pro6000",
        "label": "Bounded recursion cache",
        "change": "Puts a limit on the recursion cache, and runs a different guest. The record does not separate the two.",
    },
    "2x-rtx-pro-6000-20261209-basket": {
        "id": "two-cards",
        "hardware": "2x-pro6000",
        "mode": "block-per-card",
        "label": "One block per card",
        "change": "Runs a separate prover on each card, each with its own block. It uses the SSZ in-place guest.",
    },
    "2x-rtx-pro-6000-20261209-numa": {
        "id": "two-cards-pinned",
        "hardware": "2x-pro6000",
        "mode": "block-per-card",
        "label": "Nearby CPU cores",
        "change": "Pins each prover to CPU cores near its card. The builds and the split of blocks are the same as in the run before.",
    },
    "2x-rtx-pro-6000-20261209-dual-fast-fit15": {
        "id": "two-cards-one-proof",
        "hardware": "2x-pro6000",
        "mode": "proof-across-cards",
        "label": "One proof on both cards",
        "change": "Splits each proof across both cards, one block at a time, so all 15 blocks took 316 s, against 171 s with one block per card. One guest on the first card feeds both.",
    },
}
# Why every other record is not a score.
NOT_SCORED = {
    "rtx-pro-6000-20261124": "the reference basket, read on its own below",
    "rtx-pro-6000-20261124-builds": "build hashes, no timings",
    "2x-rtx-pro-6000-20261209-dual-overlap15": "12 of 15 roots checked: partial",
    "2x-rtx-5090-20261209-basket": "2 of 15 blocks proven: partial",
    "2x-rtx-5090-20261209-probe": "one block, once on each of two machines",
    "2x-rtx-pro-6000-20261209-sharded-probe": "one block",
    "2x-rtx-pro-6000-20261209-dual-fit159": "one block",
    "2x-rtx-pro-6000-20261209-dual-overlap-probe": "two blocks",
    "2x-rtx-pro-6000-20261209-dual-thp": "three blocks",
}


def gh(*args: str) -> str:
    return subprocess.run(["gh", *args], capture_output=True, text=True, check=True).stdout


def contents(repo: str, path: str, ref: str) -> str:
    return gh("api", f"repos/{repo}/contents/{path}?ref={ref}", "-H", "Accept: application/vnd.github.raw")


def author(login: str) -> dict:
    return {"login": login, "avatarUrl": f"https://github.com/{login}.png?size=64"}


def tables(markdown: str) -> list[tuple[list[str], list[list[str]]]]:
    """Every pipe table: its header cells and body rows."""
    out: list[tuple[list[str], list[list[str]]]] = []
    lines = markdown.splitlines()
    i = 0
    while i < len(lines):
        if lines[i].startswith("|") and i + 1 < len(lines) and re.match(r"^\|[\s:|-]+\|\s*$", lines[i + 1]):
            cells = lambda line: [c.strip() for c in line.strip().strip("|").split("|")]  # noqa: E731
            header = cells(lines[i])
            rows = []
            i += 2
            while i < len(lines) and lines[i].startswith("|"):
                rows.append(cells(lines[i]))
                i += 1
            out.append((header, rows))
        else:
            i += 1
    return out


def find_table(markdown: str, *needles: str) -> tuple[list[str], list[list[str]]]:
    found = [t for t in tables(markdown) if all(any(n in h for h in t[0]) for n in needles)]
    if len(found) != 1:
        sys.exit(f"expected one table with {needles}, found {len(found)}")
    return found[0]


def block_id(cell: str) -> int:
    return int(cell.replace(",", "").strip())


def mean(values: list[float]) -> float:
    return math.fsum(values) / len(values)


def agree(what: str, recorded: float, computed: float, tolerance: float = 1e-6) -> None:
    """The record states it and its blocks imply it: both must say the same."""
    if abs(recorded - computed) > tolerance:
        sys.exit(f"{what}: the record says {recorded}, its blocks give {computed}")


def stated(text: str, pattern: str) -> list[float]:
    found = re.findall(pattern, text)
    if len(found) != 1:
        sys.exit(f"expected one match for {pattern}, found {len(found)}")
    groups = found[0] if isinstance(found[0], tuple) else (found[0],)
    return [float(g) for g in groups]


def bootstrap(size: int, *statistics) -> list[dict]:
    """The value and 95% percentile interval of each statistic, over the same resampled blocks.

    The generator is seeded afresh each time, so one more round never moves the others.
    """
    draw = random.Random(SEED).random
    picks = [[int(draw() * size) for _ in range(size)] for _ in range(RESAMPLES)]
    out = []
    for statistic in statistics:
        values = sorted(statistic(pick) for pick in picks)
        low, high = (values[round(q * (RESAMPLES - 1))] for q in (0.025, 0.975))
        out.append({"value": round(statistic(range(size)), 6), "low": round(low, 6), "high": round(high, 6)})
    return out


def interval(blocks: list[dict]) -> dict:
    totals = [b["total"] for b in blocks]
    (found,) = bootstrap(len(totals), lambda pick: mean([totals[i] for i in pick]))
    return {"low": found["low"], "high": found["high"]}


def versus(blocks: list[dict], best: dict) -> dict:
    """The change on the same blocks. Negative is faster."""
    before = {b["block"]: b["total"] for b in best["blocks"]}
    pairs = [(before[b["block"]], b["total"]) for b in blocks]
    seconds, percent = bootstrap(
        len(pairs),
        lambda pick: mean([pairs[i][1] - pairs[i][0] for i in pick]),
        lambda pick: 100 * (math.fsum(pairs[i][1] for i in pick) / math.fsum(pairs[i][0] for i in pick) - 1),
    )
    return {"round": best["id"], "blocks": len(pairs), "faster": sum(now < then for then, now in pairs), "seconds": seconds, "percent": percent}


def round_reference(readme: str) -> dict:
    rows = list(csv.DictReader(io.StringIO(contents(CHALLENGE, "benchmarks/rtx-pro-6000-20261124.csv", CHALLENGE_COMMIT))))
    blocks = []
    for r in rows:
        execution = float(r["guest_and_handoff_s"])
        admission = float(r["other_admission_s"])
        proving = float(r["gpu_proof_span_s"])
        total = float(r["ticket_to_root_s"])
        blocks.append(
            {
                "block": int(r["block"]),
                "total": total,
                "trials": [total],
                "verify": float(r["fresh_verify_s"]),
                "stages": {
                    "execution": execution,
                    "admission": admission,
                    "proving": proving,
                    "publication": round(total - execution - admission - proving, 6),
                },
                "build": r["release"],
                "guestSteps": int(r["guest_steps"]),
                "shards": int(r["cpu_shards"]),
                "leaves": int(r["leaves"]),
                "folds": int(r["folds"]),
                "rootBytes": int(r["root_bytes"]),
                "status": "accepted",
            }
        )
    stages = stated(readme, r"handoff took ([\d.]+) s, other admission ([\d.]+) s and GPU proving ([\d.]+) s")
    for key, said in zip(("execution", "admission", "proving"), stages, strict=True):
        agree(f"reference {key}", said, mean([b["stages"][key] for b in blocks]), 0.005)
    agree("reference mean", *stated(readme, r"averaged \*\*([\d.]+) s from ticket"), mean([b["total"] for b in blocks]), 0.005)
    agree("reference verify", *stated(readme, r"averaged a further ([\d.]+) s"), mean([b["verify"] for b in blocks]), 0.005)
    return {
        "id": "ref-20261124",
        "date": "2026-11-24",
        "label": "Reference release",
        "change": "The reference basket, timed on 24 November. Every ticket started with nothing prepared. It used two builds: the three largest blocks ran on the narrow driver, the other twelve on the wide one.",
        "hardware": "1x-pro6000",
        "mode": None,
        "links": [{"label": "stwo-zig #511", "url": f"{UPSTREAM}/pull/511"}],
        "boundary": "ticket",
        "wall": None,
        "diagnostic": False,
        "blocks": blocks,
    }


def research_round(research: str, *, rid: str, label: str, change: str, needles: tuple[str, ...], said: tuple[float, float], wall: float, repeats: dict[int, float]) -> dict:
    header, rows = find_table(research, *needles)
    col = {h: i for i, h in enumerate(header)}
    blocks = []
    for r in rows:
        total = float(r[1])
        block = block_id(r[0])
        again = [repeats[block]] if block in repeats else []
        entry = {"block": block, "total": total, "trials": [total, *again], "verify": float(r[2]), "status": "accepted"}
        if "Sampled peak (MiB)" in col:
            entry["peakMiB"] = float(r[col["Sampled peak (MiB)"]].replace(",", ""))
        blocks.append(entry)
    agree(f"{rid} mean", said[0], mean([b["total"] for b in blocks]), 0.0011)
    agree(f"{rid} verify", said[1], mean([b["verify"] for b in blocks]), 0.0011)
    return {
        "id": rid,
        "date": "2026-11-27",
        "label": label,
        "change": change,
        "hardware": "1x-pro6000",
        "mode": None,
        "links": [{"label": "stwo-zig #510", "url": f"{UPSTREAM}/pull/510"}],
        "boundary": "ticket",
        "wall": wall,
        "diagnostic": False,
        "blocks": blocks,
    }


def record(name: str) -> dict:
    return json.loads(contents(CHALLENGE, f"benchmarks/{name}.json", CHALLENGE_COMMIT))


def record_round(name: str, contract: dict) -> dict:
    """One complete basket from `benchmarks/`, held to the contract before it counts."""
    meta = RECORDS[name]
    data = record(name)
    pinned = {b["block"]: (b["input_sha256"], b["expected_output"]) for b in contract["blocks"]}
    blocks = []
    for b in data["blocks"]:
        if (b["input_sha256"], b["output"]) != pinned.get(b["block"]):
            sys.exit(f"{name}: block {b['block']} is not the contract's ticket and output")
        entry = {"block": b["block"], "total": b["ticket_to_root_s"], "trials": [b["ticket_to_root_s"]], "verify": b["fresh_verify_s"], "status": "accepted"}
        if "gpu" in b:
            entry["card"] = b["gpu"]
        if "admission_s" in b:
            entry |= {"admission": b["admission_s"], "gpuSpans": b["per_device_gpu_s"]}
        blocks.append(entry)
    count = next(v[1] for k, v in contract["hardware_classes"].items() if k == meta["hardware"])
    on_two = name.startswith("2x-")
    if count != (2 if on_two else data["devices"]) or "RTX PRO 6000 Blackwell" not in (data["hardware"] if on_two else data["gpu"]["name"]):
        sys.exit(f"{name}: not {meta['hardware']}")
    # The two records with a prover on each card have no receiver status: there, a block counts
    # by its own verification time and the contract's output.
    receiver = data.get("receiver")
    if receiver is None and not all(b["verify"] > 0 for b in blocks):
        sys.exit(f"{name}: a block was not verified")
    if receiver is not None and (receiver["status"], receiver["proofs"]) != ("FRESH_ISOLATED_CPU_ACCEPTED", BASKET):
        sys.exit(f"{name}: the receiver did not accept every root")
    if data.get("preinstalled_blocks", 0) != 0:
        sys.exit(f"{name}: blocks were installed before the clock started")
    average = mean([b["total"] for b in blocks])
    agree(f"{name} mean", data.get("ticket_to_root_mean_s", data.get("mean_ticket_to_root_s")), average)
    wall = data["first_ticket_to_last_root_s"]
    if "amortized_s_per_root" in data:
        agree(f"{name} time per root", data["amortized_s_per_root"], wall / BASKET)
    if "fresh_verify_mean_s" in data:
        agree(f"{name} verify", data["fresh_verify_mean_s"], mean([b["verify"] for b in blocks]))
    return {
        "id": meta["id"],
        "date": "2026-12-09",
        "label": meta["label"],
        "change": meta["change"],
        "hardware": meta["hardware"],
        "mode": meta.get("mode"),
        "links": [],
        "boundary": "ticket",
        # Elapsed, first ticket to last root. With a block on each card it is not 15 times the mean.
        "wall": wall,
        "diagnostic": False in (data.get("timing_qualified"), data.get("qualified_latency")),
        "blocks": blocks,
    }


def partial_overlap(rounds: list[dict]) -> dict:
    data = record("2x-rtx-pro-6000-20261209-dual-overlap15")
    blocks = [
        {
            "block": b["block"],
            "total": b["ticket_to_root_s"],
            "admission": b["admission_s"],
            "status": "accepted" if b["fresh_cpu_accepted"] else "unchecked",
        }
        for b in data["blocks"]
    ]
    agree("overlap mean", data["ticket_to_root_mean_s"], mean([b["total"] for b in blocks]))
    done = [b for b in blocks if b["status"] == "accepted"]
    agree("overlap checked", data["verified_at_snapshot"], len(done))
    best = min((r for r in rounds if r["hardware"] == "2x-pro6000"), key=lambda r: r["mean"])
    return {
        "id": "two-cards-overlap",
        "hardware": "2x-pro6000",
        "label": "Overlap",
        "change": "All 15 blocks have a root, but only 12 roots had been checked when it was recorded. The three unchecked ones are the largest blocks. The record names this version overlap and does not describe it.",
        "blocks": blocks,
        "versus": versus(done, best),
    }


def partial_5090() -> dict:
    data = record("2x-rtx-5090-20261209-basket")
    blocks = []
    for r in data["requests"]:
        if r["exit_code"] == 0:
            blocks.append({"block": r["block"], "total": r["ticket_to_root_s"], "verify": r["fresh_verify_s"], "status": "accepted"})
            continue
        why = "busy" if r["error"] == "WorkerBusy" else "memory" if re.fullmatch(r"GpuNative(MemoryPlan\w+|MainResidentExhausted)", r["error"]) else None
        if why is None:
            sys.exit(f"unknown failure {r['error']}")
        blocks.append({"block": r["block"], "total": None, "status": "failed", "why": why})
    agree("5090 blocks", data["completed"], sum(b["status"] == "accepted" for b in blocks))
    short = sum(b.get("why") == "memory" for b in blocks)
    busy = sum(b.get("why") == "busy" for b in blocks)
    return {
        "id": "two-5090s",
        "hardware": "2x-5090",
        "label": "Two RTX 5090s",
        "change": f"Two of 15 blocks were proven, one prover on each card. {short} ran out of GPU memory and {busy} found the card busy.",
        "blocks": blocks,
        "versus": None,
    }


def added_in(path: str) -> str:
    """The commit that first added a record. Its time is when the run was recorded."""
    found = json.loads(gh("api", f"repos/{CHALLENGE}/commits?path={path}&sha={CHALLENGE_COMMIT}&per_page=100"))
    return found[-1]["sha"]


def labels(items: list[dict]) -> list[dict]:
    return [{"name": l["name"], "color": l["color"].lstrip("#").upper(), "description": l.get("description") or ""} for l in items]


def pr_submission(number: int, public: bool) -> dict:
    """A challenge PR as one submission: its labels are the tracks it was filed under."""
    view = json.loads(gh("pr", "view", str(number), "-R", CHALLENGE, "--json", "number,title,url,createdAt,state,labels,headRefOid,author"))
    return {
        "id": f"pr-{number}",
        "kind": "pr",
        "number": number,
        "title": view["title"],
        "url": view["url"] if public else None,
        "createdAt": view["createdAt"],
        "state": view["state"].lower(),
        "labels": labels(view["labels"]),
        "head": view["headRefOid"],
        "engineBase": None,
        "authors": [author(view["author"]["login"])],
    }


def commit_submission(sha: str, public: bool, tags: list[dict]) -> dict:
    """A maintainer commit as one submission. Commits carry no labels."""
    view = json.loads(gh("api", f"repos/{CHALLENGE}/commits/{sha}"))
    return {
        "id": f"commit-{sha[:7]}",
        "kind": "commit",
        "number": None,
        "title": view["commit"]["message"].splitlines()[0],
        "url": view["html_url"] if public else None,
        "createdAt": view["commit"]["committer"]["date"],
        "state": "merged",
        "labels": tags,
        "head": sha,
        "engineBase": None,
        "authors": [author(view["author"]["login"])],
    }


def engine_base(research: str) -> str:
    """The stwo-zig commit a PR's patch applies to, which need not be the starter pin."""
    found = re.findall(r"^base=([0-9a-f]{40})$", research, re.MULTILINE)
    if len(set(found)) != 1:
        sys.exit(f"expected one engine base in research.md, found {found}")
    return found[0]


def first_reported(number: int, needles: tuple[str, ...]) -> str:
    """When a run's table first appeared in the PR: the date of the earliest commit that has it."""
    for c in json.loads(gh("api", f"repos/{CHALLENGE}/pulls/{number}/commits")):
        text = contents(CHALLENGE, "research.md", c["sha"])
        if any(all(any(n in h for h in head) for n in needles) for head, _ in tables(text)):
            return c["commit"]["committer"]["date"]
    sys.exit(f"no commit on PR #{number} reports {needles}")


def check_known() -> None:
    """Every file in benchmarks/ is a round, or has a written reason not to be."""
    listed = json.loads(gh("api", f"repos/{CHALLENGE}/contents/benchmarks?ref={CHALLENGE_COMMIT}"))
    names = {pathlib.PurePath(item["name"]).stem for item in listed}
    if names != {*RECORDS, *NOT_SCORED}:
        sys.exit(f"benchmarks/ and this script disagree on: {sorted(names ^ {*RECORDS, *NOT_SCORED})}")


def check_clean(text: str) -> None:
    """Nothing internal, whatever a record gains later."""
    for pattern in (r"\b[0-9a-f]{64}\b", r"\b\d{1,3}(?:\.\d{1,3}){3}\b", r"(?i)runpod|\bpod\b|fleet-|worker-|\.internal\b|\bssh\b", r'"pid"', r"/(?:workspace|bench|home|root|Users)/"):
        if found := re.search(pattern, text):
            sys.exit(f"internal detail in the snapshot: {found.group()!r}")
    if "/stwo-ethereum-challenge/" in text and '"repoPublic":false' in text:
        sys.exit("the snapshot links into a private repository")


def main() -> None:
    check_known()
    public = gh("api", f"repos/{CHALLENGE}", "--jq", ".private").strip() == "false"
    contract = json.loads(contents(CHALLENGE, "challenge.json", CHALLENGE_COMMIT))
    readme = contents(CHALLENGE, "README.md", CHALLENGE_COMMIT)
    research = contents(CHALLENGE, "research.md", PR6_HEAD)
    pr6 = pr_submission(6, public) | {"engineBase": engine_base(research)}
    if pr6["head"] != PR6_HEAD:
        sys.exit(f"PR #6 moved to {pr6['head']}: review its report, then update PR6_HEAD")
    run_a = ("Ticket to root", "CPU verification", "Root SHA-256")
    run_b = ("Ticket to root (s)", "Sampled peak (MiB)")
    # The same build also proved its two hardest blocks on their own.
    alone = {block_id(r[0]): float(r[1].removesuffix(" s")) for r in find_table(research, "Target block", "Ticket to root")[1]}
    rounds = [
        round_reference(readme),
        research_round(
            research,
            rid="pr6-1",
            label="One build, guarded cap",
            change="Uses one build for all 15 blocks, keeps less in GPU memory between stages and sizes its buffers to the work. The card is held to 90 GiB. Every root was accepted, but it is slower than the two-build reference.",
            needles=run_a,
            said=tuple(stated(research, r"Arithmetic mean, all 15 blocks \| ([\d.]+) s \| ([\d.]+) s")),
            wall=stated(research, r"The first ticket to the last root took (827[\d.]+) s")[0],
            repeats={},
        ),
        research_round(
            research,
            rid="pr6-2",
            label="Unified admission fit",
            change="Same method as the first run; the report does not say what made it faster. Still one build, with the card held to 90 GiB. The two hardest blocks were also timed on their own.",
            needles=run_b,
            said=tuple(stated(research, r"Mean ticket-to-root time was ([\d.]+) s and mean fresh CPU verification took ([\d.]+) s")),
            wall=stated(research, r"The first ticket to the last root took (541[\d.]+) s")[0],
            repeats=alone,
        ),
    ]
    reference = commit_submission(
        added_in("benchmarks/rtx-pro-6000-20261124.csv"), public, [{"name": "reference", "color": "6B7280", "description": "Maintainer reference basket"}]
    )
    submissions = [reference, pr6]
    rounds[0] |= {"submission": reference["id"], "recordedAt": reference["createdAt"]}
    rounds[1] |= {"submission": pr6["id"], "recordedAt": first_reported(6, run_a)}
    rounds[2] |= {"submission": pr6["id"], "recordedAt": first_reported(6, run_b)}
    for name in RECORDS:
        by = commit_submission(added_in(f"benchmarks/{name}.json"), public, [])
        submissions.append(by)
        rounds.append(record_round(name, contract) | {"submission": by["id"], "recordedAt": by["createdAt"]})
    if record("2x-rtx-pro-6000-20261209-basket")["workers"][0]["assets"] != record("2x-rtx-pro-6000-20261209-numa")["workers"][0]["assets"]:
        sys.exit("the pinned run on two cards did not use the same builds")

    contracted = sorted(b["block"] for b in contract["blocks"])
    by_id = {s["id"]: s for s in submissions}
    rounds.sort(key=lambda r: r["recordedAt"])
    best: dict[str, dict] = {}
    for r in rounds:
        if sorted(b["block"] for b in r["blocks"]) != contracted or len(contracted) != BASKET:
            sys.exit(f"{r['id']}: not the contract's {BASKET} blocks")
        r["authors"] = by_id[r["submission"]]["authors"]
        r["mean"] = round(mean([b["total"] for b in r["blocks"]]), 6)
        r["interval"] = interval(r["blocks"])
        # Hardware classes never mix, and a run that is not merged is measured but never the one to beat.
        record_holder = best.get(r["hardware"])
        r["versus"] = None if record_holder is None else versus(r["blocks"], record_holder)
        if by_id[r["submission"]]["state"] == "merged" and (record_holder is None or r["mean"] < record_holder["mean"]):
            best[r["hardware"]] = r

    partial = []
    for name, run in (("2x-rtx-5090-20261209-basket", partial_5090()), ("2x-rtx-pro-6000-20261209-dual-overlap15", partial_overlap(rounds))):
        by = commit_submission(added_in(f"benchmarks/{name}.json"), public, [])
        partial.append(run | {"recordedAt": by["createdAt"], "authors": by["authors"]})

    repo_labels = json.loads(gh("label", "list", "-R", CHALLENGE, "--json", "name,color,description", "--limit", "100"))
    tracks = [l for l in labels(repo_labels) if l["name"].startswith("track:")]
    # Guest steps from the reference basket: the work each block makes the prover do.
    steps = {b["block"]: b["guestSteps"] for b in next(r for r in rounds if r["id"] == "ref-20261124")["blocks"]}
    for s in submissions:
        del s["authors"]
    snapshot = {
        "source": {
            "challenge": f"https://github.com/{CHALLENGE}",
            "repoPublic": public,
            "commit": CHALLENGE_COMMIT,
            "upstream": contract["upstream"],
            "starterCommit": contract["starter_commit"],
            "metric": contract["metric"],
        },
        "statistics": {
            "label": f"95% interval across the {BASKET} blocks",
            "method": "Percentile bootstrap of the mean. Blocks are drawn with replacement; a change is drawn as pairs of the same block. It does not cover run-to-run noise.",
            "level": 0.95,
            "resamples": RESAMPLES,
            "seed": SEED,
        },
        "hardware": "1× NVIDIA RTX PRO 6000 Blackwell",
        "classes": [{"id": k, "gpu": v[0], "count": v[1]} for k, v in contract["hardware_classes"].items()],
        "blocks": [
            {"block": b["block"], "transactions": b["transactions"], "gasUsed": b["gas_used"], "bytes": b["bytes"], "guestSteps": steps[b["block"]]}
            for b in contract["blocks"]
        ],
        "tracks": tracks,
        "submissions": sorted(submissions, key=lambda s: s["createdAt"]),
        "rounds": rounds,
        "partial": partial,
    }
    text = json.dumps(snapshot, separators=(",", ":"), ensure_ascii=False) + "\n"
    check_clean(text)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(text)
    for r in rounds:
        v = r["versus"]
        change = "first" if v is None else "{value:+.1f}% [{low:+.1f}, {high:+.1f}]".format(**v["percent"]) + f" vs {v['round']}, {v['faster']}/15 faster"
        print(f"{r['recordedAt']} {r['hardware']:>10} {r['id']:>20} {r['authors'][0]['login']:>14} {by_id[r['submission']]['state']:>6} {r['mean']:7.3f} s [{r['interval']['low']:.2f}, {r['interval']['high']:.2f}]  {change}")
    for p in partial:
        print(f"{p['recordedAt']} {p['hardware']:>10} {p['id']:>20} partial, {sum(b['status'] == 'accepted' for b in p['blocks'])}/15", p["versus"] and p["versus"]["percent"])
    print(f"-> {OUT} ({OUT.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
