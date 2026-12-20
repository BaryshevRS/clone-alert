import { readFileSync } from 'node:fs';
import { extname } from 'node:path';
import { parentPort, workerData } from 'node:worker_threads';
import { nativeBinding } from './native-binding';
import { scanWithTsrs } from './native-tokens';
import { isScriptExtension, scriptKindFor, type TokenizeOptions } from './tokenizers';

export type ScanResult = { path: string; source: string; spans?: Uint32Array } | { path: string; error: string };

const port = parentPort;
if (port) {
    const options: TokenizeOptions = workerData;
    port.on('message', (paths: string[]) => {
        const buffers: ArrayBuffer[] = [];
        const results: ScanResult[] = paths.map((path) => {
            try {
                const source = readFileSync(path, 'utf8');
                const ext = extname(path).toLowerCase();
                const spans =
                    nativeBinding && isScriptExtension(ext)
                        ? scanWithTsrs(nativeBinding.scan, path, source, options, scriptKindFor(ext))
                        : undefined;
                if (spans && spans.buffer instanceof ArrayBuffer) buffers.push(spans.buffer);
                return { path, source, spans };
            } catch (error) {
                return { path, error: (error as Error).message };
            }
        });
        port.postMessage(results, buffers);
    });
}
