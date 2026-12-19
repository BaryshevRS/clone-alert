const assert = require('node:assert/strict');
const fs = require('node:fs');
const { createRequire } = require('node:module');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const cwd = path.resolve(process.argv[2]);
const consumer = createRequire(path.join(cwd, 'package.json'));
const entry = consumer.resolve('clone-alert');
const bin = path.join(path.dirname(entry), 'cli.js');
const bindingPath = path.join(path.dirname(entry), 'native-binding.js');
const expected = process.argv[3] !== '--fallback';
if (expected) {
    const target = `${process.platform}-${process.arch}${process.platform === 'linux' ? '-gnu' : ''}`;
    const addon = createRequire(entry)(`@baryshevrs/clone-alert-${target}`);
    assert.equal(typeof addon.scan, 'function');
    assert.equal(typeof addon.analyze, 'function');
}
const { nativeBinding } = require(bindingPath);
assert.equal(Boolean(nativeBinding), expected, 'Unexpected native addon selection');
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
    const fallback = spawnSync(process.execPath, args, {
        cwd, encoding: 'utf8', env: { ...process.env, CLONE_ALERT_DISABLE_NATIVE: '1' },
    });
    const selected = spawnSync(process.execPath, args, { cwd, encoding: 'utf8' });
    assert.equal(fallback.status, 0, fallback.stderr);
    assert.equal(selected.status, 0, selected.stderr);
    assert.equal(selected.stdout, fallback.stdout);
    assert.match(selected.stdout, /one\.tsx/);
    assert.doesNotMatch(selected.stdout, /one\.ts"/);
}

const { Cpd } = require(entry);
const cpd = new Cpd({ minTileSize: 8, ignoreIdentifiers: true, ignoreLiterals: true });
cpd.addSource('one.ts', 'function apple() { return compute(x + 1, y); }');
cpd.addSource('two.ts', 'function orange() { return compute(x + 2, y); }');
assert.equal(cpd.run().length, 1);
console.log(`clone-alert installed and smoke-tested (${nativeBinding ? 'native' : 'fallback'})`);
