import type { TreeSitterRules } from './language';

export const csharp: TreeSitterRules = {
    comments: new Set(['comment', 'shebang_directive']),
    atomicLiterals: new Set([
        'boolean_literal',
        'character_literal',
        'interpolated_string_expression',
        'raw_string_literal',
        'string_literal',
        'verbatim_string_literal',
    ]),
    literals: new Set(['integer_literal', 'null_literal', 'real_literal']),
    identifiers: new Set(['identifier']),
};
