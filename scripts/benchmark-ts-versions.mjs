#!/usr/bin/env node

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, existsSync, mkdtempSync, openSync, readFileSync, rmSync } from 'node:fs';
import { cpus, platform, arch, tmpdir } from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';

function parseArgs(argv) {
    const [beforeArg, afterArg, ...corpusArgs] = argv;
    if (!beforeArg || !afterArg || corpusArgs.length === 0) {
        throw new Error('Usage: node scripts/benchmark-ts-versions.mjs <before-cli.js> <after-cli.js> <corpus>...');
    }
    const options = {
        before: path.resolve(beforeArg),
        after: path.resolve(afterArg),
        runs: 5,
        corpora: corpusArgs.map((corpus) => path.resolve(corpus)),
    };
    for (const file of [options.before, options.after, ...options.corpora]) {
        if (!existsSync(file)) throw new Error(`Path does not exist: ${file}`);
    }
    return options;
}

function median(values) {
    const sorted = [...values].sort((a, b) => a - b);
    const middle = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function run(cli, corpus, reportPath) {
    const output = openSync(reportPath, 'w');
    let result;
    const start = performance.now();
    try {
        result = spawnSync(
            process.execPath,
            [cli, '--files', corpus, '--extensions', 'ts', '--minimum-tokens', '50', '--format', 'ai', '--no-gitignore', '--no-fail-on-violation'],
            { stdio: ['ignore', output, 'pipe'], maxBuffer: 1024 * 1024 }
        );
    } finally {
        closeSync(output);
    }
    const elapsedMs = performance.now() - start;
    if (result.error || result.status !== 0) {
        throw new Error(`${cli} failed on ${corpus}: ${result.error?.message ?? result.stderr.toString()}`);
    }
    const report = readFileSync(reportPath);
    return { elapsedMs, hash: createHash('sha256').update(report).digest('hex'), bytes: report.length };
}

const options = parseArgs(process.argv.slice(2));
const temp = mkdtempSync(path.join(tmpdir(), 'clone-alert-benchmark-'));
const results = [];
try {
    for (const corpus of options.corpora) {
        const reportPath = path.join(temp, 'report.ai');
        run(options.before, corpus, reportPath);
        run(options.after, corpus, reportPath);

        const beforeMs = [];
        const afterMs = [];
        let expectedHash;
        let reportBytes;
        for (let i = 0; i < options.runs; i++) {
            const order = i % 2 ? [['after', options.after, afterMs], ['before', options.before, beforeMs]] : [['before', options.before, beforeMs], ['after', options.after, afterMs]];
            for (const [name, cli, times] of order) {
                const sample = run(cli, corpus, reportPath);
                if (expectedHash && sample.hash !== expectedHash) {
                    throw new Error(`Report mismatch for ${name} on ${corpus}`);
                }
                expectedHash = sample.hash;
                reportBytes = sample.bytes;
                times.push(sample.elapsedMs);
            }
        }
        const beforeMedianMs = median(beforeMs);
        const afterMedianMs = median(afterMs);
        const entry = {
            corpus,
            beforeMs: beforeMs.map((n) => Math.round(n)),
            afterMs: afterMs.map((n) => Math.round(n)),
            beforeMedianMs: Math.round(beforeMedianMs),
            afterMedianMs: Math.round(afterMedianMs),
            speedup: Number((beforeMedianMs / afterMedianMs).toFixed(2)),
            reportSha256: expectedHash,
            reportBytes,
        };
        results.push(entry);
        process.stderr.write(`${path.basename(corpus)}: ${entry.beforeMedianMs} → ${entry.afterMedianMs} ms (${entry.speedup}×), identical report\n`);
    }
} finally {
    rmSync(temp, { recursive: true, force: true });
}
process.stdout.write(`${JSON.stringify({ node: process.version, platform: platform(), arch: arch(), cpu: cpus()[0]?.model, runs: options.runs, before: options.before, after: options.after, results }, null, 2)}\n`);
