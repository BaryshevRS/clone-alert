import type { TreeSitterRules } from './language';

export const swift: TreeSitterRules = {
    comments: new Set(['comment', 'multiline_comment', 'shebang_line']),
    atomicLiterals: new Set([
        'boolean_literal',
        'line_string_literal',
        'multi_line_string_literal',
        'raw_string_literal',
        'regex_literal',
    ]),
    literals: new Set([
        'bin_literal',
        'hex_literal',
        'integer_literal',
        'nil',
        'oct_literal',
        'real_literal',
        'special_literal',
    ]),
    identifiers: new Set(['identifier', 'simple_identifier', 'type_identifier']),
};
