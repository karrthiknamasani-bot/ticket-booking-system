import { readdirSync } from 'fs';
import { resolve, join } from 'path';
import { spawnSync } from 'child_process';

const serverTestsDir = resolve(process.cwd(), 'tests/server');
const files = readdirSync(serverTestsDir)
    .filter(f => f.endsWith('.test.ts'))
    .map(f => join('tests/server', f));

const allTests = ['tests/database.test.ts', ...files];

console.log(`Running ${allTests.length} test files sequentially...`);

let failed = 0;
let passed = 0;

for (const testFile of allTests) {
    console.log(`\n=================== [RUNNING] ${testFile} ===================`);
    const res = spawnSync('npx', ['tsx', '--test', testFile], {
        stdio: 'inherit',
        shell: true,
        cwd: process.cwd()
    });

    if (res.status !== 0) {
        failed++;
        console.error(`FAILED: ${testFile}`);
    } else {
        passed++;
    }
}

console.log(`\n======================================================`);
console.log(`Test Execution Complete: ${passed} passed, ${failed} failed`);
console.log(`======================================================\n`);

process.exit(failed > 0 ? 1 : 0);
