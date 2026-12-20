import { expect, test } from 'vitest';
import { computeLineStarts, createLineMap } from '../src/source-positions';

test('maps UTF-16 positions with LF, CRLF, CR and Unicode line separators', () => {
    const source = '😀\r\nx\ry\u2028z\u2029\n';
    expect(computeLineStarts(source)).toEqual([0, 4, 6, 8, 10, 11]);
    const map = createLineMap(source);
    expect(map.getLineAndCharacterOfPosition(11)).toEqual({ line: 5, character: 0 });
    expect(map.getLineAndCharacterOfPosition(7)).toEqual({ line: 2, character: 1 });
    expect(map.getLineAndCharacterOfPosition(2)).toEqual({ line: 0, character: 2 });
});
