const tokenizers = require('../../dist/tokenizers.js');
const engine = process.argv[2];
const rustCoreSuffix = '-rust-core';
const useRustCore = engine.endsWith(rustCoreSuffix);
const tokenizer = useRustCore ? engine.slice(0, -rustCoreSuffix.length) : engine;
if (useRustCore) require('../rust-core/install.cjs');

const scan = tokenizer === 'typescript'
    ? tokenizers.tokenizeTypeScript
    : require('./tokenizer.cjs').loadTokenizer(tokenizer);

let tokenizeMs = 0;
tokenizers.tokenizeTypeScript = function timedTokenize(file, source, options, scriptKind) {
    const start = performance.now();
    const tokens = scan(file, source, options, scriptKind);
    tokenizeMs += performance.now() - start;
    return tokens;
};

const { main } = require('../../dist/cli.js');
main(process.argv.slice(3)).then((code) => {
    process.stderr.write(`${JSON.stringify({ tokenizeMs })}\n`);
    process.exitCode = code;
});
