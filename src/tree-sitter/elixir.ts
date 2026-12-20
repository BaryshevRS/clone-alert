import type { TreeSitterRules } from './language';

export const elixir: TreeSitterRules = {
    comments: new Set(['comment']),
    atomicLiterals: new Set(['charlist', 'quoted_atom', 'quoted_keyword', 'sigil', 'string']),
    literals: new Set(['atom', 'boolean', 'char', 'float', 'integer', 'keyword', 'nil']),
    identifiers: new Set(['alias', 'identifier']),
};
