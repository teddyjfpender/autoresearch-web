#!/usr/bin/env python3
"""Snapshot the Stwo Ethereum challenge and its RTX PRO 6000 history into the site's content.

    python3 -I scripts/import-stwo-ethereum.py

Needs the GitHub CLI (`gh`), signed in; both repositories are public. Every number comes from a
published source, read at a pinned commit or from a named PR comment:

- the challenge contract (`challenge.json`) and the November 24 reference basket
  (`benchmarks/rtx-pro-6000-20261124.csv`), which splits each block's ticket-to-root time into
  guest execution, other admission and GPU proving;
- the two unified-build baskets reported in challenge PR #6 (`research.md` at its head).

Only complete baskets are kept: all 15 blocks, timed from ticket to root. Earlier single-card runs on
stwo-zig PRs covered fewer blocks and timed warm proving only, so they are not comparable.

Each round's table is found by its header, so a later edit that changes a table fails loudly here
rather than importing the wrong column.
"""

import csv
import io
import json
import pathlib
import re
import subprocess
import sys

CHALLENGE = "starknet-innovation/stwo-ethereum-challenge"
CHALLENGE_COMMIT = "822f247a8de9d993bc7b90204dd34a296ee9fab6"
PR6_HEAD = "3707aceab2e88d5866bca21b639e196e1bf78ab3"
OUT = pathlib.Path(__file__).resolve().parent.parent / "apps/web/src/data/content/stwo-ethereum/board.json"


def gh(*args: str) -> str:
    return subprocess.run(["gh", *args], capture_output=True, text=True, check=True).stdout


def contents(repo: str, path: str, ref: str) -> str:
    return gh("api", f"repos/{repo}/contents/{path}?ref={ref}", "-H", "Accept: application/vnd.github.raw")


def pr(repo: str, number: int) -> dict:
    return json.loads(gh("pr", "view", str(number), "-R", repo, "--json", "url,body,comments,author"))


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


def round_reference() -> dict:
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
                "rootSha": r["root_sha256"],
                "status": "accepted",
            }
        )
    return {
        "id": "ref-20261124",
        "date": "2026-11-24",
        "label": "Reference release",
        "change": "The challenge's reference: the live GPU service as the resident operator path (stwo-zig #507 to #511). Every ticket starts with zero preinstalled blocks. Two builds: the three largest blocks used the narrow driver, the other twelve the wide one.",
        "source": f"https://github.com/{CHALLENGE}/blob/{CHALLENGE_COMMIT}/benchmarks/rtx-pro-6000-20261124.csv",
        "authors": [author(gh("api", f"repos/{CHALLENGE}/commits/{CHALLENGE_COMMIT}", "--jq", ".author.login").strip())],
        "commit": None,
        "boundary": "ticket",
        "blocks": blocks,
    }


def research_round(research: str, by: str, *, rid: str, label: str, change: str, commit: str, needles: tuple[str, ...]) -> dict:
    header, rows = find_table(research, *needles)
    col = {h: i for i, h in enumerate(header)}
    blocks = []
    for r in rows:
        total = float(r[1])
        entry = {"block": block_id(r[0]), "total": total, "trials": [total], "verify": float(r[2]), "status": "accepted"}
        if "Root SHA-256" in col:
            entry["rootSha"] = r[col["Root SHA-256"]].strip("`")
        if "Sampled peak (MiB)" in col:
            entry["peakMiB"] = float(r[col["Sampled peak (MiB)"]].replace(",", ""))
        blocks.append(entry)
    return {
        "id": rid,
        "date": "2026-11-27",
        "label": label,
        "change": change,
        "source": f"https://github.com/{CHALLENGE}/blob/{PR6_HEAD}/research.md",
        "authors": [author(by)],
        "commit": commit,
        "boundary": "ticket",
        "blocks": blocks,
    }


def labels(items: list[dict]) -> list[dict]:
    return [{"name": l["name"], "color": l["color"].lstrip("#").upper(), "description": l.get("description") or ""} for l in items]


def pr_submission(number: int) -> dict:
    """A challenge PR as one submission: its labels are the tracks it was filed under."""
    view = json.loads(gh("pr", "view", str(number), "-R", CHALLENGE, "--json", "number,title,url,createdAt,state,labels,headRefOid"))
    return {
        "id": f"pr-{number}",
        "kind": "pr",
        "number": number,
        "title": view["title"],
        "url": view["url"],
        "createdAt": view["createdAt"],
        "state": view["state"].lower(),
        "labels": labels(view["labels"]),
        "head": view["headRefOid"],
        "engineBase": None,
    }


def commit_submission(sha: str) -> dict:
    """A maintainer commit as one submission. Commits carry no labels; it is the reference."""
    view = json.loads(gh("api", f"repos/{CHALLENGE}/commits/{sha}"))
    return {
        "id": f"commit-{sha[:7]}",
        "kind": "commit",
        "number": None,
        "title": view["commit"]["message"].splitlines()[0],
        "url": view["html_url"],
        "createdAt": view["commit"]["author"]["date"],
        "state": "merged",
        "labels": [{"name": "reference", "color": "6B7280", "description": "Maintainer reference basket"}],
        "head": sha,
        "engineBase": None,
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


def main() -> None:
    contract = json.loads(contents(CHALLENGE, "challenge.json", CHALLENGE_COMMIT))
    research = contents(CHALLENGE, "research.md", PR6_HEAD)
    pr6_author = pr(CHALLENGE, 6)["author"]["login"]
    pr6 = pr_submission(6) | {"engineBase": engine_base(research)}
    if pr6["head"] != PR6_HEAD:
        sys.exit(f"PR #6 moved to {pr6['head']}: review its report, then update PR6_HEAD")
    reference = commit_submission(CHALLENGE_COMMIT)
    run_a = ("Ticket to root", "CPU verification", "Root SHA-256")
    run_b = ("Ticket to root (s)", "Sampled peak (MiB)")
    rounds = [
        round_reference(),
        research_round(
            research,
            pr6_author,
            rid="pr6-d6c7d12f",
            label="One build, guarded cap",
            change="One unified build for all 15 blocks (stwo-zig #510) under an external guard that holds the card to 90 GiB. All 15 roots accepted, slower than the two-build reference.",
            commit="d6c7d12f",
            needles=run_a,
        ),
        research_round(
            research,
            pr6_author,
            rid="pr6-2fc84f1b",
            label="Unified admission fit",
            change="Sized exchange storage for the installed concurrency, kept CPU MAIN columns compact across stages and placed PCS scratch inside the original grant. One cold service produced all 15 roots under the same guard.",
            commit="2fc84f1b",
            needles=run_b,
        ),
    ]
    rounds[0] |= {"submission": reference["id"], "recordedAt": reference["createdAt"]}
    rounds[1] |= {"submission": pr6["id"], "recordedAt": first_reported(6, run_a)}
    rounds[2] |= {"submission": pr6["id"], "recordedAt": first_reported(6, run_b)}
    rounds.sort(key=lambda r: r["recordedAt"])
    repo_labels = json.loads(gh("label", "list", "-R", CHALLENGE, "--json", "name,color,description", "--limit", "100"))
    tracks = [l for l in labels(repo_labels) if l["name"].startswith("track:")]
    # Guest steps from the reference basket: the work each block makes the prover do.
    steps = {b["block"]: b["guestSteps"] for b in next(r for r in rounds if r["id"] == "ref-20261124")["blocks"]}
    snapshot = {
        "source": {
            "challenge": f"https://github.com/{CHALLENGE}",
            "commit": CHALLENGE_COMMIT,
            "upstream": contract["upstream"],
            "starterCommit": contract["starter_commit"],
            "metric": contract["metric"],
        },
        "hardware": "1× NVIDIA RTX PRO 6000 Blackwell",
        "classes": [{"id": k, "gpu": v[0], "count": v[1]} for k, v in contract["hardware_classes"].items()],
        "blocks": [
            {"block": b["block"], "transactions": b["transactions"], "gasUsed": b["gas_used"], "bytes": b["bytes"], "guestSteps": steps[b["block"]]}
            for b in contract["blocks"]
        ],
        "tracks": tracks,
        "submissions": [reference, pr6],
        "rounds": rounds,
    }
    known = {b["block"] for b in snapshot["blocks"]}
    for r in rounds:
        stray = {b["block"] for b in r["blocks"]} - known
        if stray:
            sys.exit(f"{r['id']}: blocks outside the contract: {sorted(stray)}")
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(snapshot, separators=(",", ":")) + "\n")
    for r in rounds:
        done = [b for b in r["blocks"] if b["status"] == "accepted"]
        print(f"{r['recordedAt']} {r['submission']:>14} {r['id']:>14} {','.join(a['login'] for a in r['authors']):>14} {r['boundary']:>6} {len(done):>2}/15  mean {sum(b['total'] for b in done) / len(done):7.3f} s")
    print(f"-> {OUT} ({OUT.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
