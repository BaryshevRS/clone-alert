export function computeLineStarts(source: string): number[] {
    const starts = [0];
    for (let offset = 0; offset < source.length; offset++) {
        const code = source.charCodeAt(offset);
        if (code === 13 && source.charCodeAt(offset + 1) === 10) offset++;
        if (code === 10 || code === 13 || code === 0x2028 || code === 0x2029) starts.push(offset + 1);
    }
    return starts;
}

export interface LineMap {
    getLineAndCharacterOfPosition(pos: number): { line: number; character: number };
}

export function createLineMap(source: string): LineMap {
    const lineStarts = computeLineStarts(source);
    let line = 0;
    return {
        getLineAndCharacterOfPosition(pos) {
            // Token positions normally come in source order.
            if (pos >= lineStarts[line]) {
                while (line + 1 < lineStarts.length && lineStarts[line + 1] <= pos) line++;
            } else {
                let low = 0;
                let high = line - 1;
                while (low < high) {
                    const mid = (low + high + 1) >>> 1;
                    if (lineStarts[mid] <= pos) low = mid;
                    else high = mid - 1;
                }
                line = low;
            }
            return { line, character: pos - lineStarts[line] };
        },
    };
}
