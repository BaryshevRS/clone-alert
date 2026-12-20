#!/usr/bin/env node

import { once } from 'node:events';
import * as fs from 'node:fs';
import { availableParallelism } from 'node:os';
import * as path from 'node:path';
import { type CloneRecord, fingerprint, readBaseline, writeBaseline } from './baseline';
import type { Match } from './core';
import { collectFiles, toPosix } from './files';
import { Cpd, type CpdOptions, type MatchLocation } from './index';
import { nativeBinding } from './native-binding';
import { scanBatchSize, scanInParallel } from './parallel-scan';
import { computeStats, formatStatsLine } from './stats';
import { selectTreeSitterLanguages, TreeSitterDependencyError, treeSitterLanguage } from './tree-sitter';
import { TypeScriptFallbackError } from './typescript-fallback';

type ReportFormat =
    | 'text'
    | 'xml'
    | 'json'
    | 'sarif'
    | 'csv'
    | 'csv_with_linecount_per_file'
    | 'markdown'
    | 'ai'
    | 'shields';

interface CliOptions extends CpdOptions {
    paths: string[];
    extensions: Set<string>;
    excludePatterns: string[];
    respectGitignore: boolean;
    nonRecursive: boolean;
    skipDuplicateFiles: boolean;
    skipLexicalErrors: boolean;
    workers: 1 | 2;
    format: ReportFormat;
    failOnViolation: boolean;
    baselinePath?: string;
    updateBaseline: boolean;
}

const DEFAULT_EXTENSIONS = [
    '.ts',
    '.tsx',
    '.js',
    '.jsx',
    '.mts',
    '.cts',
    '.mjs',
    '.cjs',
    '.vue',
    '.svelte',
    '.html',
    '.htm',
];

const HELP = `Usage: clone-alert [options] [<path>...]

PMD CPD-like copy-paste detector for TS/JS and common frontend templates.

Options:
  --files <path[,path...]>        Files or directories to scan. Can be repeated.
  --file-list <path>              Read newline-separated paths to scan from a file.
  --minimum-tokens <n>            Minimum duplicated token span. Default: 50.
  --minimum-tile-size <n>         Alias for --minimum-tokens.
  --format <fmt>                  Report format: text (default), xml, json, sarif,
                                  csv, csv_with_linecount_per_file, markdown, ai.
                                  sarif targets GitHub Code Scanning; xml/json/
                                  markdown embed the duplicated code; ai is a
                                  compact, token-frugal listing for LLM pipelines;
                                  shields prints a shields.io endpoint JSON for a
                                  duplication badge.
  --extensions <ext[,ext...]>     Extensions to include. Default: ts,tsx,js,jsx,vue,svelte,html.
                                 Tree-sitter extensions require the corresponding optional grammar.
  --exclude <glob[,glob...]>      Exclude files or directories. Can be repeated.
  --non-recursive                 Scan only the top level of each directory.
  --workers <1|2>                Scan with up to two workers on large inputs. Default: 2.
  --gitignore                     Skip files ignored by .gitignore (nested files
                                  honored, within the git repo). Default.
  --no-gitignore                  Scan files even if .gitignore would ignore them.
  --skip-duplicate-files          Skip files with the same name and byte length.
  --skip-lexical-errors           Skip files that fail to tokenize instead of
                                  aborting the whole run.
  --ignore-identifiers            Normalize identifiers.
  --no-ignore-identifiers         Compare exact identifiers. Default.
  --ignore-literals               Normalize literals.
  --no-ignore-literals            Compare exact literals. Default.
  --pmd-typescript-compatibility  Match PMD typescript granularity for .ts/.tsx:
                                  split template literals into per-atom tokens
                                  (backtick, \${, }, one per text char) and
                                  collapse regexp. .js/.jsx stay native. Default.
  --no-pmd-typescript-compatibility
                                  Tokenize .ts/.tsx with the native TypeScript
                                  scanner (a template literal stays one token).
  --svelte-templates              Tokenize .svelte markup (ast.fragment), not
                                  just <script>. Default.
  --no-svelte-templates           Tokenize only <script> in .svelte files.
                                  Use to run markup and code at different
                                  --minimum-tokens thresholds.
  --vue-templates                 Tokenize .vue markup (descriptor.template.ast),
                                  not just <script>. Default.
  --no-vue-templates              Skip .vue markup; scan the <script> block
                                  alone (handy for a code-only threshold pass).
  --angular-inline-templates      Also scan Angular @Component inline templates.
  --skip-angular-inline-templates Do not scan inline Angular templates. Default.
  --fail-on-violation             Exit with code 4 when duplications are found. Default.
  --no-fail-on-violation          Always exit 0 even when duplications are found.
  --baseline <path>               Ignore duplications recorded in this baseline
                                  file; report and fail only on new ones. Match is
                                  by content fingerprint, so accepted clones stay
                                  suppressed even after the code moves.
  --update-baseline               Write/regenerate the baseline file at --baseline
                                  with all current duplications, then exit 0. Run
                                  this once to adopt the existing debt.
  --config <path>                 Read options from a JSON config file. Default:
                                  clone-alert.config.json in the current directory,
                                  if present. CLI flags override config values.
  --no-config                     Ignore any clone-alert.config.json.
  -h, --help                      Show this help.
  -V, --version                   Show version.

Examples:
  clone-alert --minimum-tokens 50 --files src
  clone-alert --minimum-tokens 30 --format xml src test
  clone-alert src --baseline .clone-alert-baseline.json --update-baseline
  clone-alert src --baseline .clone-alert-baseline.json --fail-on-violation
`;

type FileScanner = (cpd: Cpd, files: readonly string[], options: CliOptions) => number | Promise<number>;

async function main(argv: string[], scanFiles: FileScanner = scanFilesWithWorkers): Promise<number> {
    let options: CliOptions;
    try {
        options = parseArgs(argv, resolveConfig(argv));
    } catch (error) {
        console.error(`clone-alert: ${(error as Error).message}`);
        console.error("Try 'clone-alert --help' for more information.");
        return 2;
    }

    if (options.paths.length === 0) {
        console.error('clone-alert: missing files or directories to scan');
        console.error("Try 'clone-alert --help' for more information.");
        return 2;
    }

    if (options.updateBaseline && !options.baselinePath) {
        console.error('clone-alert: --update-baseline requires --baseline <path>');
        return 2;
    }

    let files: string[];
    try {
        files = collectFiles(
            options.paths,
            options.extensions,
            options.excludePatterns,
            options.respectGitignore,
            options.nonRecursive
        );
    } catch (error) {
        console.error(`clone-alert: ${(error as Error).message}`);
        return 2;
    }
    if (files.length === 0) {
        console.error('clone-alert: no supported files found');
        return 2;
    }

    if (require.main === module && [...options.extensions].some(treeSitterLanguage)) {
        selectTreeSitterLanguages(files);
    }

    const cpd = new Cpd(options);
    const scanExit = await scanFiles(cpd, files, options);
    if (scanExit !== 0) return scanExit;

    const matches = cpd.run();

    if (options.baselinePath) {
        try {
            return await runWithBaseline(options, cpd, matches);
        } catch (error) {
            console.error(`clone-alert: ${(error as Error).message}`);
            return 2;
        }
    }

    await writeReport(options.format, cpd, matches);
    return options.failOnViolation && matches.length > 0 ? 4 : 0;
}

function scanFilesSequentially(cpd: Cpd, files: readonly string[], options: CliOptions): number {
    // PMD's --skip-duplicate-files keys on basename + byte length, not content.
    const dupKeys = options.skipDuplicateFiles ? new Set<string>() : null;
    for (const file of files) {
        if (dupKeys) {
            const key = `${path.basename(file)}_${fs.statSync(file).size}`;
            if (dupKeys.has(key)) continue;
            dupKeys.add(key);
        }
        try {
            cpd.addPath(file);
        } catch (error) {
            if (!skipScanError(file, error as Error, options)) return 2;
        }
    }

    return 0;
}

function skipScanError(file: string, error: Error, options: CliOptions): boolean {
    if (error instanceof TypeScriptFallbackError || error instanceof TreeSitterDependencyError) {
        console.error(`clone-alert: ${file}: ${error.message}`);
        return false;
    }
    if (options.skipLexicalErrors) {
        console.error(`clone-alert: skipping ${file}: ${error.message}`);
        return true;
    }
    console.error(`clone-alert: ${error.message}`);
    console.error('clone-alert: pass --skip-lexical-errors to skip files that fail to tokenize.');
    return false;
}

async function scanFilesWithWorkers(cpd: Cpd, files: readonly string[], options: CliOptions): Promise<number> {
    if (
        options.workers === 1 ||
        availableParallelism() < 2 ||
        !nativeBinding ||
        options.skipDuplicateFiles ||
        files.length <= scanBatchSize
    ) {
        return scanFilesSequentially(cpd, files, options);
    }

    try {
        for await (const file of scanInParallel(files, options)) {
            try {
                if ('error' in file) throw new Error(file.error);
                cpd.addSource(file.path, file.source, file.spans);
            } catch (error) {
                if (!skipScanError(file.path, error as Error, options)) return 2;
            }
        }
    } catch (error) {
        console.error(`clone-alert: ${(error as Error).message}`);
        return 2;
    }
    return 0;
}

// Baseline handling. Detection is already done; this only writes (update) or
// filters (read) the match set by content fingerprint, so it never touches the
// hot path — cost is O(matches), not O(tokens).
async function runWithBaseline(options: CliOptions, cpd: Cpd, matches: Match[]): Promise<number> {
    const baselinePath = options.baselinePath as string;

    if (options.updateBaseline) {
        writeBaseline(
            baselinePath,
            matches.map((match) => toCloneRecord(match, cpd))
        );
        console.error(`clone-alert: wrote baseline with ${matches.length} duplication(s) to ${baselinePath}`);
        return 0;
    }

    const known = readBaseline(baselinePath);
    const fresh = matches.filter((match) => !known.has(fingerprint(cpd, match)));
    const suppressed = matches.length - fresh.length;
    if (suppressed > 0) {
        console.error(`clone-alert: ${suppressed} known duplication(s) suppressed by baseline`);
    }

    await writeReport(options.format, cpd, fresh);
    return options.failOnViolation && fresh.length > 0 ? 4 : 0;
}

// Informational context for a baseline entry: token count plus the involved file
// paths relative to cwd (so the file is portable across machines/CI). Line/column
// are intentionally left out — the fingerprint already pins the content, and
// omitting them keeps the baseline diff stable when code moves.
function toCloneRecord(match: Match, cpd: Cpd): CloneRecord {
    const files = Array.from(
        new Set(match.marks.map((mark) => toPosix(path.relative(process.cwd(), mark.token.file))))
    ).sort();
    return { fingerprint: fingerprint(cpd, match), tokens: match.tokenCount, files };
}

function builtinDefaults(): CliOptions {
    return {
        paths: [],
        extensions: new Set(DEFAULT_EXTENSIONS),
        excludePatterns: [],
        respectGitignore: true,
        nonRecursive: false,
        skipDuplicateFiles: false,
        skipLexicalErrors: false,
        workers: 2,
        minTileSize: 50,
        ignoreIdentifiers: false,
        ignoreLiterals: false,
        pmdTypescriptCompatibility: true,
        svelteTemplates: true,
        vueTemplates: true,
        angularInlineTemplates: false,
        format: 'text',
        failOnViolation: true,
        baselinePath: undefined,
        updateBaseline: false,
    };
}

// Precedence: CLI flag > config file (the `base`) > built-in default. Positional
// paths and --files replace the config's `paths`; --exclude adds to config excludes.
function parseArgs(argv: string[], base: CliOptions = builtinDefaults()): CliOptions {
    const paths: string[] = [];
    const extensions = new Set(base.extensions);
    const excludePatterns: string[] = [...base.excludePatterns];
    let respectGitignore = base.respectGitignore;
    let nonRecursive = base.nonRecursive;
    let skipDuplicateFiles = base.skipDuplicateFiles;
    let skipLexicalErrors = base.skipLexicalErrors;
    let workers = base.workers;
    let minTileSize = base.minTileSize ?? 50;
    let ignoreIdentifiers = base.ignoreIdentifiers ?? false;
    let ignoreLiterals = base.ignoreLiterals ?? false;
    let pmdTypescriptCompatibility = base.pmdTypescriptCompatibility ?? true;
    let svelteTemplates = base.svelteTemplates ?? true;
    let vueTemplates = base.vueTemplates ?? true;
    let angularInlineTemplates = base.angularInlineTemplates ?? false;
    let format: ReportFormat = base.format;
    let failOnViolation = base.failOnViolation;
    let baselinePath: string | undefined = base.baselinePath;
    let updateBaseline = base.updateBaseline;

    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i];

        // --config / --no-config are resolved in resolveConfig before parsing;
        // skip them here so they don't trip the unknown-option guard.
        if (arg === '--config') {
            i++;
            continue;
        }
        if (arg === '--no-config' || arg.startsWith('--config=')) {
            continue;
        }

        if (arg === '-h' || arg === '--help') {
            console.log(HELP);
            process.exit(0);
        }
        if (arg === '-V' || arg === '--version') {
            console.log(readVersion());
            process.exit(0);
        }
        if (arg === '--files') {
            paths.push(...splitList(requireValue(argv, ++i, arg)));
            continue;
        }
        if (arg.startsWith('--files=')) {
            paths.push(...splitList(arg.slice('--files='.length)));
            continue;
        }
        if (arg === '--file-list') {
            paths.push(...readFileList(requireValue(argv, ++i, arg)));
            continue;
        }
        if (arg.startsWith('--file-list=')) {
            paths.push(...readFileList(arg.slice('--file-list='.length)));
            continue;
        }
        if (arg === '--minimum-tokens' || arg === '--minimum-tile-size') {
            minTileSize = parsePositiveInteger(requireValue(argv, ++i, arg), arg);
            continue;
        }
        if (arg.startsWith('--minimum-tokens=')) {
            minTileSize = parsePositiveInteger(arg.slice('--minimum-tokens='.length), '--minimum-tokens');
            continue;
        }
        if (arg.startsWith('--minimum-tile-size=')) {
            minTileSize = parsePositiveInteger(arg.slice('--minimum-tile-size='.length), '--minimum-tile-size');
            continue;
        }
        if (arg === '--format') {
            format = parseFormat(requireValue(argv, ++i, arg));
            continue;
        }
        if (arg.startsWith('--format=')) {
            format = parseFormat(arg.slice('--format='.length));
            continue;
        }
        if (arg === '--workers' || arg.startsWith('--workers=')) {
            workers = parseWorkerCount(
                arg === '--workers' ? requireValue(argv, ++i, arg) : arg.slice('--workers='.length),
                '--workers'
            );
            continue;
        }
        if (arg === '--extensions') {
            replaceExtensions(extensions, requireValue(argv, ++i, arg));
            continue;
        }
        if (arg.startsWith('--extensions=')) {
            replaceExtensions(extensions, arg.slice('--extensions='.length));
            continue;
        }
        if (arg === '--exclude') {
            excludePatterns.push(...splitList(requireValue(argv, ++i, arg)));
            continue;
        }
        if (arg.startsWith('--exclude=')) {
            excludePatterns.push(...splitList(arg.slice('--exclude='.length)));
            continue;
        }
        if (arg === '--gitignore') {
            respectGitignore = true;
            continue;
        }
        if (arg === '--no-gitignore') {
            respectGitignore = false;
            continue;
        }
        if (arg === '--non-recursive') {
            nonRecursive = true;
            continue;
        }
        if (arg === '--skip-duplicate-files') {
            skipDuplicateFiles = true;
            continue;
        }
        if (arg === '--skip-lexical-errors') {
            skipLexicalErrors = true;
            continue;
        }
        if (arg === '--ignore-identifiers') {
            ignoreIdentifiers = true;
            continue;
        }
        if (arg === '--no-ignore-identifiers') {
            ignoreIdentifiers = false;
            continue;
        }
        if (arg === '--ignore-literals') {
            ignoreLiterals = true;
            continue;
        }
        if (arg === '--no-ignore-literals') {
            ignoreLiterals = false;
            continue;
        }
        if (arg === '--pmd-typescript-compatibility') {
            pmdTypescriptCompatibility = true;
            continue;
        }
        if (arg === '--no-pmd-typescript-compatibility') {
            pmdTypescriptCompatibility = false;
            continue;
        }
        if (arg === '--svelte-templates') {
            svelteTemplates = true;
            continue;
        }
        if (arg === '--no-svelte-templates') {
            svelteTemplates = false;
            continue;
        }
        if (arg === '--vue-templates') {
            vueTemplates = true;
            continue;
        }
        if (arg === '--no-vue-templates') {
            vueTemplates = false;
            continue;
        }
        if (arg === '--angular-inline-templates') {
            angularInlineTemplates = true;
            continue;
        }
        if (arg === '--skip-angular-inline-templates') {
            angularInlineTemplates = false;
            continue;
        }
        if (arg === '--fail-on-violation') {
            failOnViolation = true;
            continue;
        }
        if (arg === '--no-fail-on-violation') {
            failOnViolation = false;
            continue;
        }
        if (arg === '--baseline') {
            baselinePath = requireValue(argv, ++i, arg);
            continue;
        }
        if (arg.startsWith('--baseline=')) {
            baselinePath = arg.slice('--baseline='.length);
            continue;
        }
        if (arg === '--update-baseline') {
            updateBaseline = true;
            continue;
        }
        if (arg.startsWith('-')) {
            throw new Error(`unknown option: ${arg}`);
        }
        paths.push(arg);
    }

    return {
        // CLI-provided paths replace the config's paths; fall back to config when none.
        paths: paths.length > 0 ? paths : [...base.paths],
        extensions,
        excludePatterns,
        respectGitignore,
        nonRecursive,
        skipDuplicateFiles,
        skipLexicalErrors,
        workers,
        minTileSize,
        ignoreIdentifiers,
        ignoreLiterals,
        pmdTypescriptCompatibility,
        svelteTemplates,
        vueTemplates,
        angularInlineTemplates,
        format,
        failOnViolation,
        baselinePath,
        updateBaseline,
    };
}

interface ConfigFile {
    paths?: unknown;
    extensions?: unknown;
    exclude?: unknown;
    minimumTokens?: unknown;
    format?: unknown;
    failOnViolation?: unknown;
    gitignore?: unknown;
    nonRecursive?: unknown;
    skipDuplicateFiles?: unknown;
    skipLexicalErrors?: unknown;
    workers?: unknown;
    ignoreIdentifiers?: unknown;
    ignoreLiterals?: unknown;
    pmdTypescriptCompatibility?: unknown;
    svelteTemplates?: unknown;
    vueTemplates?: unknown;
    angularInlineTemplates?: unknown;
    baseline?: unknown;
}

const CONFIG_KEYS: readonly string[] = [
    'paths',
    'extensions',
    'exclude',
    'minimumTokens',
    'format',
    'failOnViolation',
    'gitignore',
    'nonRecursive',
    'skipDuplicateFiles',
    'skipLexicalErrors',
    'workers',
    'ignoreIdentifiers',
    'ignoreLiterals',
    'pmdTypescriptCompatibility',
    'svelteTemplates',
    'vueTemplates',
    'angularInlineTemplates',
    'baseline',
];

/** Built-in defaults merged with the config file (if any), forming the base parseArgs builds on. */
function resolveConfig(argv: string[]): CliOptions {
    const base = builtinDefaults();
    const configPath = findConfigPath(argv);
    if (!configPath) {
        return base;
    }
    let text: string;
    try {
        text = fs.readFileSync(configPath, 'utf-8');
    } catch {
        throw new Error(`config file not readable: ${configPath}`);
    }
    let data: unknown;
    try {
        data = JSON.parse(text);
    } catch (error) {
        throw new Error(`${path.basename(configPath)}: invalid JSON (${(error as Error).message})`);
    }
    if (typeof data !== 'object' || data === null || Array.isArray(data)) {
        throw new Error(`${path.basename(configPath)}: must be a JSON object`);
    }
    applyConfig(base, data as ConfigFile, path.basename(configPath));
    return base;
}

/** Locate the config file: --no-config disables it, --config sets it, else clone-alert.config.json in cwd. */
function findConfigPath(argv: string[]): string | null {
    let explicit: string | undefined;
    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i];
        if (arg === '--no-config') {
            return null;
        }
        if (arg === '--config') {
            explicit = argv[++i];
            continue;
        }
        if (arg.startsWith('--config=')) {
            explicit = arg.slice('--config='.length);
        }
    }
    if (explicit !== undefined) {
        if (!explicit || explicit.startsWith('-')) {
            throw new Error('--config requires a value');
        }
        return path.resolve(process.cwd(), explicit);
    }
    const fallback = path.resolve(process.cwd(), 'clone-alert.config.json');
    return fs.existsSync(fallback) ? fallback : null;
}

function applyConfig(base: CliOptions, raw: ConfigFile, label: string): void {
    for (const key of Object.keys(raw)) {
        if (!CONFIG_KEYS.includes(key)) {
            throw new Error(`${label}: unknown config key: "${key}"`);
        }
    }
    if (raw.paths !== undefined) {
        base.paths = asStringArray(raw.paths, label, 'paths');
    }
    if (raw.extensions !== undefined) {
        base.extensions = new Set();
        for (const ext of asStringArray(raw.extensions, label, 'extensions')) {
            base.extensions.add(ext.startsWith('.') ? ext.toLowerCase() : `.${ext.toLowerCase()}`);
        }
    }
    if (raw.exclude !== undefined) {
        base.excludePatterns = asStringArray(raw.exclude, label, 'exclude');
    }
    if (raw.minimumTokens !== undefined) {
        base.minTileSize = asPositiveInteger(raw.minimumTokens, label, 'minimumTokens');
    }
    if (raw.workers !== undefined) {
        base.workers = parseWorkerCount(asPositiveInteger(raw.workers, label, 'workers'), `${label} workers`);
    }
    if (raw.format !== undefined) {
        base.format = asFormat(raw.format, label);
    }
    if (raw.baseline !== undefined) {
        base.baselinePath = asString(raw.baseline, label, 'baseline');
    }
    base.failOnViolation = asOptionalBool(raw.failOnViolation, label, 'failOnViolation', base.failOnViolation);
    base.respectGitignore = asOptionalBool(raw.gitignore, label, 'gitignore', base.respectGitignore);
    base.nonRecursive = asOptionalBool(raw.nonRecursive, label, 'nonRecursive', base.nonRecursive);
    base.skipDuplicateFiles = asOptionalBool(
        raw.skipDuplicateFiles,
        label,
        'skipDuplicateFiles',
        base.skipDuplicateFiles
    );
    base.skipLexicalErrors = asOptionalBool(raw.skipLexicalErrors, label, 'skipLexicalErrors', base.skipLexicalErrors);
    base.ignoreIdentifiers = asOptionalBool(
        raw.ignoreIdentifiers,
        label,
        'ignoreIdentifiers',
        base.ignoreIdentifiers ?? false
    );
    base.ignoreLiterals = asOptionalBool(raw.ignoreLiterals, label, 'ignoreLiterals', base.ignoreLiterals ?? false);
    base.pmdTypescriptCompatibility = asOptionalBool(
        raw.pmdTypescriptCompatibility,
        label,
        'pmdTypescriptCompatibility',
        base.pmdTypescriptCompatibility ?? true
    );
    base.svelteTemplates = asOptionalBool(raw.svelteTemplates, label, 'svelteTemplates', base.svelteTemplates ?? true);
    base.vueTemplates = asOptionalBool(raw.vueTemplates, label, 'vueTemplates', base.vueTemplates ?? true);
    base.angularInlineTemplates = asOptionalBool(
        raw.angularInlineTemplates,
        label,
        'angularInlineTemplates',
        base.angularInlineTemplates ?? false
    );
}

function asOptionalBool(value: unknown, label: string, key: string, fallback: boolean): boolean {
    if (value === undefined) {
        return fallback;
    }
    if (typeof value !== 'boolean') {
        throw new Error(`${label}: "${key}" must be a boolean`);
    }
    return value;
}

function asString(value: unknown, label: string, key: string): string {
    if (typeof value !== 'string') {
        throw new Error(`${label}: "${key}" must be a string`);
    }
    return value;
}

function asStringArray(value: unknown, label: string, key: string): string[] {
    if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) {
        throw new Error(`${label}: "${key}" must be an array of strings`);
    }
    return value as string[];
}

function asPositiveInteger(value: unknown, label: string, key: string): number {
    if (typeof value !== 'number' || !Number.isInteger(value) || value < 1) {
        throw new Error(`${label}: "${key}" must be a positive integer`);
    }
    return value;
}

function asFormat(value: unknown, label: string): ReportFormat {
    if (typeof value !== 'string' || !(REPORT_FORMATS as string[]).includes(value)) {
        throw new Error(`${label}: "format" must be one of: ${REPORT_FORMATS.join(', ')}`);
    }
    return value as ReportFormat;
}

function requireValue(argv: string[], index: number, option: string): string {
    const value = argv[index];
    if (!value || value.startsWith('-')) {
        throw new Error(`${option} requires a value`);
    }
    return value;
}

function splitList(value: string): string[] {
    return value
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean);
}

function parseWorkerCount(value: string | number, option: string): 1 | 2 {
    if (value === '1' || value === 1) return 1;
    if (value === '2' || value === 2) return 2;
    throw new Error(`${option} must be 1 or 2`);
}

function parsePositiveInteger(value: string, option: string): number {
    const parsed = Number(value);
    if (!Number.isInteger(parsed) || parsed < 1) {
        throw new Error(`${option} must be a positive integer`);
    }
    return parsed;
}

const REPORT_FORMATS: ReportFormat[] = [
    'text',
    'xml',
    'json',
    'sarif',
    'csv',
    'csv_with_linecount_per_file',
    'markdown',
    'ai',
    'shields',
];

function parseFormat(value: string): ReportFormat {
    if ((REPORT_FORMATS as string[]).includes(value)) {
        return value as ReportFormat;
    }
    throw new Error(`--format must be one of: ${REPORT_FORMATS.join(', ')}`);
}

function readFileList(listPath: string): string[] {
    let contents: string;
    try {
        contents = fs.readFileSync(listPath, 'utf-8');
    } catch {
        throw new Error(`--file-list not readable: ${listPath}`);
    }
    return contents
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);
}

function replaceExtensions(target: Set<string>, value: string): void {
    target.clear();
    for (const ext of splitList(value)) {
        target.add(ext.startsWith('.') ? ext.toLowerCase() : `.${ext.toLowerCase()}`);
    }
}

// Reports are produced as a stream of chunks (roughly one per duplication) and
// written to stdout incrementally: in normalize mode a report can exceed V8's
// maximum string length, so it must never be materialized as one string.
function* reportChunks(format: ReportFormat, cpd: Cpd, matches: Match[]): Generator<string> {
    if (format === 'json') {
        yield* formatJson(matches, cpd);
    } else if (format === 'xml') {
        yield* formatXml(matches, cpd);
    } else if (format === 'sarif') {
        yield* formatSarif(matches, cpd);
    } else if (format === 'csv') {
        yield* formatCsv(matches, cpd);
    } else if (format === 'csv_with_linecount_per_file') {
        yield* formatCsvWithLinecountPerFile(matches, cpd);
    } else if (format === 'markdown') {
        yield* formatMarkdown(matches, cpd);
    } else if (format === 'ai') {
        yield* formatAi(matches, cpd);
    } else if (format === 'shields') {
        yield formatShields(matches, cpd);
    } else {
        yield* cpd.reportChunks(matches);
        if (matches.length > 0) {
            // Footer with the aggregate duplication stats, like jscpd's summary line.
            yield `${formatStatsLine(computeStats(matches, cpd))}\n`;
        }
    }
}

async function writeReport(format: ReportFormat, cpd: Cpd, matches: Match[]): Promise<void> {
    const buffer: string[] = [];
    let size = 0;
    const flush = async () => {
        if (buffer.length === 0) return;
        const chunk = buffer.join('');
        buffer.length = 0;
        size = 0;
        if (!process.stdout.write(chunk)) {
            await once(process.stdout, 'drain');
        }
    };

    for (const chunk of reportChunks(format, cpd, matches)) {
        buffer.push(chunk);
        size += chunk.length;
        if (size >= 1 << 20) {
            await flush();
        }
    }
    await flush();
}

// `JSON.stringify(value, null, 2)` of one report element, re-indented to sit at
// `indent` inside the streamed enclosing document.
function stringifyNested(value: unknown, indent: string): string {
    return JSON.stringify(value, null, 2)
        .split('\n')
        .map((line) => indent + line)
        .join('\n');
}

function* formatJson(matches: Match[], cpd: Cpd): Generator<string> {
    if (matches.length === 0) {
        yield '{\n  "duplicates": []\n}\n';
        return;
    }
    yield '{\n  "duplicates": [';
    let first = true;
    for (const match of matches) {
        yield `${first ? '' : ','}\n${stringifyNested(matchToJson(match, cpd), '    ')}`;
        first = false;
    }
    yield '\n  ]\n}\n';
}

// Mirrors PMD's CSVRenderer: a `lines,tokens,occurrences` header, then per
// duplication `<lines>,<tokens>,<occurrences>` followed by `<startLine>,"<file>"`
// for each occurrence.
function* formatCsv(matches: Match[], cpd: Cpd): Generator<string> {
    yield 'lines,tokens,occurrences';
    for (const match of matches) {
        const duplicate = matchToJson(match, cpd);
        const cells = [String(duplicate.lines), String(match.tokenCount), String(match.markCount)];
        for (const mark of match.marks) {
            const location = cpd.locationForMark(mark, match.tokenCount);
            cells.push(String(location.startLine), `"${location.path}"`);
        }
        yield `\n${cells.join(',')}`;
    }
    yield '\n';
}

// Mirrors PMD's CSVWithLinecountPerFileRenderer: no header; per duplication
// `<occurrences>,<tokens>` then `<startLine>,<lineCount>,"<file>"` per occurrence.
function* formatCsvWithLinecountPerFile(matches: Match[], cpd: Cpd): Generator<string> {
    let first = true;
    for (const match of matches) {
        const cells = [String(match.markCount), String(match.tokenCount)];
        for (const mark of match.marks) {
            const location = cpd.locationForMark(mark, match.tokenCount);
            const lineCount = location.endLine - location.startLine + 1;
            cells.push(String(location.startLine), String(lineCount), `"${location.path}"`);
        }
        yield `${first ? '' : '\n'}${cells.join(',')}`;
        first = false;
    }
    yield '\n';
}

// SARIF 2.1.0 for GitHub Code Scanning (`github/codeql-action/upload-sarif`).
// One result per duplication, anchored at its first occurrence; the other
// occurrences are relatedLocations. URIs are relative to cwd so GitHub maps them
// to the checked-out tree. The content fingerprint goes into partialFingerprints,
// so GitHub tracks an alert across commits even when the clone moves.
function* formatSarif(matches: Match[], cpd: Cpd): Generator<string> {
    const cwd = process.cwd();
    const physicalLocation = (location: MatchLocation) => ({
        physicalLocation: {
            artifactLocation: { uri: toPosix(path.relative(cwd, location.path)) },
            region: {
                startLine: location.startLine,
                startColumn: location.startColumn,
                endLine: location.endLine,
                endColumn: location.endColumn,
            },
        },
    });

    const resultFor = (match: Match) => {
        const [primary, ...others] = match.marks.map((mark) => cpd.locationForMark(mark, match.tokenCount));
        const elsewhere = others
            .map((location) => `${toPosix(path.relative(cwd, location.path))}:${location.startLine}`)
            .join(', ');
        return {
            ruleId: 'duplication',
            ruleIndex: 0,
            level: 'warning',
            message: {
                text: `Found a ${match.tokenCount} token (${match.markCount} occurrences) duplication${
                    elsewhere ? `; also at ${elsewhere}` : ''
                }.`,
            },
            locations: [physicalLocation(primary)],
            relatedLocations: others.map((location, index) => ({ id: index, ...physicalLocation(location) })),
            partialFingerprints: { 'cloneAlert/contentV1': fingerprint(cpd, match) },
        };
    };

    const log = {
        $schema: 'https://raw.githubusercontent.com/oasis-tcs/sarif-spec/master/Schemata/sarif-schema-2.1.0.json',
        version: '2.1.0',
        runs: [
            {
                tool: {
                    driver: {
                        name: 'clone-alert',
                        informationUri: 'https://github.com/BaryshevRS/clone-alert',
                        version: readVersion(),
                        rules: [
                            {
                                id: 'duplication',
                                name: 'Duplication',
                                shortDescription: { text: 'Duplicated code' },
                                fullDescription: { text: 'A span of duplicated tokens detected by clone-alert.' },
                                helpUri: 'https://github.com/BaryshevRS/clone-alert#readme',
                                defaultConfiguration: { level: 'warning' },
                            },
                        ],
                    },
                },
                results: [] as never[],
            },
        ],
    };

    // Stream the results array: serialize the log shell with `results: []`,
    // split it at that marker, and emit one serialized result per match between
    // the two halves — byte-identical to stringifying the fully populated log.
    const shell = JSON.stringify(log, null, 2);
    if (matches.length === 0) {
        yield `${shell}\n`;
        return;
    }
    const marker = /^([ ]*)"results": \[\]/m.exec(shell);
    if (!marker || marker.index < 0) {
        throw new Error('sarif: results marker not found');
    }
    const open = shell.indexOf('[]', marker.index) + 1;
    yield shell.slice(0, open);
    const indent = `${marker[1]}  `;
    let first = true;
    for (const match of matches) {
        yield `${first ? '' : ','}\n${stringifyNested(resultFor(match), indent)}`;
        first = false;
    }
    yield `\n${marker[1]}]`;
    yield `${shell.slice(open + 1)}\n`;
}

function matchToJson(match: Match, cpd: Cpd) {
    const files = match.marks.map((mark) => cpd.locationForMark(mark, match.tokenCount));
    return {
        lines: Math.max(0, ...files.map((file) => file.endLine - file.startLine + 1)),
        tokens: match.tokenCount,
        // The duplicated source itself, like jscpd's `fragment` field.
        fragment: cpd.codeFragment(match),
        files,
    };
}

function* formatXml(matches: Match[], cpd: Cpd): Generator<string> {
    yield '<?xml version="1.0" encoding="UTF-8"?>\n<pmd-cpd>';
    for (const match of matches) {
        const duplicate = matchToJson(match, cpd);
        const lines = [
            `  <duplication lines="${duplicate.lines}" tokens="${match.tokenCount}" occurrences="${match.markCount}">`,
        ];
        for (const mark of match.marks) {
            const location = cpd.locationForMark(mark, match.tokenCount);
            lines.push(
                `    <file path="${escapeXml(location.path)}" line="${location.startLine}" endline="${location.endLine}" column="${location.startColumn}" endcolumn="${location.endColumn}" />`
            );
        }
        // Like PMD's XMLRenderer: one <codefragment> per duplication with the source
        // slice of the first occurrence, after the <file> elements.
        lines.push(`    <codefragment><![CDATA[${escapeCdata(cpd.codeFragment(match))}]]></codefragment>`);
        lines.push('  </duplication>');
        yield `\n${lines.join('\n')}`;
    }
    yield '\n</pmd-cpd>\n';
}

function escapeXml(value: string): string {
    return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// CDATA cannot contain the `]]>` terminator; split it across two sections so the
// embedded source survives verbatim.
function escapeCdata(value: string): string {
    return value.replace(/]]>/g, ']]]]><![CDATA[>');
}

// jscpd-style markdown: a title, a one-line summary, then per duplication two
// occurrence locations and a fenced code block with the duplicated source.
function* formatMarkdown(matches: Match[], cpd: Cpd): Generator<string> {
    if (matches.length === 0) {
        yield '# Copy/paste detection report\n\nNo duplicates found.\n\n';
        return;
    }
    yield `# Copy/paste detection report\n\n> Found ${matches.length} ${matches.length === 1 ? 'clone' : 'clones'}.\n`;
    for (const match of matches) {
        const locations = match.marks.map((mark) => cpd.locationForMark(mark, match.tokenCount));
        const out = [`## Clone (${match.tokenCount} tokens, ${match.markCount} occurrences)`, ''];
        for (const location of locations) {
            out.push(
                ` - \`${toPosix(location.path)}\` [${location.startLine}:${location.startColumn} - ${location.endLine}:${location.endColumn}]`
            );
        }
        out.push('', '```', cpd.codeFragment(match), '```', '');
        yield `\n${out.join('\n')}`;
    }
    yield '\n';
}

// Compact, token-frugal listing for LLM/agent pipelines, modelled on jscpd's `ai`
// reporter: one line per duplication (occurrences joined by ` ~ `), a shared
// directory prefix stripped to save tokens, then a `---` and the stats summary.
// No code, no colors.
function* formatAi(matches: Match[], cpd: Cpd): Generator<string> {
    if (matches.length === 0) {
        return;
    }
    const locationsByMatch = matches.map((match) =>
        match.marks.map((mark) => cpd.locationForMark(mark, match.tokenCount))
    );
    const prefix = commonDirPrefix(locationsByMatch.flat().map((location) => toPosix(location.path)));
    for (const locations of locationsByMatch) {
        const line = locations
            .map(
                (location) => `${toPosix(location.path).slice(prefix.length)}:${location.startLine}-${location.endLine}`
            )
            .join(' ~ ');
        yield `${line}\n`;
    }
    yield `---\n${formatStatsLine(computeStats(matches, cpd))}\n`;
}

// A shields.io endpoint payload (https://shields.io/badges/endpoint-badge):
// host this JSON anywhere and point `img.shields.io/endpoint?url=...` at it, so
// shields renders the badge. Marketing trinket, not a gate: color from a fixed
// scale rewarding near-zero, with zero clones as the bright-green hero state.
function formatShields(matches: Match[], cpd: Cpd): string {
    const stats = computeStats(matches, cpd);
    const message = stats.clones === 0 ? '0 clones' : `${stats.percentage.toFixed(1)}%`;
    const color =
        stats.clones === 0
            ? 'brightgreen' // the flex
            : stats.percentage <= 3
              ? 'green' // clean
              : stats.percentage <= 10
                ? 'yellow' // has debt
                : 'red'; // bad
    const payload = { schemaVersion: 1, label: 'clone-alert', message, color };
    return `${JSON.stringify(payload, null, 2)}\n`;
}

// Longest shared directory prefix (ending at a `/`) of posix paths, so we strip
// whole directories rather than a partial filename.
function commonDirPrefix(paths: string[]): string {
    if (paths.length === 0) {
        return '';
    }
    let prefix = paths[0];
    for (const candidate of paths) {
        while (!candidate.startsWith(prefix)) {
            prefix = prefix.slice(0, -1);
        }
        if (prefix === '') {
            return '';
        }
    }
    const slash = prefix.lastIndexOf('/');
    return slash >= 0 ? prefix.slice(0, slash + 1) : '';
}

function readVersion(): string {
    const pkg = JSON.parse(fs.readFileSync(path.resolve(__dirname, '..', 'package.json'), 'utf-8')) as {
        version?: string;
    };
    return pkg.version ?? '0.0.0';
}

if (require.main === module) {
    void main(process.argv.slice(2)).then((exitCode) => {
        process.exitCode = exitCode;
    });
}

export { collectFiles, main, parseArgs };
