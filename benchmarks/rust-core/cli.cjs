require('./install.cjs');

const { main } = require('../../dist/cli.js');

main(process.argv.slice(2)).then((code) => {
    process.exitCode = code;
});
