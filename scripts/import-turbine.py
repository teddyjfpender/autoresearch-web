#!/usr/bin/env python3
"""Snapshot the axial-turbine research repository into the site's content.

The turbine repository has no public remote yet, so the site reads a pinned snapshot instead
of fetching it live. Re-run after new submissions:

    python3 -I scripts/import-turbine.py /path/to/axial-turbine-autoresearch
"""

import json
import pathlib
import re
import subprocess
import sys

# Short names for designs whose README headings are long descriptions.
TITLES = {
    "open-wide-confirmed-control": "Wide runner, confirmed controls",
    "open-track-incumbent": "Matched open-track reference",
    "short-hub-loaded-moderate": "Moderate-loaded short hub",
    "short-hub-mild-speed": "Mild-speed short hub",
    "simple-axial-short-hub": "Short-hub four-blade",
}

OUT = pathlib.Path(__file__).resolve().parent.parent / "apps/web/src/data/content/turbine/axial-turbine.json"


def git(repo: pathlib.Path, *args: str) -> str:
    return subprocess.run(["git", "-C", str(repo), *args], capture_output=True, text=True, check=True).stdout.strip()


def title(readme: pathlib.Path, fallback: str) -> str:
    if readme.exists():
        for line in readme.read_text().splitlines():
            if line.startswith("# "):
                return line[2:].strip()
    return fallback.replace("-", " ").capitalize()


def main(repo: pathlib.Path) -> None:
    index = json.loads((repo / "submissions/index.json").read_text())
    admitted = {item["submission_id"] for item in index["admitted"]}
    designs = []
    for folder in sorted((repo / "submissions").iterdir()):
        proposal_path = folder / "proposal.json"
        if not proposal_path.exists():
            continue
        proposal = json.loads(proposal_path.read_text())
        result_path = folder / "result.json"
        result = json.loads(result_path.read_text()) if result_path.exists() else None
        kwh = None
        if result is not None:
            kwh = result.get("annual_net_dc_kwh")
            if kwh is None and isinstance(result.get("annual"), dict):
                kwh = result["annual"].get("net_dc_kwh")
        # When the folder was last changed in the research repository: the design's date.
        changed = git(repo, "log", "-1", "--format=%cI", "--", str(folder.relative_to(repo)))
        policy = proposal.get("policy") or {}
        rpms = [value for knot in policy.get("rpm_by_knot", []) for value in knot]
        status = (
            "admitted"
            if folder.name in admitted
            else "unscored"
            if result is None
            else "not_admitted"
        )
        designs.append(
            {
                "id": folder.name,
                "title": TITLES.get(folder.name) or title(folder / "README.md", folder.name),
                "status": status,
                "reason": None
                if status == "admitted" or result is None
                else (result.get("reason") or result.get("status")),
                "track": (result or {}).get("CFD_track"),
                "parent": (result or {}).get("parent_submission_id"),
                "submittedAt": (result or {}).get("submitted_at_utc") or changed or None,
                "annualKwh": kwh,
                "runnerMassKg": (result or {}).get("solid_runner_mass_kg"),
                "maxStressPa": (result or {}).get("maximum_model_stress_pa"),
                "minClearanceM": (result or {}).get("minimum_deformed_nodal_radial_clearance_m"),
                "comparison": (result or {}).get("comparison"),
                "rpm": {"min": min(rpms), "max": max(rpms)} if rpms else None,
                "design": proposal["design"],
            }
        )

    readme = (repo / "README.md").read_text()
    target = re.search(r"long-term target\s+is \*\*([\d,]+) kWh/year", readme)
    resource = re.search(r"resource is ([\d,.]+) kWh/year", readme)
    snapshot = {
        "repositoryCommit": git(repo, "rev-parse", "HEAD"),
        "importedFrom": "axial-turbine-autoresearch",
        "targetKwh": float(target.group(1).replace(",", "")) if target else 8000,
        "resourceKwh": float(resource.group(1).replace(",", "")) if resource else None,
        "referenceSubmission": index.get("active_screening_reference_submission")
        or index.get("screening_reference_submission"),
        "designs": designs,
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(snapshot, indent=2) + "\n")
    print(f"{len(designs)} designs -> {OUT}")


if __name__ == "__main__":
    main(pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "../axial-turbine-autoresearch").resolve())
