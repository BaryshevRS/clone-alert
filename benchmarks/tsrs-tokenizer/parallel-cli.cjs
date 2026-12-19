const path = require('node:path');
const { Worker } = require('node:worker_threads');
const tokenizers = require('../../dist/tokenizers.js');
const { loadTokenizer } = require('../oxc-tokenizer/tokenizer.cjs');
require('../rust-core/install.cjs');

const workerCount = Number(process.argv[2]);
if (![1, 2, 4].includes(workerCount)) throw new Error('Expected 1, 2, or 4 scan threads');

const scan = loadTokenizer('tsrs');
let prepared;
tokenizers.tokenizeTypeScript = (file, source, options, scriptKind) =>
    scan(file, source, options, scriptKind, undefined, prepared?.path === file ? prepared.spans : undefined);

function submit(worker, paths) {
    // Keep an error as a result until this batch reaches its place in input order.
    return new Promise((resolve) => {
        function settle(batch) {
            worker.off('message', onMessage);
            worker.off('error', onError);
            worker.off('exit', onExit);
            resolve(batch);
        }
        const onMessage = (files) => settle({ files });
        const onError = (error) => settle({ error });
        const onExit = (code) => onError(new Error(`Scan worker exited with code ${code}`));
        worker.once('message', onMessage);
        worker.once('error', onError);
        worker.once('exit', onExit);
        try {
            worker.postMessage(paths);
        } catch (error) {
            onError(error);
        }
    });
}

async function scanFiles(cpd, paths, options) {
    if (options.skipDuplicateFiles || options.angularInlineTemplates || options.ignoreIdentifiers ||
        options.ignoreLiterals || options.pmdTypescriptCompatibility === false ||
        paths.some((file) => !/\.ts$/i.test(file))) {
        throw new Error('The parallel benchmark expects default .ts tokenization');
    }
    const batchSize = 16;
    const workers = [];
    const pending = [];
    let cursor = 0;

    function enqueue(worker) {
        const pathsInBatch = paths.slice(cursor, cursor + batchSize);
        if (pathsInBatch.length > 0) {
            cursor += pathsInBatch.length;
            pending.push({ worker, result: submit(worker, pathsInBatch) });
        }
    }

    try {
        const count = Math.min(workerCount, Math.ceil(paths.length / batchSize));
        for (let i = 0; i < count; i++) {
            const worker = new Worker(path.join(__dirname, 'scan-worker.cjs'));
            workers.push(worker);
            enqueue(worker);
        }
        while (pending.length > 0) {
            const { worker, result } = pending.shift();
            const { files, error } = await result;
            if (error) throw error;
            enqueue(worker);
            for (const file of files) {
                if (file.error) {
                    if (options.skipLexicalErrors) {
                        console.error(`clone-alert: skipping ${file.path}: ${file.error}`);
                        continue;
                    }
                    console.error(`clone-alert: ${file.path}: ${file.error}`);
                    return 2;
                }
                prepared = file;
                cpd.addSource(file.path, file.source);
                prepared = undefined;
            }
        }
        return 0;
    } finally {
        prepared = undefined;
        await Promise.all(workers.map((worker) => worker.terminate()));
    }
}

const { main } = require('../../dist/cli.js');
main(process.argv.slice(3), workerCount === 1 ? undefined : scanFiles).then((code) => {
    process.exitCode = code;
}).catch((error) => {
    console.error(error);
    process.exitCode = 2;
});
