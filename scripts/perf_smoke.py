#!/usr/bin/env python3
"""Measure NFR-10 summary and history latency using a synthetic @moneylog.test user."""

from __future__ import annotations

import argparse
import json
import math
import os
import platform
import statistics
import sys
import time
import urllib.error
import urllib.parse
import urllib.request


REQUESTS_PER_ENDPOINT = 50
P95_LIMIT_MS = 500.0
EXPECTED_HISTORY_TOTAL = 2_000


class SameHostRedirect(urllib.request.HTTPRedirectHandler):
    def __init__(self, original_host: str):
        super().__init__()
        self.original_host = original_host

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if urllib.parse.urlsplit(newurl).hostname != self.original_host:
            raise urllib.error.URLError("cross-host redirect refused")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def validate_target(raw_url: str, allow_cloud_run: bool) -> tuple[str, str]:
    parsed = urllib.parse.urlsplit(raw_url)
    host = (parsed.hostname or "").lower()
    if parsed.scheme not in {"http", "https"} or not host or parsed.username or parsed.password or parsed.query or parsed.fragment:
        raise ValueError("PERF_BASE_URL must be a plain HTTP(S) origin without credentials, query or fragment.")
    if parsed.path not in {"", "/"}:
        raise ValueError("PERF_BASE_URL must not contain a path.")
    if host in {"localhost", "127.0.0.1", "::1"}:
        return raw_url.rstrip("/"), host
    if allow_cloud_run and parsed.scheme == "https" and host.endswith(".run.app"):
        return raw_url.rstrip("/"), host
    raise ValueError("Remote targets are refused by default; use a loopback API, or the explicit --allow-cloud-run flag for a later Cloud Run measurement.")


def nearest_rank(values: list[float], fraction: float) -> float:
    ordered = sorted(values)
    return ordered[max(0, math.ceil(fraction * len(ordered)) - 1)]


def read_json(opener: urllib.request.OpenerDirector, url: str, method: str = "GET", payload: dict | None = None) -> tuple[int, bytes]:
    body = None if payload is None else json.dumps(payload).encode("utf-8")
    headers = {"Accept": "application/json"}
    if body is not None:
        headers["Content-Type"] = "application/json"
    request = urllib.request.Request(url, data=body, headers=headers, method=method)
    with opener.open(request, timeout=15) as response:
        return response.status, response.read()


def measure_endpoint(opener: urllib.request.OpenerDirector, base_url: str, endpoint: str) -> list[float]:
    samples: list[float] = []
    for index in range(REQUESTS_PER_ENDPOINT):
        started = time.perf_counter_ns()
        status, content = read_json(opener, f"{base_url}{endpoint}")
        elapsed_ms = (time.perf_counter_ns() - started) / 1_000_000
        if status != 200:
            raise RuntimeError(f"{endpoint} request {index + 1} returned HTTP {status}.")
        try:
            payload = json.loads(content)
        except (UnicodeDecodeError, json.JSONDecodeError) as error:
            raise RuntimeError(f"{endpoint} request {index + 1} returned invalid JSON.") from error
        if endpoint == "/api/transactions" and index == 0 and payload.get("total") != EXPECTED_HISTORY_TOTAL:
            raise RuntimeError(f"History endpoint reported {payload.get('total')!r} records; expected {EXPECTED_HISTORY_TOTAL}.")
        samples.append(elapsed_ms)
    return samples


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--allow-cloud-run", action="store_true", help="permit an HTTPS *.run.app target for the later post-deploy measurement")
    args = parser.parse_args()

    base_url = os.environ.get("PERF_BASE_URL", "http://127.0.0.1:3000").strip()
    email = os.environ.get("PERF_EMAIL", "").strip().lower()
    password = os.environ.get("PERF_PASSWORD", "")
    if not email.endswith(".test") or "@" not in email:
        print("FAIL: PERF_EMAIL must be a synthetic .test account.")
        return 1
    if len(password) < 12:
        print("FAIL: set PERF_PASSWORD (12+ characters); its value is never printed.")
        return 1

    try:
        base_url, host = validate_target(base_url, args.allow_cloud_run)
    except ValueError as error:
        print(f"FAIL: {error}")
        return 1

    print(f"SYSTEM os={platform.platform()} python={platform.python_version()} cpu={platform.processor() or platform.machine()} logical_cpus={os.cpu_count()}")
    print(f"TARGET host={host} requests_per_endpoint={REQUESTS_PER_ENDPOINT} p95_limit_ms={P95_LIMIT_MS:.0f}")
    opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(), SameHostRedirect(host))
    try:
        status, _ = read_json(opener, f"{base_url}/api/auth/login", "POST", {"email": email, "password": password})
        if status != 200:
            raise RuntimeError(f"Login returned HTTP {status}.")
    except (urllib.error.URLError, TimeoutError, RuntimeError) as error:
        print(f"FAIL: sign-in failed ({error}).")
        return 1

    results: dict[str, list[float]] = {}
    for endpoint in ("/api/summary", "/api/transactions"):
        try:
            samples = measure_endpoint(opener, base_url, endpoint)
        except (urllib.error.URLError, TimeoutError, RuntimeError) as error:
            print(f"FAIL: {endpoint} measurement failed ({error}).")
            return 1
        results[endpoint] = samples
        p50 = statistics.median(samples)
        p95 = nearest_rank(samples, 0.95)
        maximum = max(samples)
        verdict = "PASS" if p95 < P95_LIMIT_MS else "FAIL"
        print(f"{verdict} endpoint={endpoint} count={len(samples)} p50_ms={p50:.2f} p95_ms={p95:.2f} max_ms={maximum:.2f}")

    passed = all(nearest_rank(values, 0.95) < P95_LIMIT_MS for values in results.values())
    print(f"RESULT={'PASS' if passed else 'FAIL'} AC-87 (both endpoint p95 values < {P95_LIMIT_MS:.0f} ms)")
    return 0 if passed else 1


if __name__ == "__main__":
    sys.exit(main())
