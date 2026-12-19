const ts = require('typescript/ast');
const { projectNativeSpans, tsrsDialect } = require('../../dist/native-tokens.js');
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
    return (file, source, options, scriptKind, onParse, preparedSpans) =>
        tokenize(scan, engine, file, source, options, scriptKind, onParse, preparedSpans);
}

function tokenize(scan, engine, file, source, options = {}, scriptKind, onParse, preparedSpans) {
    function fallback(mode, diagnostics = 0) {
        onParse?.(mode, diagnostics);
        return tokenizeTypeScript(file, source, options, scriptKind);
    }

    const tsrs = engine === 'tsrs';
    const { ignoreIdentifiers, ignoreLiterals, pmdTypescriptCompatibility } = options;
    const dialect = tsrs ? tsrsDialect(file, options) : /\.d\.ts$/i.test(file) ? 2 : 0;
    if (
        dialect === undefined ||
        (!tsrs && (!/\.ts$/i.test(file) || ignoreIdentifiers || ignoreLiterals || pmdTypescriptCompatibility === false)) ||
        source.includes('CPD-OFF')
    ) {
        return fallback('unsupported');
    }

    const spans = preparedSpans ?? scan(source, dialect);
    const [fatal, diagnostics] = spans;
    if (fatal || diagnostics) return fallback(fatal ? 'fatal' : 'diagnostics', diagnostics);

    // Oxc uses parser context to distinguish division and regex literals.
    // Defer to the current scanner when its PMD-oriented heuristic disagrees.
    if (engine === 'oxc') {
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

    onParse?.('native', 0);
    return projectNativeSpans(source, spans, options);
}

module.exports = { loadTokenizer };
