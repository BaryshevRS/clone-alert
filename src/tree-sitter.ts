import { extname } from 'node:path';
import { type RawToken, S, TS_ID, TS_LIT } from './core';
import { CpdSuppression } from './cpd-suppression';
import { createLineMap } from './source-positions';
import type { TokenizeOptions } from './tokenizers';
import type { TreeSitterLanguage, TreeSitterRules } from './tree-sitter/language';
import { languages, treeSitterLanguage } from './tree-sitter/languages';

export { treeSitterLanguage } from './tree-sitter/languages';

interface SyntaxNode {
    kind(): string;
    children(): SyntaxNode[];
    range(): { start: { index: number }; end: { index: number } };
}

interface Grammar {
    libraryPath: string;
    languageSymbol: string;
    extensions: string[];
    expandoChar?: string;
}

interface TreeSitterBinding {
    registerDynamicLanguage(grammars: Record<string, Grammar>): void;
    parse(language: string, source: string): { root(): SyntaxNode };
}

export class TreeSitterDependencyError extends Error {}

let binding: TreeSitterBinding | undefined;
let cliLanguages: Set<TreeSitterLanguage> | undefined;
const loadedLanguages = new Set<TreeSitterLanguage>();

export function selectTreeSitterLanguages(files: readonly string[]): void {
    const selected = new Set<TreeSitterLanguage>();
    for (const file of files) {
        const language = treeSitterLanguage(extname(file).toLowerCase());
        if (language) selected.add(language);
    }
    cliLanguages = selected;
}

function initializeTreeSitter(language: TreeSitterLanguage): TreeSitterBinding {
    try {
        if (!binding) {
            const api: TreeSitterBinding = require('@ast-grep/napi');
            const grammars: Record<string, Grammar> = {};
            // ast-grep registers grammars once. CLI discovery knows all its input files,
            // while Cpd.addSource callers can introduce new languages at any time.
            const available: TreeSitterLanguage[] = [];
            for (const candidate of cliLanguages ?? languages()) {
                try {
                    const module: Grammar = require(candidate.grammarPackage);
                    const { libraryPath, languageSymbol, extensions, expandoChar } = module;
                    grammars[candidate.id] = { libraryPath, languageSymbol, extensions, expandoChar };
                    available.push(candidate);
                } catch (error) {
                    if (candidate === language) throw error;
                }
            }
            api.registerDynamicLanguage(grammars);
            for (const candidate of available) loadedLanguages.add(candidate);
            binding = api;
        }
        if (loadedLanguages.has(language)) return binding;
    } catch (error) {
        throw missingGrammar(language, error);
    }
    throw missingGrammar(language);
}

function missingGrammar(language: TreeSitterLanguage, cause?: unknown): Error {
    return new TreeSitterDependencyError(
        `Could not load the ${language.id} Tree-sitter grammar. Install @ast-grep/napi and ${language.grammarPackage} alongside clone-alert.`,
        { cause }
    );
}

export function tokenizeTreeSitter(language: TreeSitterLanguage, source: string, options: TokenizeOptions): RawToken[] {
    const root = initializeTreeSitter(language).parse(language.id, source).root();
    const rules = language.loadRules();
    const sf = createLineMap(source);
    const prefix = `${S}${language.id}:`;
    const tokens: RawToken[] = [];
    const suppression = new CpdSuppression();

    for (const node of tokenNodes(root, rules)) {
        const kind = node.kind();
        const literal = rules.atomicLiterals.has(kind);
        const { start, end } = node.range();
        if (start.index >= end.index) continue;
        const text = source.slice(start.index, end.index);
        if (rules.comments.has(kind)) {
            suppression.addComment(text);
            continue;
        }
        if (suppression.active || !text.trim() || rules.ignoredTokens?.has(kind)) continue;

        let image = text;
        if (options.ignoreIdentifiers && rules.identifiers.has(kind)) image = TS_ID;
        if (options.ignoreLiterals && (literal || rules.literals.has(kind))) image = TS_LIT;
        const first = sf.getLineAndCharacterOfPosition(start.index);
        const last = sf.getLineAndCharacterOfPosition(end.index);
        tokens.push({
            image: prefix + image,
            line: first.line + 1,
            column: first.character + 1,
            endLine: last.line + 1,
            endColumn: last.character + 1,
        });
    }
    return tokens;
}

function* tokenNodes(root: SyntaxNode, rules: TreeSitterRules): Generator<SyntaxNode> {
    const pending = [root];
    while (pending.length > 0) {
        const node = pending.pop()!;
        const kind = node.kind();
        if (rules.comments.has(kind) || rules.atomicLiterals.has(kind)) {
            yield node;
            continue;
        }
        const children = node.children();
        if (children.length === 0) yield node;
        for (let i = children.length - 1; i >= 0; i--) pending.push(children[i]);
    }
}
