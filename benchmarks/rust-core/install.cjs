const { CpdCore, Mark, Match } = require('../../dist/core.js');
const native = require('../../bench/rust-core-build/rust-core.node');

CpdCore.prototype.analyze = function analyze() {
    if (this.tokenCount < this.minTileSize) return [];
    const packed = native.analyze(this.idColumn.subarray(0, this.tokenCount), this.minTileSize);
    const matches = [];
    for (let i = 0; i < packed.length;) {
        const length = packed[i++];
        const count = packed[i++];
        const end = i + count;
        const first = new Mark(this.entryAt(packed[i++]));
        const second = new Mark(this.entryAt(packed[i++]));
        const match = new Match(length, first, second);
        while (i < end) {
            match.addMark(this.entryAt(packed[i++]));
        }
        matches.push(match);
    }
    return matches;
};
