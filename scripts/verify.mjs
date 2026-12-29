import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { files, generate, output, read, root, sha } from './catalog.mjs';

const previous = join(root, '.build/previous/.pi-square/marketplace.json');
const expected = mkdtempSync(join(root, '.build/verify-'));
try {
  const manifest = generate(expected, existsSync(previous) ? read(previous) : undefined);
  const snapshot = dir => files(dir).map(path => [path, sha(readFileSync(join(dir, path)))]);
  assert.deepEqual(snapshot(output), snapshot(expected), '分发树或制品摘要不一致');
  console.log(`通过：${manifest.abilities.length} 个随包插件，${manifest.marketplaceVersion}`);
} finally {
  rmSync(expected, { recursive: true, force: true });
}
