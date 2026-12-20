import { type RawToken, TS_ID, TS_LIT } from './core';
import type { NativeScan } from './native-binding';
import { computeLineStarts } from './source-positions';
import type { ScriptKind, TokenizeOptions } from './tokenizers';

export function isTypeScriptFile(file: string, scriptKind: ScriptKind): boolean {
    if (/\.(?:ts|tsx|mts|cts)$/i.test(file)) return true;
    if (/\.(?:js|jsx|mjs|cjs)$/i.test(file)) return false;
    return scriptKind === 'ts' || scriptKind === 'tsx';
}

export function scanWithTsrs(
    scan: NativeScan,
    file: string,
    source: string,
    options: TokenizeOptions,
    scriptKind: ScriptKind
): Uint32Array {
    const jsx = scriptKind === 'tsx' || scriptKind === 'jsx';
    const dialect = jsx ? 1 : /\.d\.ts$/i.test(file) ? 2 : 0;
    const pmd = options.pmdTypescriptCompatibility !== false && isTypeScriptFile(file, scriptKind);
    return scan(source, pmd ? dialect : dialect | 4);
}

type EmitToken = (start: number, end: number, image?: string) => void;

function tokenEmitter(source: string, tokens: RawToken[]): EmitToken {
    const starts = computeLineStarts(source);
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
