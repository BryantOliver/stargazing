// Runs every independent quality gate at once, and reports all failures rather than the first.
import { spawn } from 'node:child_process';

const gates = ['typecheck', 'lint', 'test', 'build'];
const run = (name) =>
  new Promise((resolve) => {
    const started = Date.now();
    const child = spawn(`npm run --silent ${name}`, { shell: true });
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    child.on('close', (code) => resolve({ name, code, out, ms: Date.now() - started }));
  });

const results = await Promise.all(gates.map(run));
for (const r of results) {
  console.log(`${r.code === 0 ? 'PASS' : 'FAIL'}  ${r.name}  ${(r.ms / 1000).toFixed(1)}s`);
  if (r.code !== 0) console.log(r.out);
}
process.exit(results.some((r) => r.code !== 0) ? 1 : 0);
