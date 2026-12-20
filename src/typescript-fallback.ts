type TypeScriptModules = {
    'typescript/ast': typeof import('typescript/ast', { with: { 'resolution-mode': 'import' }});
    'typescript/sync': typeof import('typescript/sync', { with: { 'resolution-mode': 'import' }});
};

const modules: Partial<TypeScriptModules> = {};

export class TypeScriptFallbackError extends Error {}

export function loadTypeScript<Module extends keyof TypeScriptModules>(name: Module): TypeScriptModules[Module] {
    const loaded = modules[name];
    if (loaded) return loaded;

    let path: string;
    try {
        path = require.resolve(name);
    } catch (error) {
        const code = (error as NodeJS.ErrnoException).code;
        if (code !== 'MODULE_NOT_FOUND' && code !== 'ERR_PACKAGE_PATH_NOT_EXPORTED') throw error;
        const version = require('../package.json').devDependencies.typescript;
        throw new TypeScriptFallbackError(
            `This input requires the TypeScript fallback. Install typescript@${version} alongside clone-alert.`,
            { cause: error }
        );
    }

    const result = require(path) as TypeScriptModules[Module];
    modules[name] = result;
    return result;
}
