import type { TreeSitterRules } from './language';

export const rust: TreeSitterRules = {
    comments: new Set(['comment', 'line_comment', 'block_comment']),
    atomicLiterals: new Set(['raw_string_literal', 'string_literal', 'char_literal']),
    literals: new Set(['integer_literal', 'float_literal', 'boolean_literal', 'true', 'false']),
    identifiers: new Set(['identifier', 'field_identifier', 'type_identifier', 'shorthand_field_identifier']),
};
