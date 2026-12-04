"""Accuracy test for the AI Knowledge Assistant.

Runs every question in assistant_cases.json against a running OBKDS backend and
checks the answer against the known correct value from the sample documents.

    python eval/assistant_eval.py                       # http://localhost:8000
    python eval/assistant_eval.py http://localhost:8080 # through the Docker frontend
    python eval/assistant_eval.py --verbose             # print every answer

Re-run it after any change to search.py to see if accuracy went up or down.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import httpx

CASES = json.loads((Path(__file__).parent / "assistant_cases.json").read_text(encoding="utf-8"))
NOT_FOUND_MARKERS = ("could not find", "no information", "not covered", "doesn't cover", "does not cover")


def check(case: dict, ans: dict) -> tuple[bool, str]:
    text = ans["answer"]
    low = text.lower()
    not_found = any(m in low for m in NOT_FOUND_MARKERS)
    if case.get("expect_not_found"):
        return (not_found, "" if not_found else "should have said not found")
    if not_found:
        return False, "said not found"
    missing = [e for e in case.get("expect_all", []) if e.lower() not in low]
    if missing:
        return False, f"missing {missing}"
    if case.get("expect_first_line"):
        first = next((line for line in text.splitlines() if line.strip() and not line.endswith(":")), "")
        if not all(e.lower() in first.lower() for e in case["expect_first_line"]):
            return False, f"first line should contain {case['expect_first_line']}"
    if case.get("expect_warning") and not ans["warnings"]:
        return False, "expected a warning"
    return True, ""


def main() -> None:
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    verbose = "--verbose" in sys.argv
    base = (args[0] if args else "http://localhost:8000").rstrip("/")
    with httpx.Client(base_url=base, timeout=60) as client:
        token = client.post("/api/auth/login", json={"email": "admin@obkds.com", "password": "Admin@123"}).json()["access_token"]
        client.headers["Authorization"] = f"Bearer {token}"
        passed = 0
        by_kind: dict[str, list[bool]] = {}
        for case in CASES:
            ans = client.post("/api/assistant/ask", json={"question": case["q"], "history": case.get("history", [])}).json()
            ok, why = check(case, ans)
            passed += ok
            by_kind.setdefault(case["kind"], []).append(ok)
            mark = "PASS" if ok else "FAIL"
            print(f"{mark} #{case['id']:>2} [{case['kind']}] {case['q']}" + (f"  -> {why}" if why else ""))
            if verbose or not ok:
                print("      " + ans["answer"].replace("\n", "\n      ")[:600])
                for w in ans["warnings"]:
                    print(f"      ! {w}")
                print(f"      confidence={ans['confidence']}")
        print(f"\nAccuracy: {passed}/{len(CASES)} = {passed / len(CASES):.0%}")
        for kind, results in sorted(by_kind.items()):
            print(f"  {kind:<14} {sum(results)}/{len(results)}")


if __name__ == "__main__":
    main()
