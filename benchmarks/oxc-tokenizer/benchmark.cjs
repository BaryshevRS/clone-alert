const { spawnSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const engineOption = process.argv[2]?.startsWith('--') ? process.argv[2].slice(2) : undefined;
const comparisonsByOption = {
    all: ['typescript', 'oxc', 'ts-rust'],
    tsrs: ['typescript', 'oxc', 'tsrs'],
    'tsrs-rust-core': ['typescript', 'tsrs', 'tsrs-rust-core'],
    'compare-rust-core': ['tsrs-rust-core', 'oxc-rust-core'],
    'summary-rust-core': ['typescript', 'tsrs-rust-core', 'oxc-rust-core'],
    'compare-tsrs-scanner': ['typescript-rust-core', 'tsrs-rust-core'],
};
const engines = Object.hasOwn(comparisonsByOption, engineOption)
    ? comparisonsByOption[engineOption]
    : ['typescript', engineOption ?? 'oxc'];
const corpora = process.argv.slice(engineOption ? 3 : 2);
const extensionOption = corpora[0]?.startsWith('--extensions=') ? corpora.shift() : undefined;
const extensions = extensionOption?.slice('--extensions='.length) ?? 'ts';
if (corpora.length === 0) throw new Error('Pass one or more TypeScript corpora');
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'clone-alert-oxc-'));
const report = path.join(temporary, 'report.ai');
const cli = path.join(__dirname, 'cli.cjs');

function run(engine, corpus) {
    const fd = fs.openSync(report, 'w');
    let result;
    const start = performance.now();
    try {
        result = spawnSync(process.execPath, [
            cli, engine, '--files', path.resolve(corpus), '--extensions', extensions,
            '--minimum-tokens', '50', '--format', 'ai', '--no-gitignore',
            '--no-config', '--no-fail-on-violation',
        ], { stdio: ['ignore', fd, 'pipe'], encoding: 'utf8' });
    } finally {
        fs.closeSync(fd);
    }
    const cliMs = performance.now() - start;
    if (result.error || result.status !== 0) {
        throw new Error(`${engine} on ${corpus}: ${result.error ?? result.stderr}`);
    }
    const { tokenizeMs } = JSON.parse(result.stderr.trim().split('\n').at(-1));
    const reportBytes = fs.readFileSync(report);
    const sha256 = createHash('sha256').update(reportBytes).digest('hex');
    const tail = reportBytes.subarray(-160).toString('utf8');
    const clones = /\n---\n(\d+) clones? · /.exec(tail)?.[1];
    return { cliMs, tokenizeMs, sha256, bytes: reportBytes.length, clones: Number(clones ?? 0) };
}

function median(samples) {
    return samples.toSorted((a, b) => a - b)[Math.floor(samples.length / 2)];
}

function round(number) {
    return Number(number.toFixed(2));
}

function compare(corpus) {
    const warmups = engines.map((engine) => run(engine, corpus));
    const samples = engines.map(() => []);
    for (let i = 0; i < 5; i++) {
        for (let offset = 0; offset < engines.length; offset++) {
            const index = (i + offset) % engines.length;
            const engine = engines[index];
            const result = run(engine, corpus);
            if (result.sha256 !== warmups[index].sha256) {
                throw new Error(`${engine} produced varying reports on ${corpus}`);
            }
            samples[index].push(result);
        }
    }

    const metrics = engines.map((engine, index) => {
        const cli = samples[index].map((s) => round(s.cliMs));
        const tokenize = samples[index].map((s) => round(s.tokenizeMs));
        const { sha256, bytes, clones } = warmups[index];
        return [engine, { cli, tokenize, cliMedianMs: median(cli), tokenizeMedianMs: median(tokenize), sha256, bytes, clones }];
    });
    const results = Object.fromEntries(metrics);
    const baseline = results[engines[0]];
    const comparisons = engines.slice(1);
    const reportMatches = comparisons.every((engine) => baseline.sha256 === results[engine].sha256);
    for (const engine of comparisons) {
        const native = results[engine];
        const matches = baseline.sha256 === native.sha256;
        process.stderr.write(
            `${corpus} ${engine}: tokens ${baseline.tokenizeMedianMs} → ${native.tokenizeMedianMs} ms, CLI ${baseline.cliMedianMs} → ${native.cliMedianMs} ms, report ${matches ? 'matches' : 'differs'}\n`
        );
    }
    return { corpus, ...results, reportMatches };
}

try {
    const results = corpora.map(compare);
    const environment = { node: process.version, platform: process.platform, arch: process.arch, cpu: os.cpus()[0].model };
    const data = extensionOption ? { environment, extensions, results } : { environment, results };
    process.stdout.write(`${JSON.stringify(data, null, 2)}\n`);
} finally {
    fs.rmSync(temporary, { recursive: true, force: true });
}
