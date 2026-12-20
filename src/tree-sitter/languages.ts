import type { bash } from './bash';
import type { c } from './c';
import type { cpp } from './cpp';
import type { csharp } from './csharp';
import type { elixir } from './elixir';
import type { go } from './go';
import type { java } from './java';
import type { kotlin } from './kotlin';
import type { TreeSitterLanguage } from './language';
import type { lua } from './lua';
import type { php } from './php';
import type { python } from './python';
import type { ruby } from './ruby';
import type { rust } from './rust';
import type { sql } from './sql';
import type { swift } from './swift';
import type { yaml } from './yaml';

const supportedLanguages: readonly TreeSitterLanguage[] = [
    {
        id: 'python',
        extensions: ['.py'],
        grammarPackage: '@ast-grep/lang-python',
        loadRules: () => (require('./python') as { python: typeof python }).python,
    },
    {
        id: 'go',
        extensions: ['.go'],
        grammarPackage: '@ast-grep/lang-go',
        loadRules: () => (require('./go') as { go: typeof go }).go,
    },
    {
        id: 'rust',
        extensions: ['.rs'],
        grammarPackage: '@ast-grep/lang-rust',
        loadRules: () => (require('./rust') as { rust: typeof rust }).rust,
    },
    {
        id: 'php',
        extensions: ['.php'],
        grammarPackage: '@ast-grep/lang-php',
        loadRules: () => (require('./php') as { php: typeof php }).php,
    },
    {
        id: 'yaml',
        extensions: ['.yaml', '.yml'],
        grammarPackage: '@ast-grep/lang-yaml',
        loadRules: () => (require('./yaml') as { yaml: typeof yaml }).yaml,
    },
    {
        id: 'java',
        extensions: ['.java'],
        grammarPackage: '@ast-grep/lang-java',
        loadRules: () => (require('./java') as { java: typeof java }).java,
    },
    {
        id: 'csharp',
        extensions: ['.cs'],
        grammarPackage: '@ast-grep/lang-csharp',
        loadRules: () => (require('./csharp') as { csharp: typeof csharp }).csharp,
    },
    {
        id: 'c',
        extensions: ['.c', '.h'],
        grammarPackage: '@ast-grep/lang-c',
        loadRules: () => (require('./c') as { c: typeof c }).c,
    },
    {
        id: 'cpp',
        extensions: ['.cc', '.cpp', '.cxx', '.c++', '.hh', '.hpp', '.hxx', '.h++'],
        grammarPackage: '@ast-grep/lang-cpp',
        loadRules: () => (require('./cpp') as { cpp: typeof cpp }).cpp,
    },
    {
        id: 'kotlin',
        extensions: ['.kt', '.kts'],
        grammarPackage: '@ast-grep/lang-kotlin',
        loadRules: () => (require('./kotlin') as { kotlin: typeof kotlin }).kotlin,
    },
    {
        id: 'swift',
        extensions: ['.swift'],
        grammarPackage: '@ast-grep/lang-swift',
        loadRules: () => (require('./swift') as { swift: typeof swift }).swift,
    },
    {
        id: 'ruby',
        extensions: ['.rb', '.rbw', '.gemspec'],
        grammarPackage: '@ast-grep/lang-ruby',
        loadRules: () => (require('./ruby') as { ruby: typeof ruby }).ruby,
    },
    {
        id: 'lua',
        extensions: ['.lua'],
        grammarPackage: '@ast-grep/lang-lua',
        loadRules: () => (require('./lua') as { lua: typeof lua }).lua,
    },
    {
        id: 'bash',
        extensions: ['.sh', '.bash', '.bats'],
        grammarPackage: '@ast-grep/lang-bash',
        loadRules: () => (require('./bash') as { bash: typeof bash }).bash,
    },
    {
        id: 'sql',
        extensions: ['.sql'],
        grammarPackage: '@ast-grep/lang-sql',
        loadRules: () => (require('./sql') as { sql: typeof sql }).sql,
    },
    {
        id: 'elixir',
        extensions: ['.ex', '.exs'],
        grammarPackage: '@ast-grep/lang-elixir',
        loadRules: () => (require('./elixir') as { elixir: typeof elixir }).elixir,
    },
];

const byExtension = new Map(
    supportedLanguages.flatMap((language) => language.extensions.map((extension) => [extension, language] as const))
);

export function languages(): readonly TreeSitterLanguage[] {
    return supportedLanguages;
}

export function treeSitterLanguage(ext: string): TreeSitterLanguage | undefined {
    return byExtension.get(ext);
}
