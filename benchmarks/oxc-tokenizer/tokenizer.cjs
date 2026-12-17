const ts = require('typescript/ast');
const { tokenizeTypeScript } = require('../../dist/tokenizers.js');

const noRegexpAfter = new Set([
    ts.SyntaxKind.Identifier,
    ts.SyntaxKind.PrivateIdentifier,
    ts.SyntaxKind.StringLiteral,
    ts.SyntaxKind.NumericLiteral,
    ts.SyntaxKind.BigIntLiteral,
    ts.SyntaxKind.NoSubstitutionTemplateLiteral,
    ts.SyntaxKind.ThisKeyword,
    ts.SyntaxKind.SuperKeyword,
    ts.SyntaxKind.TrueKeyword,
    ts.SyntaxKind.FalseKeyword,
    ts.SyntaxKind.CloseParenToken,
    ts.SyntaxKind.CloseBracketToken,
    ts.SyntaxKind.CloseBraceToken,
    ts.SyntaxKind.PlusPlusToken,
    ts.SyntaxKind.MinusMinusToken,
]);

function loadTokenizer(engine) {
    let scan;
    switch (engine) {
        case 'oxc':
            ({ scan } = require('../../bench/oxc-tokenizer-build/oxc-tokenizer.node'));
            break;
        case 'ts-rust':
            ({ scan } = require('../../bench/ts-rust-tokenizer-build/ts-rust-tokenizer.node'));
            break;
        case 'tsrs':
            ({ scan } = require('../../bench/tsrs-tokenizer-build/tsrs-tokenizer.node'));
            break;
        default:
            throw new Error(`Unknown tokenizer ${engine}`);
    }
    return (file, source, options, scriptKind, onParse) =>
        tokenize(scan, engine === 'oxc', file, source, options, scriptKind, onParse);
}

function tokenize(scan, oxc, file, source, options = {}, scriptKind, onParse) {
    function fallback(mode, diagnostics = 0) {
        onParse?.(mode, diagnostics);
        return tokenizeTypeScript(file, source, options, scriptKind);
    }

    if (
        !/\.ts$/i.test(file) ||
        options.ignoreIdentifiers ||
        options.ignoreLiterals ||
        options.pmdTypescriptCompatibility === false ||
        source.includes('CPD-OFF')
    ) {
        return fallback('unsupported');
    }

    const dialect = /\.d\.ts$/i.test(file) ? 2 : 0;
    const spans = scan(source, dialect);
    const [fatal, diagnostics] = spans;
    if (fatal || diagnostics) return fallback(fatal ? 'fatal' : 'diagnostics', diagnostics);

    // Oxc uses parser context to distinguish division and regex literals.
    // Defer to the current scanner when its PMD-oriented heuristic disagrees.
    if (oxc) {
        let previous = -1;
        let scanner;
        for (let i = 2; i < spans.length; i += 3) {
            const start = spans[i];
            const end = spans[i + 1];
            if (start === 0 && source.startsWith('#!')) continue;
            if (source[start] === '/' && (spans[i + 2] === 2 || end === start + 1)) {
                const regexp = spans[i + 2] === 2;
                if (source[start + 1] === '=') return fallback('regexp');
                let canStart = true;
                if (previous !== -1) {
                    const kind = spans[previous + 2];
                    if (kind === 1) return fallback('regexp');
                    if (kind === 2) {
                        canStart = false;
                    } else {
                        scanner ??= ts.createScanner(true, ts.LanguageVariant.Standard);
                        scanner.setText(source.slice(spans[previous], spans[previous + 1]));
                        canStart = !noRegexpAfter.has(scanner.scan());
                    }
                }
                if (regexp !== canStart) return fallback('regexp');
            }
            previous = i;
        }
    }

    const tokens = [];
    const starts = ts.computeLineStarts(source);
    let line = 0;

    function emit(start, end, template = false) {
        while (line > 0 && start < starts[line]) line--;
        while (starts[line + 1] <= start) line++;
        const startLine = line;
        const column = start - starts[line] + 1;
        while (starts[line + 1] <= end) line++;
        const text = source.slice(start, end);
        tokens.push({
            image: !template && text.includes('\\') ? text.replace(/\\\r?\n\s*/g, '') : text,
            line: startLine + 1,
            column,
            endLine: line + 1,
            endColumn: end - starts[line] + 1,
        });
    }

    for (let i = 2; i < spans.length; i += 3) {
        const start = spans[i];
        const end = spans[i + 1];
        const kind = spans[i + 2];
        if (kind === 1) {
            let offset = start;
            while (offset < end) {
                const next = offset + (
                    (source[offset] === '\\' && offset + 1 < end) ||
                    (source[offset] === '$' && source[offset + 1] === '{') ? 2 : 1
                );
                emit(offset, next, true);
                offset = next;
            }
        } else if (source[start] === '>' && end - start > 1) {
            let offset = start;
            while (source[offset] === '>' && offset < end) {
                emit(offset, offset + 1);
                offset++;
            }
            if (offset < end) emit(offset, end);
        } else if (start !== 0 || !source.startsWith('#!')) {
            emit(start, end);
        }
    }
    onParse?.('native', 0);
    return tokens;
}

module.exports = { loadTokenizer };
