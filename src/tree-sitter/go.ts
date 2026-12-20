import type { TreeSitterRules } from './language';

export const go: TreeSitterRules = {
    comments: new Set(['comment']),
    atomicLiterals: new Set(['interpreted_string_literal', 'raw_string_literal', 'rune_literal']),
    literals: new Set(['int_literal', 'float_literal', 'imaginary_literal', 'true', 'false', 'nil']),
    identifiers: new Set(['identifier', 'field_identifier', 'type_identifier', 'package_identifier']),
};
