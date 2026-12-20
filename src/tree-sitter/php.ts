import type { TreeSitterRules } from './language';

export const php: TreeSitterRules = {
    comments: new Set(['comment']),
    atomicLiterals: new Set(['string', 'encapsed_string', 'heredoc', 'nowdoc']),
    literals: new Set(['integer', 'float', 'boolean', 'null']),
    identifiers: new Set(['name']),
    ignoredTokens: new Set(['php_tag', 'php_end_tag', 'text']),
};
