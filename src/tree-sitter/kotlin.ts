import type { TreeSitterRules } from './language';

export const kotlin: TreeSitterRules = {
    comments: new Set(['line_comment', 'multiline_comment', 'shebang_line']),
    atomicLiterals: new Set([
        'boolean_literal',
        'character_literal',
        'long_literal',
        'string_literal',
        'unsigned_literal',
    ]),
    literals: new Set(['bin_literal', 'hex_literal', 'integer_literal', 'null', 'real_literal']),
    identifiers: new Set(['identifier', 'interpolated_identifier', 'simple_identifier', 'type_identifier']),
};
