import { cpSync, copyFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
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
        files: ['clone_alert.node', 'LICENSE', 'THIRD_PARTY_LICENSES.txt'],
    };
    copyFileSync(path.join(root, 'native/build/Release/clone_alert.node'), path.join(directory, 'clone_alert.node'));
    const cargoMetadata = JSON.parse(readFileSync(path.join(root, 'release-packages/cargo-metadata.json'), 'utf8'));
    const notices = cargoMetadata.packages.filter((dependency) => dependency.source).map((dependency) => {
        const source = path.dirname(dependency.manifest_path);
        const files = readdirSync(source, { withFileTypes: true })
            .filter((entry) => entry.isFile() && /^(?:licen[cs]e|notice|copying)(?:[._-]|$)/i.test(entry.name))
            .map((entry) => entry.name);
        if (dependency.license_file && !files.includes(dependency.license_file)) files.push(dependency.license_file);
        const heading = `${dependency.name} ${dependency.version} (${dependency.license ?? 'see license text'})`;
        return [heading, ...files.sort().map((file) => readFileSync(path.join(source, file), 'utf8'))].join('\n\n');
    });
    writeFileSync(path.join(directory, 'THIRD_PARTY_LICENSES.txt'), `${notices.join('\n\n---\n\n')}\n`);
}
copyFileSync(path.join(root, 'LICENSE'), path.join(directory, 'LICENSE'));
writeFileSync(path.join(directory, 'package.json'), `${JSON.stringify(contents, null, 2)}\n`);
