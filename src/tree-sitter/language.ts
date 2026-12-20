export interface TreeSitterLanguage {
    id: string;
    extensions: readonly string[];
    grammarPackage: string;
    loadRules(): TreeSitterRules;
}

export interface TreeSitterRules {
    comments: ReadonlySet<string>;
    /** Literal nodes emitted as a single token even when they have children. */
    atomicLiterals: ReadonlySet<string>;
    literals: ReadonlySet<string>;
    identifiers: ReadonlySet<string>;
    ignoredTokens?: ReadonlySet<string>;
}
