const assert = require('node:assert/strict');
const fs = require('node:fs');
const { createRequire } = require('node:module');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const cwd = path.resolve(process.argv[2]);
const consumer = createRequire(path.join(cwd, 'package.json'));
const entry = consumer.resolve('clone-alert');
const requireFromEntry = createRequire(entry);
const manifest = consumer('clone-alert/package.json');
assert.equal(manifest.name, 'clone-alert');
assert.deepEqual(manifest.optionalDependencies, {
    '@clone-alert/darwin-arm64': manifest.version,
    '@clone-alert/darwin-x64': manifest.version,
    '@clone-alert/linux-arm64-gnu': manifest.version,
    '@clone-alert/linux-x64-gnu': manifest.version,
    '@clone-alert/win32-arm64': manifest.version,
    '@clone-alert/win32-x64': manifest.version,
}, 'The installed package must pin all six @clone-alert binary packages to its own version');
const bin = path.join(path.dirname(entry), 'cli.js');
const bindingPath = path.join(path.dirname(entry), 'native-binding.js');
const { nativeBinding } = require(bindingPath);
const expected = process.argv[3] !== '--fallback';
const reference = process.argv[4] && createRequire(path.join(path.resolve(process.argv[4]), 'package.json'));
const referenceBin = reference && path.join(path.dirname(reference.resolve('clone-alert')), 'cli.js');
if (expected) {
    assert.throws(() => requireFromEntry.resolve('typescript'), { code: 'MODULE_NOT_FOUND' });
    const target = `${process.platform}-${process.arch}${process.platform === 'linux' ? '-gnu' : ''}`;
    const addon = requireFromEntry(`@clone-alert/${target}`);
    assert.equal(nativeBinding, addon, 'The loader must select the installed @clone-alert addon');
    assert.equal(typeof addon.scan, 'function');
    assert.equal(typeof addon.analyze, 'function');
    assert.equal(typeof addon.extractAngularInlineTemplates, 'function');
}
assert.equal(Boolean(nativeBinding), expected, 'Unexpected native addon selection');
if (nativeBinding) {
    const { projectNativeSpans, scanWithTsrs } = require(path.join(path.dirname(entry), 'native-tokens.js'));
    const { scriptKindFor } = require(path.join(path.dirname(entry), 'tokenizers.js'));
    const source = 'const before = "😀";\r\n/* CPD-OFF */\r\nconst hidden = 1;\r\n/* CPD-ON */\r\n' +
        'const after = `value ${2}`;\n// CPD-OFF\nconst untilEof = 3;';
    for (const ext of ['.ts', '.d.ts', '.mts', '.cts', '.tsx', '.js', '.mjs', '.cjs', '.jsx']) {
        const file = `fixture${ext}`;
        const spans = scanWithTsrs(nativeBinding.scan, file, source, {}, scriptKindFor(path.extname(file)));
        assert.deepEqual([...spans.slice(0, 2)], [0, 0], file);
        const images = projectNativeSpans(source, spans, {}).map(({ image }) => image);
        assert(images.includes('before') && images.includes('after'), file);
        assert(!images.includes('hidden') && !images.includes('untilEof'), file);
        assert.equal(images.includes('`value ${2}`'), /\.(?:[mc]?js|jsx)$/.test(file), file);
    }
    const hashbang = '#!/usr/bin/env node\nconst regexp = /^#!\\s/;';
    const spans = scanWithTsrs(nativeBinding.scan, 'fixture.cjs', hashbang, {}, scriptKindFor('.cjs'));
    const images = projectNativeSpans(hashbang, spans, {}).map(({ image }) => image);
    assert.deepEqual(images.slice(0, 7), ['const', 'regexp', '=', '/', '^', '#', '!']);

    const component = '/*😀*/ @Component({ template: `<p>\\u{1F600}\r\n{{value}}</p>` }) class C {}';
    assert.deepEqual(nativeBinding.extractAngularInlineTemplates('pkg/../component.ts', component), [
        { code: '<p>😀\n{{value}}</p>', offset: component.indexOf('`') + 1 },
    ]);
    assert.deepEqual(nativeBinding.extractAngularInlineTemplates('component.ts', 'class C {}'), []);
    assert.equal(nativeBinding.extractAngularInlineTemplates('component.ts', `${component}\nconst broken =`), undefined);
}
const files = path.join(cwd, 'shared подкаталог');
fs.mkdirSync(files, { recursive: true });

for (const [prefix, word, number] of [['one', 'alpha', 123], ['two', 'beta', 456]]) {
    fs.writeFileSync(
        path.join(files, `${prefix}.tsx`),
        `function ${word}(input: number) { return <article title="common">{input * ${number} + offset}</article>; }\n` +
        'const common = shared.calculate(value * 5 + helper(argument));\n'
    );
    fs.writeFileSync(path.join(files, `${prefix}.jsx`), 'export const element = <p>{items.map(formatItem)}</p>;\n');
    fs.writeFileSync(path.join(files, `${prefix}.ts`),
        '/* CPD-OFF */\nexport const ignored = [one, two, three, four];\n/* CPD-ON */\n'
    );
}

for (const flags of [[], ['--ignore-identifiers', '--ignore-literals']]) {
    const args = [bin, '--files', files, '--minimum-tokens', '12', '--format', 'json',
        '--no-config', '--no-gitignore', '--no-fail-on-violation', ...flags];
    const selected = spawnSync(process.execPath, args, { cwd, encoding: 'utf8' });
    assert.equal(selected.status, 0, selected.stderr);
    assert.match(selected.stdout, /one\.tsx/);
    assert.doesNotMatch(selected.stdout, /one\.ts"/);
    if (referenceBin) {
        const native = spawnSync(process.execPath, [referenceBin, ...args.slice(1)], { cwd, encoding: 'utf8' });
        assert.equal(native.status, 0, native.stderr);
        assert.equal(selected.stdout, native.stdout);
    }
}

if (expected) {
    const missingFallback = spawnSync(process.execPath, [bin, '--files', files, '--no-config', '--skip-lexical-errors'], {
        cwd, encoding: 'utf8', env: { ...process.env, CLONE_ALERT_DISABLE_NATIVE: '1' },
    });
    assert.equal(missingFallback.status, 2, missingFallback.stderr);
    assert.match(missingFallback.stderr, /Install typescript@\S+ alongside clone-alert/);
}

const { extractAngularInlineTemplates } = require(path.join(path.dirname(entry), 'angular.js'));
assert.deepEqual(extractAngularInlineTemplates('c.ts', '@Component({ template: "<p>{{a}}</p>" }) class C {}'), [
    { code: '<p>{{a}}</p>', line: 1, col: 25 },
]);
const malformed = '@Component({ template: "<p>{{a}}</p>" }) class C {}\nconst broken =';
if (expected) {
    assert.throws(() => extractAngularInlineTemplates('c.ts', malformed), /requires the TypeScript fallback/);
} else {
    assert.deepEqual(extractAngularInlineTemplates('c.ts', malformed), [{ code: '<p>{{a}}</p>', line: 1, col: 25 }]);
}

const { Cpd } = require(entry);
const cpd = new Cpd({ minTileSize: 8, ignoreIdentifiers: true, ignoreLiterals: true });
cpd.addSource('one.ts', 'function apple() { return compute(x + 1, y); }');
cpd.addSource('two.ts', 'function orange() { return compute(x + 2, y); }');
assert.equal(cpd.run().length, 1);
console.log(`clone-alert installed and smoke-tested (${nativeBinding ? 'native' : 'fallback'})`);
