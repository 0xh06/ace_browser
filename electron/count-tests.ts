const fs = require('fs');
const path = require('path');

const testFiles = [
  'src/shared/url-validation.test.ts',
  'src/simple.test.ts',
  'src/main/index.test.ts',
  'src/main/navigation.test.ts',
  'src/main/browser-host.test.ts',
  'src/main/storage/database.test.ts',
  'src/main/storage/store-sqlite.test.ts'
];

let total = 0;

for (const file of testFiles) {
  const content = fs.readFileSync(file, 'utf8');
  const matches = content.match(/^\s*it\b/gm);
  const count = matches ? matches.length : 0;
  console.log(`${file}: ${count} tests`);
  total += count;
}

console.log(`\nTotal: ${total} test cases`);