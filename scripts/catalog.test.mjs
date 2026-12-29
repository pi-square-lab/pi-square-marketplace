import assert from 'node:assert/strict';
import { test } from 'node:test';
import { join } from 'node:path';
import { config, host, read, releaseOf, releasesFor, selectedIds, selection } from './catalog.mjs';

test('仅生产默认租户，拒绝缺项、额外目录、重复项和异常身份', () => {
  const tenants = read(join(host, 'packages/plugins/tenants.json'));
  const ids = selectedIds();
  assert.deepEqual(ids, tenants.profiles.production[tenants.default]);
  assert.throws(() => selection(tenants, [...ids, 'outsider']));
  assert.throws(() => selection(tenants, ids.slice(1)));
  for (const item of [ids[0], '../escape']) {
    const copy = structuredClone(tenants);
    copy.profiles.production[copy.default].push(item);
    assert.throws(() => selection(copy, [...ids, item]));
  }
});

test('制品来源固定，禁止同版不同内容、降级和异源历史', () => {
  const plugin = { id: 'git', version: '1.0.0', pluginApiVersion: '^2.0.0', commands: ['git'] };
  const release = releaseOf(plugin, Buffer.from('a'));
  assert.equal(release.artifact.url, `${config.repository}/releases/download/git-v1.0.0/git-1.0.0.pisquarepkg`);
  const previous = { abilities: [{ slug: 'git', releases: [release] }] };
  assert.deepEqual(releasesFor('git', release, previous), [release]);
  assert.throws(() => releasesFor('git', releaseOf(plugin, Buffer.from('b')), previous));
  assert.throws(() => releasesFor('git', { ...release, version: '0.9.0' }, previous));
  const next = releaseOf({ ...plugin, version: '1.1.0' }, Buffer.from('b'));
  assert.deepEqual(releasesFor('git', next, previous), [next, release]);
  const rebuilt = { ...release, minAppVersion: '0.1.15' };
  assert.deepEqual(releasesFor('git', rebuilt, previous), [release]);
  assert.throws(() => releasesFor('git', release, { abilities: [{ slug: 'git', releases: [next, release] }] }));
  release.artifact.url = 'https://example.org/archive';
  assert.throws(() => releasesFor('git', next, previous));
});
