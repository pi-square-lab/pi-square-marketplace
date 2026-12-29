import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { output, read } from './catalog.mjs';
import { planPublication } from './preflight.mjs';

const manifest = read(join(output, 'catalog/.pi-square/marketplace.json'));
function registry(schema = true) {
  return async input => {
    const url = new URL(input);
    assert.equal(url.hostname, 'api.github.com');
    if (url.pathname.includes('pi-square-marketplace/releases/tags/')) return new Response('', { status: 404 });
    if (url.pathname.includes('pi-square/releases/tags/')) {
      return Response.json({ tag_name: url.pathname.split('/').at(-1), published_at: '2026-12-01', assets: [{}] });
    }
    const source = url.pathname.endsWith('plugin-api-version.ts') ? 'export const PLUGIN_API_VERSION = "2.18.0";' :
      schema ? 'export const MARKETPLACE_SCHEMA_VERSION = 3; z.literal(MARKETPLACE_SCHEMA_VERSION)' : '';
    return Response.json({ encoding: 'base64', content: Buffer.from(source).toString('base64') });
  };
}

test('没有正式宿主或正式宿主不支持 v3 时不生成发布计划', async () => {
  await assert.rejects(planPublication(manifest, [], async () => new Response('', { status: 404 })), /release check failed/);
  await assert.rejects(planPublication(manifest, [], registry(false)), /schema v3/);
});

test('全量核对新制品后才可以创建计划；已存在的错误附件不允许覆盖', async () => {
  const plan = await planPublication(manifest, [], registry());
  assert.deepEqual(plan.map(item => item.id), manifest.abilities.map(item => item.slug));
  const existing = [{ tag_name: plan.at(-1).tag, published_at: '2026-12-01', assets: [] }];
  await assert.rejects(planPublication(manifest, existing, registry()), /Expected values/);
  const corrupt = structuredClone(manifest);
  corrupt.abilities.at(-1).releases[0].artifact.sha256 = '0'.repeat(64);
  await assert.rejects(planPublication(corrupt, [], registry()), /Expected values/);
});
