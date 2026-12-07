import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import test from 'node:test';

const scanner = fileURLToPath(new URL('../secrets-grep.mjs', import.meta.url));
function scan(content) {
  const dir = mkdtempSync(join(tmpdir(), 'hf-secret-check-'));
  try {
    writeFileSync(join(dir, 'fixture.js'), content);
    return spawnSync(process.execPath, [scanner], { cwd: dir, encoding: 'utf8' });
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
test('JWT-shaped credentials are rejected without printing their value', () => {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(JSON.stringify({ sub: 'synthetic-only' })).toString('base64url');
  const token = [header, payload, 'x'.repeat(43)].join('.');
  const result = scan(JSON.stringify(token));
  assert.equal(result.status, 1);
  assert.match(result.stderr, /JWT-shaped secret/);
  assert.equal(result.stderr.includes(token), false);
});
test('minified property chains are not mistaken for JWT headers', () => {
  const result = scan('CP_STATIC_LAYOUT_OBSERVATION_OUTPUT_KIND.CP_STATIC_LAYOUT_OBSERVATION_OUTPUT_MISMATCH.CP_STATIC_LAYOUT_PRIVATE_DYNAMIC_DOWNGRADE');
  assert.equal(result.status, 0);
});
test('live-key pattern detection remains enabled', () => {
  assert.equal(scan(JSON.stringify(['sk', 'live', 'x'.repeat(24)].join('_'))).status, 1);
});
