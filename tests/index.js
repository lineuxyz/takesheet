// Entry point so that `node --test tests/` works on Node 22 and newer, where a directory argument
// is resolved as a module. It loads every *.test.mjs file beside it. CI and CONTRIBUTING.md use
// `node --test tests/*.test.mjs`, which does not need this file.
const { readdirSync } = require('node:fs');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');

const testFiles = readdirSync(__dirname).filter((name) => name.endsWith('.test.mjs')).sort();
for (const name of testFiles) import(pathToFileURL(join(__dirname, name)).href);
