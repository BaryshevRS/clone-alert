import { cpSync, copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const platforms = [
    'darwin-arm64',
    'darwin-x64',
    'linux-arm64-gnu',
    'linux-x64-gnu',
    'win32-arm64',
    'win32-x64',
];
const packageName = (platform) => `@baryshevrs/clone-alert-${platform}`;
const manifest = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
const target = process.argv[2];
if (target !== 'main' && !platforms.includes(target)) throw new Error(`Invalid package target ${target}`);

const directory = path.join(root, 'release-packages', target);
mkdirSync(directory, { recursive: true });

let contents;
if (target === 'main') {
    contents = {
        ...manifest,
        optionalDependencies: Object.fromEntries(platforms.map((platform) => [packageName(platform), manifest.version])),
    };
    cpSync(path.join(root, 'dist'), path.join(directory, 'dist'), { recursive: true });
    copyFileSync(path.join(root, 'README.md'), path.join(directory, 'README.md'));
} else {
    const [os, cpu] = target.split('-');
    const libc = os === 'linux' ? { libc: ['glibc'] } : {};
    if (os !== process.platform || cpu !== process.arch) {
        throw new Error(`Expected ${os}/${cpu} to package ${target}, got ${process.platform}/${process.arch}`);
    }
    contents = {
        name: packageName(target),
        version: manifest.version,
        description: `Native clone-alert scanner and match engine for ${target}`,
        license: manifest.license,
        repository: manifest.repository,
        engines: manifest.engines,
        publishConfig: { access: 'public' },
        os: [os],
        cpu: [cpu],
        ...libc,
        main: 'clone_alert.node',
        files: ['clone_alert.node', 'LICENSE'],
    };
    copyFileSync(path.join(root, 'native/build/Release/clone_alert.node'), path.join(directory, 'clone_alert.node'));
}
copyFileSync(path.join(root, 'LICENSE'), path.join(directory, 'LICENSE'));
writeFileSync(path.join(directory, 'package.json'), `${JSON.stringify(contents, null, 2)}\n`);
