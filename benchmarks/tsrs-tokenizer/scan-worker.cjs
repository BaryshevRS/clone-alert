const { readFileSync } = require('node:fs');
const { parentPort } = require('node:worker_threads');
const { scan } = require('../../bench/tsrs-tokenizer-build/tsrs-tokenizer.node');

parentPort.on('message', (paths) => {
    const transfers = [];
    const files = paths.map((path) => {
        try {
            const source = readFileSync(path, 'utf8');
            const spans = source.includes('CPD-OFF') ? undefined : scan(source, /\.d\.ts$/i.test(path) ? 2 : 0);
            if (spans) transfers.push(spans.buffer);
            return { path, source, spans };
        } catch (error) {
            return { path, error: error.message };
        }
    });
    parentPort.postMessage(files, transfers);
});
