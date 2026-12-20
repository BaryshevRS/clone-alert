import type { TreeSitterRules } from './language';

export const bash: TreeSitterRules = {
    comments: new Set(['comment']),
    atomicLiterals: new Set(['ansi_c_string', 'heredoc_body', 'heredoc_start', 'raw_string']),
    literals: new Set(['number', 'regex', 'string_content']),
    identifiers: new Set(['special_variable_name', 'variable_name']),
};
