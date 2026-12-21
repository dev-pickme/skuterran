const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const { randomUUID } = require('node:crypto');

function harness() {
  const state = { failAt: -1, uploads: [], removed: [] };
  const bucket = {
    async upload(path, blob, options) {
      state.uploads.push({ path, blob, options });
      return { error: state.uploads.length === state.failAt ? { message: 'storage unavailable' } : null };
    },
    getPublicUrl(path) { return { data: { publicUrl: `https://example.test/parking-photos/${path}` } }; },
    async remove(paths) { state.removed.push(...paths); return { error: null }; },
  };
  const exports = {};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/lib/parking-photos.ts', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText, { exports, crypto: { randomUUID }, require: () => ({ createClient: () => ({ storage: { from(name) { assert.equal(name, 'parking-photos'); return bucket; } } }) }) });
  return { ...exports, state };
}
const photo = () => new Blob(['test-jpeg-bytes'], { type: 'image/jpeg' });

test('uploads every processed photo with an owner-scoped unique path and JPEG content type', async () => {
  const h = harness();
  const result = await h.uploadParkingPhotos('owner', [photo(), photo(), photo()]);
  assert.equal(result.urls.length, 3);
  assert.equal(new Set(result.paths).size, 3);
  for (const entry of h.state.uploads) {
    assert.match(entry.path, /^owner\/spark-.*\.jpg$/);
    assert.equal(entry.options.contentType, 'image/jpeg');
    assert.equal(entry.options.upsert, false);
    assert.ok(result.urls.some(url => url.endsWith(entry.path)));
  }
});

test('partial upload failure removes only files from this attempt and reports failure', async () => {
  const h = harness(); h.state.failAt = 2;
  await assert.rejects(h.uploadParkingPhotos('owner', [photo(), photo(), photo()]), /storage unavailable/);
  assert.equal(h.state.uploads.length, 2);
  assert.deepEqual(h.state.removed, [h.state.uploads[0].path]);
});

test('empty, oversized, unprocessed, or excessive photos never reach storage', async () => {
  const h = harness();
  for (const photos of [[], [photo(), photo(), photo(), photo()], [new Blob([],{type:'image/jpeg'})], [new Blob(['x'],{type:'text/plain'})], [{ type:'image/jpeg', size:11*1024*1024 }]]) {
    await assert.rejects(h.uploadParkingPhotos('owner', photos));
  }
  assert.equal(h.state.uploads.length, 0);
});
