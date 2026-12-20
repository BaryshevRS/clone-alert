export type NativeScan = (source: string, dialect: number) => Uint32Array;

interface NativeBinding {
    scan: NativeScan;
    analyze(ids: Int32Array, minimum: number): Uint32Array;
    extractAngularInlineTemplates?(filePath: string, source: string): { code: string; offset: number }[] | undefined;
}

function loadNativeBinding(): NativeBinding | undefined {
    if (process.env.CLONE_ALERT_DISABLE_NATIVE === '1') return;

    const { platform, arch } = process;
    if (arch !== 'x64' && arch !== 'arm64') return;
    if (platform !== 'darwin' && platform !== 'win32' && platform !== 'linux') return;
    const target = platform === 'linux' ? `${platform}-${arch}-gnu` : `${platform}-${arch}`;
    try {
        if (platform === 'linux') {
            const report = process.report.getReport() as { header: { glibcVersionRuntime?: string } };
            if (!report.header.glibcVersionRuntime) return;
        }
        const binding: Partial<NativeBinding> = require(`@clone-alert/${target}`);
        if (typeof binding.scan === 'function' && typeof binding.analyze === 'function') {
            return binding as NativeBinding;
        }
    } catch {
        // An optional binary can be absent or fail to load on this system.
    }
}

export const nativeBinding = loadNativeBinding();
