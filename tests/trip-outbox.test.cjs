const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

function harness() {
  const storage = {};
  Object.defineProperties(storage, {
    setItem: { value: (key, value) => { storage[key] = value; } },
    getItem: { value: (key) => storage[key] ?? null },
    removeItem: { value: (key) => { delete storage[key]; } },
  });
  const state = { online: true, userId: 'owner', failPoints: false, failCompletion: false, calls: [] };
  const client = {
    auth: { getUser: async () => ({ data: { user: { id: state.userId } } }) },
    from: (table) => ({ upsert: async (data, options) => {
      state.calls.push({ table, data, options });
      return { error: (table === 'trip_locations' && state.failPoints) || (table === 'trips' && data.status === 'completed' && state.failCompletion) ? new Error('offline') : null };
    } }),
  };
  const exports = {};
  const source = ts.transpileModule(fs.readFileSync('src/lib/trip-outbox.ts', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  vm.runInNewContext(source, {
    exports, localStorage: storage,
    navigator: { get onLine() { return state.online; } },
    require: () => ({ createClient: () => client, isSupabaseConfigured: () => true }),
  });
  const entry = { trip: { id: 'trip-id', user_id: 'owner', status: 'completed' }, points: [
    { clientPointId: 'point-id', latitude: -6.2, longitude: 106.8, recordedAt: '2026-12-20T00:00:00Z' },
  ] };
  return { api: exports, storage, state, entry };
}

test('offline STOP retains the route without network requests', async () => {
  const { api, storage, state, entry } = harness();
  state.online = false;
  api.queueCompletedTrip(entry);
  assert.equal(await api.uploadCompletedTrip(entry), false);
  assert.equal(Object.keys(storage).length, 1);
  assert.equal(state.calls.length, 0);
});

test('reconnection uploads route and clears only acknowledged entries', async () => {
  const { api, storage, state, entry } = harness();
  api.queueCompletedTrip(entry);
  await api.flushTripOutbox();
  assert.equal(Object.keys(storage).filter(key => key.startsWith('skuterran_pending_trip_')).length, 0);
  assert.deepEqual(state.calls.map(c => c.table), ['trips', 'trip_locations', 'trips']);
  assert.equal(state.calls[1].options.ignoreDuplicates, true);
  assert.equal(state.calls[1].data[0].client_point_id, 'point-id');
});

test('partial failure retains entry and retries using the same point identity', async () => {
  const { api, storage, state, entry } = harness();
  api.queueCompletedTrip(entry);
  state.failPoints = true;
  await api.flushTripOutbox();
  assert.equal(Object.keys(storage).length, 1);
  state.failPoints = false;
  await api.flushTripOutbox();
  assert.equal(Object.keys(storage).filter(key => key.startsWith('skuterran_pending_trip_')).length, 0);
  const writes = state.calls.filter(c => c.table === 'trip_locations');
  assert.equal(writes[0].data[0].client_point_id, writes[1].data[0].client_point_id);
});

test('account switch never uploads the previous owner route', async () => {
  const { api, storage, state, entry } = harness();
  api.queueCompletedTrip(entry);
  state.userId = 'different-user';
  await api.flushTripOutbox();
  assert.equal(state.calls.length, 0);
  assert.equal(Object.keys(storage).length, 1);
});

test('large routes upload in bounded batches', async () => {
  const { api, state, entry } = harness();
  entry.points = Array.from({ length: 601 }, (_, i) => ({ ...entry.points[0], clientPointId: `point-${i}` }));
  assert.equal(await api.uploadCompletedTrip(entry), true);
  assert.deepEqual(state.calls.filter(c => c.table === 'trip_locations').map(c => c.data.length), [250, 250, 101]);
});

test('corrupt entry does not prevent other routes from syncing', async () => {
  const { api, storage, entry } = harness();
  storage.setItem('skuterran_pending_trip_corrupt', '{broken');
  api.queueCompletedTrip(entry);
  await api.flushTripOutbox();
  assert.deepEqual(Object.keys(storage).filter(key => key.startsWith('skuterran_pending_trip_')), ['skuterran_pending_trip_corrupt']);
});


test('cloud status is completed only after all route points are acknowledged', async () => {
  const { api, state, entry } = harness();
  api.queueCompletedTrip(entry);
  state.failPoints = true;
  await api.flushTripOutbox();
  assert.equal(state.calls[0].data.status, 'interrupted');
  assert.equal(state.calls.some(call => call.data.status === 'completed'), false);
  assert.equal(api.mergeLocalTrips('owner', [], true)[0].isDraft, true);
  state.failPoints = false;
  await api.flushTripOutbox();
  assert.equal(state.calls.at(-1).data.status, 'completed');
  const feed = api.mergeLocalTrips('owner', api.readCachedTrips('owner'), true);
  assert.equal(feed.length, 1);
  assert.equal(feed[0].status, 'completed');
  assert.equal(feed[0].isDraft, undefined);
});

test('failure to finalize completion keeps the draft retryable', async () => {
  const { api, state, entry } = harness();
  api.queueCompletedTrip(entry);
  state.failCompletion = true;
  assert.equal(await api.uploadCompletedTrip(entry), false);
  assert.equal(api.readPendingTrips('owner').length, 1);
  state.failCompletion = false;
  await api.flushTripOutbox();
  assert.equal(api.readPendingTrips('owner').length, 0);
});

test('local draft replaces stale remote row without duplication or cross-account leakage', () => {
  const { api, entry } = harness();
  api.queueCompletedTrip(entry);
  const merged = api.mergeLocalTrips('owner', [entry.trip], false);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].isDraft, true);
  assert.equal(api.mergeLocalTrips('other', [entry.trip], false).length, 0);
});

test('offline active ride is shown as draft and stays active after reconnection', () => {
  const { api, storage } = harness();
  storage.setItem(api.ACTIVE_TRIP_KEY, JSON.stringify({ tripId:'active', userId:'owner', status:'active', points:[], tripType:'free_drive', startTime:'2026-12-21T01:00:00Z', totalDistanceM:1000, activeDurationSeconds:300, maxSpeedKmh:20 }));
  const offline = api.mergeLocalTrips('owner', [], false)[0];
  assert.equal(offline.status, 'active');
  assert.equal(offline.isDraft, true);
  assert.equal(api.mergeLocalTrips('owner', [], true)[0].status, 'active');
  assert.equal(api.mergeLocalTrips('owner', [], true)[0].isDraft, false);
});

test('concurrent retries share one upload and do not duplicate finalization', async () => {
  const { api, state, entry } = harness();
  api.queueCompletedTrip(entry);
  const [first, second] = await Promise.all([api.uploadCompletedTrip(entry), api.uploadCompletedTrip(entry)]);
  assert.equal(first, true); assert.equal(second, true);
  assert.equal(state.calls.filter(call => call.table === 'trip_locations').length, 1);
  assert.equal(state.calls.filter(call => call.data.status === 'completed').length, 1);
});
