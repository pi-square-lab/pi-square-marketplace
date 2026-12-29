import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, lstatSync, realpathSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { config, generate, host, output, plugins, read, root, selectedIds } from './catalog.mjs';

// 只在市场专用的临时工具链工作区内装配源码，绝不覆盖开发者的 Desktop 检出。
assert.equal(realpathSync(host), join(realpathSync(root), '.build/host'));
assert(lstatSync(join(host, '.git')).isDirectory());
assert.equal(execFileSync('git', ['rev-parse', 'HEAD'], { cwd: host, encoding: 'utf8' }).trim(), config.hostCommit);
const ids = selectedIds();
const presets = join(host, 'packages/plugins/presets');
assert.equal(realpathSync(presets), presets);
for (const id of ids) {
  const dir = join(presets, id);
  assert.equal(realpathSync(dir), dir);
  const buildPackage = read(join(plugins, id, 'package.json'));
  const original = read(join(dir, 'package.json'));
  assert.deepEqual(buildPackage, original, `${id} 依赖或构建命令变更时须先更新宿主锁定提交`);
  for (const entry of ['src', 'test', 'dist', 'release', 'engine', 'history-runner', 'locales', 'vendor', 'agent', 'presentation', 'ability.json', 'icon.png']) {
    rmSync(join(dir, entry), { force: true, recursive: true });
  }
  cpSync(join(plugins, id), dir, { recursive: true });
}
const env = { ...process.env, CI: 'true', PI_SQUARE_SYSTEM_PLUGIN_PROFILE: config.profile,
  PI_SQUARE_TENANT: config.tenant, PI_SQUARE_SKIP_PLUGIN_TOOLING_BUILD: '1' };
execFileSync(process.execPath, ['scripts/build-presets.mjs'], { cwd: join(host, 'apps/desktop'), env, stdio: 'inherit' });
const previous = join(root, '.build/previous/.pi-square/marketplace.json');
rmSync(output, { recursive: true, force: true });
const result = generate(output, existsSync(previous) ? read(previous) : undefined);
console.log(`已生成 ${result.marketplaceVersion}，共 ${result.abilities.length} 个随包插件。`);
