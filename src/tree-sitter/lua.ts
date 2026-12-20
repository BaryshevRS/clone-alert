import type { TreeSitterRules } from './language';

export const lua: TreeSitterRules = {
    comments: new Set(['comment', 'hash_bang_line']),
    atomicLiterals: new Set(['string']),
    literals: new Set(['false', 'nil', 'number', 'true']),
    identifiers: new Set(['identifier']),
};
