import type * as TsAst from 'typescript/ast' with { 'resolution-mode': 'import' };
import { type RawToken, TS_ID, TS_LIT } from './core';
import type { TokenizeOptions } from './tokenizers';

const ts: typeof TsAst = require('typescript/ast');

export function tsrsDialect(file: string, options: TokenizeOptions): number | undefined {
    if (!/\.(?:ts|tsx|jsx)$/i.test(file)) return;
    const dialect = /\.tsx$/i.test(file) ? 1 : /\.jsx$/i.test(file) ? 3 : /\.d\.ts$/i.test(file) ? 2 : 0;
    return options.pmdTypescriptCompatibility === false ? dialect | 4 : dialect;
}

type EmitToken = (start: number, end: number, image?: string) => void;

function tokenEmitter(source: string, tokens: RawToken[]): EmitToken {
    const starts = ts.computeLineStarts(source);
    let line = 0;

    return (start, end, override) => {
        while (line > 0 && start < starts[line]) line--;
        while (starts[line + 1] <= start) line++;
        const startLine = line;
        const column = start - starts[line] + 1;
        while (starts[line + 1] <= end) line++;
        let image = override;
        if (image === undefined) {
            const text = source.slice(start, end);
            image = text.includes('\\') ? text.replace(/\\\r?\n\s*/g, '') : text;
        }
        tokens.push({ image, line: startLine + 1, column, endLine: line + 1, endColumn: end - starts[line] + 1 });
    };
}

function emitTemplateAtoms(source: string, start: number, end: number, ignoreLiterals: boolean, emit: EmitToken) {
    let offset = start;
    while (offset < end) {
        const escaped = source[offset] === '\\' && offset + 1 < end;
        const interpolation = source[offset] === '$' && source[offset + 1] === '{';
        const next = offset + (escaped || interpolation ? 2 : 1);
        const atom = source.slice(offset, next);
        const normalize = ignoreLiterals && atom !== '`' && atom !== '${' && atom !== '}';
        emit(offset, next, normalize ? TS_LIT : atom);
        offset = next;
    }
}

function emitPlainSpan(source: string, start: number, end: number, emit: EmitToken) {
    if (start === 0 && source.startsWith('#!')) return;
    if (source[start] !== '>' || end - start === 1) {
        emit(start, end);
        return;
    }
    // Oxc can return joined right shifts. The TypeScript scanner splits them.
    let offset = start;
    while (offset < end && source[offset] === '>') {
        emit(offset, offset + 1);
        offset++;
    }
    if (offset < end) emit(offset, end);
}

export function projectNativeSpans(source: string, spans: Uint32Array, options: TokenizeOptions): RawToken[] {
    const tokens: RawToken[] = [];
    const emit = tokenEmitter(source, tokens);
    for (let i = 2; i < spans.length; i += 3) {
        const start = spans[i];
        const end = spans[i + 1];
        const kind = spans[i + 2];
        switch (kind) {
            case 1: // PMD template atoms
                emitTemplateAtoms(source, start, end, options.ignoreLiterals === true, emit);
                break;
            case 3: // Identifier
                emit(start, end, options.ignoreIdentifiers ? TS_ID : undefined);
                break;
            case 4: // Literal
                emit(start, end, options.ignoreLiterals ? TS_LIT : undefined);
                break;
            case 5: // Whole template with substitutions
                emit(start, end, options.ignoreLiterals ? TS_LIT : source.slice(start, end));
                break;
            default:
                emitPlainSpan(source, start, end, emit);
        }
    }
    return tokens;
}
