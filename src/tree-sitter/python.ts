import type { TreeSitterRules } from './language';

export const python: TreeSitterRules = {
    comments: new Set(['comment']),
    atomicLiterals: new Set(['string', 'concatenated_string']),
    literals: new Set(['integer', 'float', 'true', 'false', 'none']),
    identifiers: new Set(['identifier']),
};
