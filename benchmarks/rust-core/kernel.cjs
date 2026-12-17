const { createHash } = require('node:crypto');
const path = require('node:path');
const { CpdCore } = require('../../dist/core.js');
const { Cpd } = require('../../dist/index.js');
const { collectFiles } = require('../../dist/files.js');

const typescript = CpdCore.prototype.analyze;
require('./install.cjs');
const rust = CpdCore.prototype.analyze;

function fingerprint(matches) {
    const hash = createHash('sha256');
    for (const match of matches) {
        hash.update(`${match.tokenCount}:${match.marks.map((mark) => mark.token.index).join(',')}\n`);
    }
    return hash.digest('hex');
}

function measure(cpd, analyze, includeFingerprint) {
    CpdCore.prototype.analyze = analyze;
    global.gc();
    const start = performance.now();
    const matches = cpd.run();
    return {
        elapsedMs: performance.now() - start,
        fingerprint: includeFingerprint ? fingerprint(matches) : undefined,
    };
}

function median(samples) {
    return [...samples].sort((a, b) => a - b)[Math.floor(samples.length / 2)];
}

const corpora = process.argv.slice(2);
if (corpora.length === 0 || !global.gc) {
    throw new Error('Usage: node --expose-gc benchmarks/rust-core/kernel.cjs <corpus>...');
}

const results = [];
for (const corpus of corpora) {
    const cpd = new Cpd({ minTileSize: 50 });
    const files = collectFiles([path.resolve(corpus)], new Set(['.ts']), [], false);
    if (files.length === 0) throw new Error(`No TypeScript files in ${corpus}`);
    for (const file of files) {
        cpd.addPath(file);
    }

    const engines = [typescript, rust];
    const warmups = engines.map((analyze) => measure(cpd, analyze, true));
    if (warmups[0].fingerprint !== warmups[1].fingerprint) {
        throw new Error(`Match fingerprint differs for ${corpus}`);
    }
    const samples = [[], []];
    for (let i = 0; i < 5; i++) {
        for (const engine of i % 2 === 0 ? [0, 1] : [1, 0]) {
            samples[engine].push(Math.round(measure(cpd, engines[engine], false).elapsedMs));
        }
    }

    const [typescriptMedianMs, rustMedianMs] = samples.map(median);
    const speedup = Number((typescriptMedianMs / rustMedianMs).toFixed(2));
    const result = {
        corpus,
        typescriptMs: samples[0],
        rustMs: samples[1],
        typescriptMedianMs,
        rustMedianMs,
        speedup,
        matchSha256: warmups[0].fingerprint,
    };
    results.push(result);
    process.stderr.write(`${path.basename(corpus)} core: ${typescriptMedianMs} → ${rustMedianMs} ms (${speedup}×)\n`);
}

process.stdout.write(`${JSON.stringify(results, null, 2)}\n`);
