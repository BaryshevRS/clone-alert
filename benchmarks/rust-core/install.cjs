const { CpdCore } = require('../../dist/core.js');
const native = require('../../bench/rust-core-build/rust-core.node');

CpdCore.prototype.analyze = function analyze() {
    if (this.tokenCount < this.minTileSize) return [];
    return this.unpackMatches(native.analyze(this.idColumn.subarray(0, this.tokenCount), this.minTileSize));
};
