import type { TreeSitterRules } from './language';

export const java: TreeSitterRules = {
    comments: new Set(['line_comment', 'block_comment']),
    atomicLiterals: new Set(['character_literal', 'string_literal']),
    literals: new Set([
        'binary_integer_literal',
        'decimal_floating_point_literal',
        'decimal_integer_literal',
        'false',
        'hex_floating_point_literal',
        'hex_integer_literal',
        'null_literal',
        'octal_integer_literal',
        'true',
    ]),
    identifiers: new Set(['identifier', 'type_identifier']),
};
