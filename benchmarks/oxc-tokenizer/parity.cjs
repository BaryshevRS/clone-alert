const fs = require('node:fs');
const path = require('node:path');
const { collectFiles } = require('../../dist/files.js');
const { scriptKindFor, tokenizeTypeScript } = require('../../dist/tokenizers.js');
const { loadTokenizer } = require('./tokenizer.cjs');
const engineOption = process.argv[2]?.startsWith('--') ? process.argv[2].slice(2) : undefined;
const candidate = engineOption ?? 'oxc';
const corpora = process.argv.slice(engineOption ? 3 : 2);
let extensionList = 'ts';
const options = {};
while (corpora[0]?.startsWith('--')) {
    const option = corpora.shift();
    if (option.startsWith('--extensions=')) extensionList = option.slice('--extensions='.length);
    else if (option === '--ignore-identifiers') options.ignoreIdentifiers = true;
    else if (option === '--ignore-literals') options.ignoreLiterals = true;
    else if (option === '--no-pmd-typescript-compatibility') options.pmdTypescriptCompatibility = false;
    else throw new Error(`Unknown option ${option}`);
}
const extensions = new Set(extensionList.split(',').map((ext) => `.${ext}`));
const tokenize = loadTokenizer(candidate);

function compareStart(a, b) {
    return a.line - b.line || a.column - b.column;
}

function equal(a, b) {
    return compareStart(a, b) === 0 && a.image === b.image &&
        a.endLine === b.endLine && a.endColumn === b.endColumn && a.barrier === b.barrier;
}

function compare(corpus) {
    const files = collectFiles([path.resolve(corpus)], extensions, [], false);
    if (files.length === 0) throw new Error(`No files with extensions ${[...extensions].join(', ')} in ${corpus}`);
    const result = {
        corpus, engine: candidate, files: files.length, nativeFiles: 0, diagnosticFiles: 0, fatalFiles: 0,
        unsupportedFiles: 0, regexpFallbacks: 0, identicalNativeFiles: 0, identicalFiles: 0,
        typescriptTokens: 0, candidateTokens: 0, identicalTokens: 0, examples: [],
    };
    for (const file of files) {
        const source = fs.readFileSync(file, 'utf8');
        const scriptKind = scriptKindFor(path.extname(file));
        const expected = tokenizeTypeScript(file, source, options, scriptKind);
        let parseMode;
        const actual = tokenize(file, source, options, scriptKind, (mode, diagnostics) => {
            parseMode = mode;
            if (diagnostics) result.diagnosticFiles++;
            if (mode === 'native') result.nativeFiles++;
            if (mode === 'fatal') result.fatalFiles++;
            if (mode === 'unsupported') result.unsupportedFiles++;
            if (mode === 'regexp') result.regexpFallbacks++;
        });
        result.typescriptTokens += expected.length;
        result.candidateTokens += actual.length;
        let matched = 0;
        let i = 0;
        let j = 0;
        let mismatch;
        while (i < expected.length && j < actual.length) {
            const a = expected[i];
            const b = actual[j];
            if (equal(a, b)) {
                matched++;
                i++;
                j++;
            } else {
                mismatch ??= { i, j };
                const order = compareStart(a, b);
                if (order <= 0) i++;
                if (order >= 0) j++;
            }
        }
        result.identicalTokens += matched;
        if (matched === expected.length && matched === actual.length) {
            result.identicalFiles++;
            if (parseMode === 'native') result.identicalNativeFiles++;
        } else if (result.examples.length < 16) {
            mismatch ??= { i, j };
            const line = expected[mismatch.i]?.line ?? actual[mismatch.j]?.line;
            result.examples.push({
                file: path.relative(path.resolve(corpus), file),
                line,
                typescript: expected.slice(mismatch.i, mismatch.i + 5),
                candidate: actual.slice(mismatch.j, mismatch.j + 5),
            });
        }
    }
    process.stderr.write(`${corpus}: ${result.identicalNativeFiles}/${result.nativeFiles} exact ${candidate} files, ${result.identicalTokens}/${result.typescriptTokens} exact tokens, ${result.fatalFiles} fatal fallbacks\n`);
    return result;
}

if (corpora.length === 0) throw new Error('Pass one or more TypeScript corpora');
process.stdout.write(`${JSON.stringify(corpora.map(compare), null, 2)}\n`);
