import type { TreeSitterRules } from './language';

export const cpp: TreeSitterRules = {
    comments: new Set(['comment']),
    atomicLiterals: new Set([
        'char_literal',
        'concatenated_string',
        'raw_string_literal',
        'string_literal',
        'system_lib_string',
        'user_defined_literal',
    ]),
    literals: new Set(['false', 'null', 'number_literal', 'true']),
    identifiers: new Set([
        'field_identifier',
        'identifier',
        'namespace_identifier',
        'statement_identifier',
        'type_identifier',
    ]),
};
