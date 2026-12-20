import type { TreeSitterRules } from './language';

export const sql: TreeSitterRules = {
    comments: new Set(['comment', 'marginalia']),
    atomicLiterals: new Set(['literal']),
    literals: new Set([]),
    identifiers: new Set(['identifier']),
};
