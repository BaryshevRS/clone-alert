import type { TreeSitterRules } from './language';

export const c: TreeSitterRules = {
    comments: new Set(['comment']),
    atomicLiterals: new Set(['char_literal', 'concatenated_string', 'string_literal', 'system_lib_string']),
    literals: new Set(['false', 'null', 'number_literal', 'true']),
    identifiers: new Set(['field_identifier', 'identifier', 'statement_identifier', 'type_identifier']),
};
