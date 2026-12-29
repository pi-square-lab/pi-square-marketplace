import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { config, filename, host, output, repository, sha } from './catalog.mjs';

export async function planPublication(manifest, tags, fetcher = fetch, token = process.env.GITHUB_TOKEN) {
  assert.equal(manifest.repository, repository);
  assert.equal(manifest.name, config.name);
  assert.equal(manifest.schemaVersion, 3);
  assert(manifest.abilities.length > 0);
  const planned = [];
  const candidates = new Map();
  for (const ability of manifest.abilities) {
    const id = ability.slug;
    assert.match(id, /^[a-z0-9][a-z0-9-]{0,63}$/);
    assert.equal(ability.type, 'plugin');
    assert.equal(ability.version, ability.releases[0].version);
    for (const release of ability.releases) {
      assert.match(release.version, /^\d+\.\d+\.\d+$/);
      const file = filename(id, release.version);
      const tag = `${id}-v${release.version}`;
      const url = `${repository}/releases/download/${tag}/${file}`;
      assert.equal(release.artifact.url, url);
      const existing = tags.find(r => r.tag_name === tag);
      if (existing) {
        assert(!existing.draft && !existing.prerelease && existing.published_at);
        const asset = existing.assets.find(a => a.name === file && a.state === 'uploaded');
        assert.equal(asset?.browser_download_url, url);
        assert.equal(asset.digest, `sha256:${release.artifact.sha256}`);
      } else {
        assert.equal(release.version, ability.version, `历史制品缺失：${tag}`);
        planned.push({ id, tag, file, release });
      }
      if (release.version === ability.version) {
        const bytes = readFileSync(join(output, 'artifacts', file));
        assert.equal(sha(bytes), release.artifact.sha256);
        if (!existing) candidates.set(url, bytes);
      }
    }
  }
  // 复用正式门禁，只对尚未上架的下载请求提供已验证本地字节；绝不伪造宿主发行记录。
  const { verifyMarketplacePublication } = await import(pathToFileURL(join(host, 'scripts/release/check-plugin-marketplace-publication.mjs')));
  await verifyMarketplacePublication(manifest, { token, fetcher: (url, init) => {
    const bytes = candidates.get(String(url));
    return bytes ? Promise.resolve(new Response(bytes)) : fetcher(url, init);
  } });
  return planned;
}
