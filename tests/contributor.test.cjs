const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
function setup(overrides = {}) {
  const state = { configured: true, user: { id: 'rider' }, profile: { is_contributor: false }, error: null, ...overrides };
  const calls = [];
  let patch;
  const query = {
    select: () => query,
    update: value => { patch = value; calls.push(['update', value]); return query; },
    eq: (field, value) => { calls.push(['eq', field, value]); return query; },
    maybeSingle: async () => ({ data: state.profile, error: state.error }),
    single: async () => ({ data: state.error ? null : patch, error: state.error }),
  };
  const exports = {};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/lib/contributor.ts', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText, { exports, require: () => ({
    isSupabaseConfigured: () => state.configured,
    createClient: () => ({ auth: { getUser: async () => ({ data: { user: state.user }, error: null }) },
      from: table => { assert.equal(table, 'profiles'); return query; } }),
  }) });
  return { api: exports, calls, state };
}

test('missing backend or signed-out user cannot be a contributor', async () => {
  for (const options of [{configured:false}, {user:null}]) {
    const { api, calls } = setup(options);
    const status = await api.getContributorStatus();
    assert.equal(status.enabled, false);
    assert.equal(status.userId, null);
    await assert.rejects(api.setContributorStatus(true), /Sign in/);
    assert.equal(calls.length, 0);
  }
});
test('only an explicit true value in the authenticated profile grants access', async () => {
  for (const profile of [null, {}, {is_contributor:false}, {is_contributor:'true'}]) {
    const { api } = setup({ profile });
    assert.equal((await api.getContributorStatus()).enabled, false);
  }
  const { api, calls } = setup({profile:{is_contributor:true}});
  assert.equal((await api.getContributorStatus()).enabled, true);
  assert.deepEqual(calls, [['eq','id','rider']]);
});
test('lookup errors fail closed instead of granting contributor access', async () => {
  const { api } = setup({error:{message:'permission denied'}});
  await assert.rejects(api.getContributorStatus(), /permission denied/);
});
test('switch changes only the signed-in profile and supports disabling', async () => {
  const { api, calls } = setup();
  assert.equal((await api.setContributorStatus(true)).enabled, true);
  assert.equal((await api.setContributorStatus(false)).enabled, false);
  assert.equal(calls.filter(c => c[0] === 'eq').every(c => c[2] === 'rider'), true);
});
test('failed switch persistence does not report successful enrollment', async () => {
  const { api } = setup({error:{message:'offline'}});
  await assert.rejects(api.setContributorStatus(true), /offline/);
});
