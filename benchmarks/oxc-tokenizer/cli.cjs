const tokenizers = require('../../dist/tokenizers.js');
const engine = process.argv[2];
const original = tokenizers.tokenizeTypeScript;
let scan;
if (engine === 'typescript') scan = original;
else if (engine === 'oxc') scan = require('./tokenizer.cjs').tokenize;
else throw new Error(`Unknown tokenizer ${engine}`);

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
