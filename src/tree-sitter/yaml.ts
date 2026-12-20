import type { TreeSitterRules } from './language';

export const yaml: TreeSitterRules = {
    comments: new Set(['comment']),
    atomicLiterals: new Set(['block_scalar', 'double_quote_scalar', 'single_quote_scalar']),
    literals: new Set([
        'boolean_scalar',
        'float_scalar',
        'integer_scalar',
        'null_scalar',
        'string_scalar',
        'timestamp_scalar',
    ]),
    identifiers: new Set(['anchor_name', 'alias_name']),
};
