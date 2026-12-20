import type { TreeSitterRules } from './language';

export const ruby: TreeSitterRules = {
    comments: new Set(['comment']),
    atomicLiterals: new Set([
        'bare_string',
        'character',
        'chained_string',
        'delimited_symbol',
        'heredoc_beginning',
        'heredoc_body',
        'regex',
        'string',
    ]),
    literals: new Set(['false', 'float', 'hash_key_symbol', 'integer', 'nil', 'simple_symbol', 'true']),
    identifiers: new Set(['class_variable', 'constant', 'global_variable', 'identifier', 'instance_variable']),
};
