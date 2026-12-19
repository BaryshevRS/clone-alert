import ctypes
import hashlib
import json
import os
from pathlib import Path
import platform
import shutil
import signal
from statistics import median
import subprocess
import sys
from tempfile import TemporaryDirectory
from threading import Event, Thread
import time


ROOT = Path(__file__).resolve().parents[2]
CLI = ROOT / "benchmarks/oxc-tokenizer/cli.cjs"
REFERENCE = ROOT / "benchmarks/rust-core/normalize-2026-12-17.json"
ENGINES = ("typescript", "typescript-rust-core", "tsrs-rust-core")
RUNS = 3
MAX_HEAP_MIB = 640
MAX_RSS_MIB = 896
TIMEOUT_SECONDS = 20


def guard_process(pid, stopped, failure, read_process_info):
    task_info = (ctypes.c_uint64 * 12)()  # macOS proc_taskinfo
    deadline = time.monotonic() + TIMEOUT_SECONDS
    while not stopped.wait(0.1):
        length = read_process_info(pid, 4, 0, task_info, ctypes.sizeof(task_info))  # PROC_PIDTASKINFO
        if length == ctypes.sizeof(task_info) and task_info[1] > MAX_RSS_MIB * 2**20:
            failure.append(f"exceeded {MAX_RSS_MIB} MiB RSS")
        elif time.monotonic() >= deadline:
            failure.append(f"exceeded {TIMEOUT_SECONDS} s")
        if failure:
            try:
                os.kill(pid, signal.SIGKILL)
            except ProcessLookupError:
                pass
            return


def measure(node, engine, row, options, report_path, log_path, read_process_info):
    corpus = row["corpus"]
    argv = [
        node, f"--max-old-space-size={MAX_HEAP_MIB}", str(CLI), engine,
        "--files", str(ROOT / corpus), "--minimum-tokens", str(row["minimumTokens"]), *options,
    ]
    with report_path.open("wb") as report, log_path.open("wb") as log:
        start = time.monotonic()
        pid = os.posix_spawn(node, argv, os.environ, file_actions=[
            (os.POSIX_SPAWN_DUP2, report.fileno(), 1),
            (os.POSIX_SPAWN_DUP2, log.fileno(), 2),
        ])
        stopped = Event()
        failure = []
        guard = Thread(target=guard_process, args=(pid, stopped, failure, read_process_info))
        guard.start()
        try:
            _, status, usage = os.wait4(pid, 0)
            elapsed_ms = (time.monotonic() - start) * 1000
        finally:
            stopped.set()
            guard.join()

    if failure:
        raise RuntimeError(f"{corpus}, {engine}: {failure[0]}")
    if os.waitstatus_to_exitcode(status) != 0:
        raise RuntimeError(f"{corpus}, {engine}: {log_path.read_text()}")
    if usage.ru_maxrss > MAX_RSS_MIB * 2**20:
        raise RuntimeError(f"{corpus}, {engine}: peak RSS exceeded {MAX_RSS_MIB} MiB")
    with report_path.open("rb") as report:
        digest = hashlib.file_digest(report, "sha256").hexdigest()
    if digest != row["sha256"]:
        raise RuntimeError(f"{corpus}, {engine}: unexpected report hash {digest}")
    tokenize_ms = json.loads(log_path.read_text().splitlines()[-1])["tokenizeMs"]
    return {
        "cliMs": round(elapsed_ms, 2),
        "tokenizeMs": round(tokenize_ms, 2),
        "peakRssBytes": usage.ru_maxrss,
    }


def benchmark(node, row, options, directory, read_process_info):
    report_path = directory / "report.xml"
    log_path = directory / "stderr.log"
    warmups = {
        engine: measure(node, engine, row, options, report_path, log_path, read_process_info)
        for engine in ENGINES
    }
    samples = {engine: [] for engine in ENGINES}
    for i in range(RUNS):
        order = ENGINES[i % len(ENGINES):] + ENGINES[:i % len(ENGINES)]
        for engine in order:
            samples[engine].append(
                measure(node, engine, row, options, report_path, log_path, read_process_info)
            )
    medians = {
        engine: {key: median(sample[key] for sample in samples[engine]) for key in warmups[engine]}
        for engine in ENGINES
    }
    print(row["corpus"], json.dumps(medians), file=sys.stderr, flush=True)
    return {
        "corpus": row["corpus"],
        "minimumTokens": row["minimumTokens"],
        "reportSha256": row["sha256"],
        "medians": medians,
        "warmups": warmups,
        "samples": samples,
    }


def main():
    node = shutil.which("node")
    if platform.system() != "Darwin" or node is None:
        raise RuntimeError("The benchmark requires Node.js and macOS")
    read_process_info = ctypes.CDLL("/usr/lib/libproc.dylib").proc_pidinfo
    read_process_info.argtypes = [
        ctypes.c_int, ctypes.c_int, ctypes.c_uint64, ctypes.c_void_p, ctypes.c_int,
    ]
    reference = json.loads(REFERENCE.read_text())
    with TemporaryDirectory(prefix="clone-alert-normalize-") as directory:
        results = [
            benchmark(node, row, reference["options"], Path(directory), read_process_info)
            for row in reference["results"]
        ]
    data = {
        "environment": reference["environment"] | {
            "cpu": subprocess.check_output([node, "-p", 'require("node:os").cpus()[0].model'], text=True).strip(),
            "os": platform.platform(),
            "node": subprocess.check_output([node, "--version"], text=True).strip(),
            "tsrsScanner": "7.1.0-beta.tsrs9",
        },
        "options": reference["options"],
        "limits": {"v8OldSpaceMiB": MAX_HEAP_MIB, "peakRssMiB": MAX_RSS_MIB, "seconds": TIMEOUT_SECONDS},
        "runs": RUNS,
        "warmups": 1,
        "results": results,
    }
    print(json.dumps(data, indent=2))


if __name__ == "__main__":
    main()
