import { join } from 'node:path';
import { Worker } from 'node:worker_threads';
import type { ScanResult } from './scan-worker';
import type { TokenizeOptions } from './tokenizers';

export const scanBatchSize = 16;

type Batch = { files: ScanResult[] } | { error: Error };

function requestBatch(worker: Worker, batch: readonly string[], failure: Error | undefined): Promise<Batch> {
    return new Promise<Batch>((resolve) => {
        if (failure) {
            resolve({ error: failure });
            return;
        }
        function settle(value: Batch) {
            worker.off('message', onMessage);
            worker.off('error', onError);
            worker.off('exit', onExit);
            resolve(value);
        }
        const onMessage = (files: ScanResult[]) => settle({ files });
        const onError = (error: Error) => settle({ error });
        const onExit = (code: number) => onError(new Error(`Scan worker exited with code ${code}`));
        worker.once('message', onMessage);
        worker.once('error', onError);
        worker.once('exit', onExit);
        try {
            worker.postMessage(batch);
        } catch (error) {
            onError(error as Error);
        }
    });
}

export async function* scanInParallel(paths: readonly string[], options: TokenizeOptions): AsyncGenerator<ScanResult> {
    const workers: Worker[] = [];
    const pending: { worker: Worker; result: Promise<Batch> }[] = [];
    const failures = new Map<Worker, Error>();
    let cursor = 0;

    function enqueue(worker: Worker) {
        if (cursor >= paths.length) return;
        const batch = paths.slice(cursor, cursor + scanBatchSize);
        cursor += batch.length;
        const result = requestBatch(worker, batch, failures.get(worker));
        pending.push({ worker, result });
    }

    try {
        for (let i = 0; i < 2; i++) {
            const worker = new Worker(join(__dirname, 'scan-worker.js'), { workerData: options });
            workers.push(worker);
            worker.on('error', (error) => failures.set(worker, error as Error));
            worker.once('exit', (code) => {
                if (!failures.has(worker)) failures.set(worker, new Error(`Scan worker exited with code ${code}`));
            });
            enqueue(worker);
        }
        // Consume results in input order so token IDs and reports stay deterministic.
        while (pending.length > 0) {
            const next = pending.shift();
            if (!next) break;
            const batch = await next.result;
            if ('error' in batch) throw batch.error;
            enqueue(next.worker);
            yield* batch.files;
        }
    } finally {
        await Promise.all(workers.map((worker) => worker.terminate()));
    }
}
