import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { host, output, read, root } from './catalog.mjs';
import { planPublication } from './preflight.mjs';

const repo = 'pi-square-lab/pi-square-marketplace';
assert.equal(process.env.GITHUB_REPOSITORY, repo);
assert.equal(process.env.GITHUB_EVENT_NAME, 'workflow_dispatch');
assert.equal(process.env.GITHUB_REF, 'refs/heads/main');
assert.equal(process.env.CONFIRM, 'publish');
const gh = (...args) => execFileSync('gh', args, { cwd: root, encoding: 'utf8' });
const api = path => JSON.parse(gh('api', `repos/${repo}/${path}`));
const catalog = join(output, 'catalog');
const manifestPath = join(catalog, '.pi-square/marketplace.json');
const manifest = read(manifestPath);
const previous = join(root, '.build/previous');
const commit = dir => execFileSync('git', ['rev-parse', 'HEAD'], { cwd: dir, encoding: 'utf8' }).trim();
assert.equal(api('commits/main').sha, process.env.GITHUB_SHA);
assert.equal(api('commits/gh-pages').sha, commit(previous));
const tags = JSON.parse(gh('api', '--paginate', '--slurp', `repos/${repo}/releases?per_page=100`)).flat();
const planned = await planPublication(manifest, tags);
for (const { id, tag, file, release } of planned) {
  gh('release', 'create', tag, join(output, 'artifacts', file), '--repo', repo,
    '--target', process.env.GITHUB_SHA, '--title', `${id} ${release.version}`, '--notes', `pi-square · ${id}`, '--latest=false');
  const published = api(`releases/tags/${tag}`);
  assert(!published.draft && !published.prerelease);
  const asset = published.assets.find(a => a.name === file);
  assert.equal(asset?.digest, `sha256:${release.artifact.sha256}`);
  assert.equal(asset.browser_download_url, release.artifact.url);
}
execFileSync(process.execPath, [join(host, 'scripts/release/check-plugin-marketplace-publication.mjs'), manifestPath], { stdio: 'inherit' });
// 只从校验过的静态目录创建树；更新非快进会由 GitHub 拒绝。
const git = (...args) => execFileSync('git', [`--git-dir=${join(previous, '.git')}`, `--work-tree=${catalog}`, ...args],
  { cwd: catalog, encoding: 'utf8', env: { ...process.env, GIT_INDEX_FILE: join(root, '.build/distribution.index') } }).trim();
git('read-tree', '--empty');
git('add', '--', '.pi-square/marketplace.json', 'abilities/plugins');
const tree = git('write-tree');
if (tree !== git('rev-parse', 'HEAD^{tree}')) {
  const sha = git('-c', 'user.name=github-actions[bot]', '-c', 'user.email=41898282+github-actions[bot]@users.noreply.github.com',
    'commit-tree', tree, '-p', commit(previous), '-m', `build(marketplace): 更新官方索引 ${manifest.marketplaceVersion}`);
  git('push', 'origin', `${sha}:refs/heads/gh-pages`);
}
