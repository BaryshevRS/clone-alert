const fs = require('node:fs');
const path = require('node:path');
const { collectFiles } = require('../../dist/files.js');
const { scriptKindFor, tokenizeTypeScript } = require('../../dist/tokenizers.js');
const { tokenize } = require('./tokenizer.cjs');

function compareStart(a, b) {
    return a.line - b.line || a.column - b.column;
}

function equal(a, b) {
    return compareStart(a, b) === 0 && a.image === b.image &&
        a.endLine === b.endLine && a.endColumn === b.endColumn && a.barrier === b.barrier;
}

function compare(corpus) {
    const files = collectFiles([path.resolve(corpus)], new Set(['.ts']), [], false);
    if (files.length === 0) throw new Error(`No TypeScript files in ${corpus}`);
    const result = {
        corpus, files: files.length, oxcFiles: 0, diagnosticFiles: 0, fatalFiles: 0,
        unsupportedFiles: 0, regexpFallbacks: 0, identicalOxcFiles: 0, identicalFiles: 0,
        typescriptTokens: 0, oxcTokens: 0, identicalTokens: 0, examples: [],
    };
    for (const file of files) {
        const source = fs.readFileSync(file, 'utf8');
        const scriptKind = scriptKindFor(path.extname(file));
        const expected = tokenizeTypeScript(file, source, {}, scriptKind);
        let parseMode;
        const actual = tokenize(file, source, {}, scriptKind, (mode, diagnostics) => {
            parseMode = mode;
            if (diagnostics) result.diagnosticFiles++;
            if (mode === 'oxc') result.oxcFiles++;
            if (mode === 'fatal') result.fatalFiles++;
            if (mode === 'unsupported') result.unsupportedFiles++;
            if (mode === 'regexp') result.regexpFallbacks++;
        });
        result.typescriptTokens += expected.length;
        result.oxcTokens += actual.length;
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
            if (parseMode === 'oxc') result.identicalOxcFiles++;
        } else if (result.examples.length < 16) {
            mismatch ??= { i, j };
            const line = expected[mismatch.i]?.line ?? actual[mismatch.j]?.line;
            result.examples.push({
                file: path.relative(path.resolve(corpus), file),
                line,
                typescript: expected.slice(mismatch.i, mismatch.i + 5),
                oxc: actual.slice(mismatch.j, mismatch.j + 5),
            });
        }
    }
    process.stderr.write(`${corpus}: ${result.identicalOxcFiles}/${result.oxcFiles} exact Oxc files, ${result.identicalTokens}/${result.typescriptTokens} exact tokens, ${result.fatalFiles} fatal fallbacks\n`);
    return result;
}

const corpora = process.argv.slice(2);
if (corpora.length === 0) throw new Error('Pass one or more TypeScript corpora');
process.stdout.write(`${JSON.stringify(corpora.map(compare), null, 2)}\n`);
