import type { TreeSitterLanguage } from './language';

const supportedLanguages: readonly TreeSitterLanguage[] = [
    {
        id: 'python',
        extensions: ['.py'],
        grammarPackage: '@ast-grep/lang-python',
        loadRules: () => require('./python').python,
    },
    {
        id: 'go',
        extensions: ['.go'],
        grammarPackage: '@ast-grep/lang-go',
        loadRules: () => require('./go').go,
    },
    {
        id: 'rust',
        extensions: ['.rs'],
        grammarPackage: '@ast-grep/lang-rust',
        loadRules: () => require('./rust').rust,
    },
    {
        id: 'php',
        extensions: ['.php'],
        grammarPackage: '@ast-grep/lang-php',
        loadRules: () => require('./php').php,
    },
    {
        id: 'yaml',
        extensions: ['.yaml', '.yml'],
        grammarPackage: '@ast-grep/lang-yaml',
        loadRules: () => require('./yaml').yaml,
    },
    {
        id: 'java',
        extensions: ['.java'],
        grammarPackage: '@ast-grep/lang-java',
        loadRules: () => require('./java').java,
    },
    {
        id: 'csharp',
        extensions: ['.cs'],
        grammarPackage: '@ast-grep/lang-csharp',
        loadRules: () => require('./csharp').csharp,
    },
    {
        id: 'c',
        extensions: ['.c', '.h'],
        grammarPackage: '@ast-grep/lang-c',
        loadRules: () => require('./c').c,
    },
    {
        id: 'cpp',
        extensions: ['.cc', '.cpp', '.cxx', '.c++', '.hh', '.hpp', '.hxx', '.h++'],
        grammarPackage: '@ast-grep/lang-cpp',
        loadRules: () => require('./cpp').cpp,
    },
    {
        id: 'kotlin',
        extensions: ['.kt', '.kts'],
        grammarPackage: '@ast-grep/lang-kotlin',
        loadRules: () => require('./kotlin').kotlin,
    },
    {
        id: 'swift',
        extensions: ['.swift'],
        grammarPackage: '@ast-grep/lang-swift',
        loadRules: () => require('./swift').swift,
    },
    {
        id: 'ruby',
        extensions: ['.rb', '.rbw', '.gemspec'],
        grammarPackage: '@ast-grep/lang-ruby',
        loadRules: () => require('./ruby').ruby,
    },
    {
        id: 'lua',
        extensions: ['.lua'],
        grammarPackage: '@ast-grep/lang-lua',
        loadRules: () => require('./lua').lua,
    },
    {
        id: 'bash',
        extensions: ['.sh', '.bash', '.bats'],
        grammarPackage: '@ast-grep/lang-bash',
        loadRules: () => require('./bash').bash,
    },
    {
        id: 'sql',
        extensions: ['.sql'],
        grammarPackage: '@ast-grep/lang-sql',
        loadRules: () => require('./sql').sql,
    },
    {
        id: 'elixir',
        extensions: ['.ex', '.exs'],
        grammarPackage: '@ast-grep/lang-elixir',
        loadRules: () => require('./elixir').elixir,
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
