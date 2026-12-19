import hashlib
import json
import os
from pathlib import Path
import platform
import shutil
from statistics import median
import subprocess
import sys
from tempfile import TemporaryDirectory
import time


ROOT = Path(__file__).resolve().parents[2]
RUNNER = Path(__file__).with_name("parallel-cli.cjs")
REFERENCE = ROOT / "benchmarks/rust-core/combined-cli-summary-2026-12-17.json"
THREADS = (1, 2, 4)
RUNS = 5


def measure(node, corpus, threads, report_path, expected_sha, rss_multiplier):
    argv = [
        node, str(RUNNER), str(threads), "--files", str(ROOT / corpus),
        "--extensions", "ts", "--minimum-tokens", "50", "--format", "ai",
        "--no-config", "--no-gitignore", "--no-fail-on-violation",
    ]
    with report_path.open("wb") as report:
        start = time.monotonic()
        pid = os.posix_spawn(
            node, argv, os.environ, file_actions=[(os.POSIX_SPAWN_DUP2, report.fileno(), 1)],
        )
        _, status, usage = os.wait4(pid, 0)
        elapsed_ms = (time.monotonic() - start) * 1000
    code = os.waitstatus_to_exitcode(status)
    if code != 0:
        raise RuntimeError(f"{corpus}, {threads} threads: CLI exited with {code}")
    with report_path.open("rb") as report:
        digest = hashlib.file_digest(report, "sha256").hexdigest()
    if digest != expected_sha:
        raise RuntimeError(f"{corpus}, {threads} threads: unexpected report hash {digest}")
    return {
        "elapsedMs": round(elapsed_ms, 2),
        "peakRssBytes": usage.ru_maxrss * rss_multiplier,
    }


def benchmark(node, row, report_path, rss_multiplier):
    corpus = row["corpus"]
    expected_sha = row["tsrs-rust-core"]["sha256"]
    samples = {str(n): [] for n in THREADS}
    for threads in THREADS:
        measure(node, corpus, threads, report_path, expected_sha, rss_multiplier)
    for i in range(RUNS):
        order = THREADS[i % len(THREADS):] + THREADS[:i % len(THREADS)]
        for threads in order:
            samples[str(threads)].append(
                measure(node, corpus, threads, report_path, expected_sha, rss_multiplier)
            )

    metrics = {}
    for threads, runs in samples.items():
        metrics[threads] = {
            "elapsedMedianMs": median(run["elapsedMs"] for run in runs),
            "peakRssMedianBytes": median(run["peakRssBytes"] for run in runs),
            "samples": runs,
        }
    summary = ", ".join(
        f'{threads}: {m["elapsedMedianMs"]:.2f} ms / {m["peakRssMedianBytes"]/2**20:.1f} MiB'
        for threads, m in metrics.items()
    )
    print(f"{corpus}: {summary}", file=sys.stderr, flush=True)
    return {"corpus": corpus, "reportSha256": expected_sha, "threads": metrics}


def main():
    system = platform.system()
    node = shutil.which("node")
    if system not in ("Darwin", "Linux") or node is None:
        raise RuntimeError("The benchmark requires Node.js and macOS or Linux")
    # wait4 reports bytes on macOS and KiB on Linux.
    rss_multiplier = 1 if system == "Darwin" else 1024
    reference = json.loads(REFERENCE.read_text())
    with TemporaryDirectory(prefix="clone-alert-parallel-") as directory:
        report_path = Path(directory) / "report.ai"
        results = [benchmark(node, row, report_path, rss_multiplier) for row in reference["results"]]
    data = {
        "environment": {
            "node": subprocess.check_output([node, "--version"], text=True).strip(),
            "platform": platform.platform(),
            "cpu": subprocess.check_output(
                [node, "-p", 'require("node:os").cpus()[0].model'], text=True,
            ).strip(),
            "tsrsScanner": reference["tsrsScanner"],
            "rustCoreCommit": reference["rustCoreCommit"],
        },
        "runs": RUNS,
        "warmups": 1,
        "results": results,
    }
    print(json.dumps(data, indent=2))


if __name__ == "__main__":
    main()
