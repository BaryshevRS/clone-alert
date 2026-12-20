const { readFileSync } = require('node:fs');
const { extname } = require('node:path');
const { parentPort } = require('node:worker_threads');
const { scanWithTsrs } = require('../../dist/native-tokens.js');
const { scriptKindFor } = require('../../dist/tokenizers.js');
const { scan } = require('../../bench/tsrs-tokenizer-build/tsrs-tokenizer.node');

parentPort.on('message', (paths) => {
    const transfers = [];
    const files = paths.map((path) => {
        try {
            const source = readFileSync(path, 'utf8');
            const spans = scanWithTsrs(scan, path, source, {}, scriptKindFor(extname(path)));
            transfers.push(spans.buffer);
            return { path, source, spans };
        } catch (error) {
            return { path, error: error.message };
        }
    });
    parentPort.postMessage(files, transfers);
});
