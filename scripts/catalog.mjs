import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';

export const root = resolve(import.meta.dirname, '..');
export const host = join(root, '.build/host');
export const plugins = join(root, 'abilities/plugins');
export const output = join(root, 'out');
export const repository = 'https://github.com/pi-square-lab/pi-square-marketplace';
export const read = path => JSON.parse(readFileSync(path, 'utf8'));
export const config = read(join(root, '.pi-square/marketplace.source.json'));
export const sha = data => createHash('sha256').update(data).digest('hex');
export const filename = (id, version) => `${id}-${version}.pisquarepkg`;
const stable = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

export function selection(tenants, directories) {
  assert.equal(config.repository, repository);
  assert.equal(config.schemaVersion, 3);
  assert.equal(config.name, 'pi-square-marketplace');
  assert.equal(config.profile, 'production');
  assert.equal(config.tenant, tenants.default);
  assert.match(config.hostCommit, /^[a-f0-9]{40}$/);
  const ids = tenants.profiles.production[config.tenant];
  assert(ids.length && ids.every(id => /^[a-z0-9][a-z0-9-]{0,63}$/.test(id)));
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual([...directories].sort(), [...ids].sort(), '必须与生产随包清单完全一致');
  return ids;
}

export function files(dir, prefix = '') {
  assert(lstatSync(dir).isDirectory(), `目录无效：${dir}`);
  return readdirSync(dir).sort().flatMap(name => {
    const path = join(dir, name);
    const info = lstatSync(path);
    if (info.isDirectory()) return files(path, `${prefix}${name}/`);
    assert(info.isFile() && info.nlink === 1, `资源必须是普通文件：${path}`);
    return [`${prefix}${name}`];
  });
}

export function selectedIds() {
  assert.deepEqual(readdirSync(join(root, 'abilities')), ['plugins']);
  const ids = selection(read(join(host, 'packages/plugins/tenants.json')), readdirSync(plugins));
  for (const id of ids) {
    const dir = join(plugins, id);
    for (const name of files(dir)) {
      assert.match(name, /^(?:(?:agent|engine|history-runner|locales|presentation|src|vendor)\/|(?:package|plugin|ability|tsconfig)\.json$|icon\.png$|vite(?:\.runner)?\.config\.ts$)/);
      assert(!/(^|\/)(?:\.|node_modules\/|dist\/|release\/|test\/)|\.(?:zip|pisquarepkg|pem|tgz|exe|key)$|\.test\./i.test(name), name);
    }
    const pkg = read(join(dir, 'package.json'));
    assert.equal(pkg.name, `@pi-square/plugin-${id}`);
    assert.equal(pkg.private, true);
    assert.equal(pkg.devDependencies['@pi-square-lab/plugin-sdk'], 'workspace:*');
    assert.equal(pkg.devDependencies['@pi-square-lab/plugin-vite'], 'workspace:*');
    const manifest = read(join(dir, 'plugin.json'));
    assert.equal(manifest.id, id);
    assert.equal(manifest.author, 'pi-square');
    assert.match(manifest.version, stable);
  }
  return ids;
}

export function releaseOf(manifest, bytes, minAppVersion = config.minAppVersion) {
  const { id, version, pluginApiVersion, permissions = [], commands = [] } = manifest;
  assert(bytes.length > 0 && bytes.length <= 50 * 1024 ** 2);
  return { version, minAppVersion, pluginApiVersion, permissions, commands,
    artifact: { url: `${repository}/releases/download/${id}-v${version}/${filename(id, version)}`, sha256: sha(bytes) } };
}

export function releasesFor(id, next, previous) {
  const history = previous?.abilities.find(a => a.slug === id)?.releases ?? [];
  assert.match(next.version, stable);
  assert.equal(history.length, new Set(history.map(r => r.version)).size);
  for (const r of history) {
    assert.match(r.version, stable);
    assert.match(r.minAppVersion, stable);
    assert(next.version.localeCompare(r.version, 'en', { numeric: true }) >= 0, `${id} 版本倒退`);
    assert.equal(r.artifact.url, `${repository}/releases/download/${id}-v${r.version}/${filename(id, r.version)}`);
  }
  const same = history.find(r => r.version === next.version);
  if (same) {
    // 已发布制品不因更换编译宿主而提高其原始兼容门槛。
    assert.deepEqual(same, { ...next, minAppVersion: same.minAppVersion }, `${id}@${next.version} 已发布，禁止原地替换`);
    return [same, ...history.filter(r => r !== same)];
  }
  return [next, ...history];
}

function put(dir, path, bytes) {
  mkdirSync(dirname(join(dir, path)), { recursive: true });
  writeFileSync(join(dir, path), bytes, { flag: 'wx' });
}
const json = value => `${JSON.stringify(value, null, 2)}\n`;

export function generate(target, previous) {
  const require = createRequire(join(host, 'apps/desktop/package.json'));
  const Zip = require('adm-zip');
  const sdk = join(host, 'packages/plugins/plugin-sdk');
  const entry = read(join(sdk, 'package.json')).exports['./manifest'].import;
  const { parsePluginManifest, isPluginApiCompatible } = require(join(sdk, entry));
  const api = readFileSync(join(host, 'apps/desktop/src/main/plugins/plugin-api-version.ts'), 'utf8').match(/PLUGIN_API_VERSION = "([0-9.]+)"/)[1];
  const index = read(join(host, 'apps/desktop/.artifacts/system-plugins.index.json'));
  const ids = selectedIds();
  assert.equal(index.product, 'pi-square');
  assert.deepEqual(Object.keys(index.plugins).sort(), [...ids].sort());
  const hostVersion = read(join(host, 'apps/desktop/package.json')).version;
  assert.match(hostVersion, stable);
  assert.match(config.minAppVersion, stable);
  assert(hostVersion.localeCompare(config.minAppVersion, 'en', { numeric: true }) >= 0);
  if (previous) {
    assert.equal(previous.repository, repository);
    assert.equal(previous.name, config.name);
    assert.equal(previous.schemaVersion, 3);
  }
  const catalog = join(target, 'catalog');
  const abilities = ids.map(id => {
    const source = join(plugins, id);
    const manifest = parsePluginManifest(read(join(source, 'plugin.json')));
    const { version, icon } = manifest;
    assert(isPluginApiCompatible(api, manifest.pluginApiVersion), id);
    const file = filename(id, version);
    const bytes = readFileSync(join(host, 'packages/plugins/presets', id, 'release', file));
    const zip = new Zip(bytes);
    const entries = zip.getEntries();
    assert.deepEqual(entries.map(e => e.entryName).sort(), Object.keys(index.plugins[id]).sort());
    for (const entry of entries) {
      assert.equal(sha(entry.getData()), index.plugins[id][entry.entryName], entry.entryName);
    }
    assert.deepEqual(parsePluginManifest(JSON.parse(zip.readAsText('plugin.json'))), manifest);
    for (const path of [manifest.entry, ...manifest.styles ?? []]) assert(zip.getEntry(path), path);
    const releases = releasesFor(id, releaseOf(manifest, bytes, hostVersion), previous);
    put(target, `artifacts/${file}`, bytes);
    const path = `abilities/plugins/${id}`;
    const descriptor = existsSync(join(source, 'ability.json')) ? read(join(source, 'ability.json')) :
      { schemaVersion: 1, type: 'plugin', slug: id, version };
    assert.equal(descriptor.slug, id);
    assert.equal(descriptor.type, 'plugin');
    assert.equal(descriptor.version, version);
    if (icon) {
      if (!icon.startsWith('solar:')) {
        assert.equal(icon, 'icon.png');
        put(catalog, `${path}/${icon}`, readFileSync(join(source, icon)));
      }
      descriptor.icon = icon;
    }
    for (const entry of files(source).filter(name => name.startsWith('presentation/'))) {
      put(catalog, `${path}/${entry}`, readFileSync(join(source, entry)));
    }
    const i18n = {};
    for (const locale of ['zh', 'en']) {
      const strings = read(join(source, `locales/${locale}.json`));
      const name = strings['plugin.name'], description = strings['plugin.description'];
      assert(name && description, `${id}: 缺少${locale}译文`);
      i18n[locale] = { name, description };
    }
    put(catalog, `${path}/ability.json`, json(descriptor));
    return { type: 'plugin', slug: id, ...i18n.zh, detail: { i18n }, version, configVersion: 1,
      author: manifest.author, license: 'Apache-2.0', category: 'pi-square', source: { path }, releases };
  });
  const { schemaVersion, name, displayName, minAppVersion } = config;
  const manifest = { schemaVersion, name, displayName, repository, minAppVersion, abilities };
  const assets = files(catalog).map(path => [path, sha(readFileSync(join(catalog, path)))]);
  manifest.marketplaceVersion = `catalog-${sha(json([manifest, assets])).slice(0, 32)}`;
  put(catalog, '.pi-square/marketplace.json', json(manifest));
  return manifest;
}
