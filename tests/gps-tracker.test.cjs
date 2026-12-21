const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const { randomUUID } = require('node:crypto');

function trackerHarness() {
  let index = 0, dirty = true, current, gps, timerId = 0;
  const slots = [], effects = [], timers = new Map(), events = {}, log = new Map(), writes = [];
  const changed = (a, b) => !a || b.some((v, i) => v !== a[i]);
  const react = {
    useState(initial) {
      const i = index++;
      if (!(i in slots)) slots[i] = initial;
      return [slots[i], value => {
        const next = typeof value === 'function' ? value(slots[i]) : value;
        if (!Object.is(next, slots[i])) { slots[i] = next; dirty = true; }
      }];
    },
    useRef(initial) { const i = index++; return slots[i] ??= { current: initial }; },
    useCallback(fn, deps) {
      const i = index++;
      if (!slots[i] || changed(slots[i].deps, deps)) slots[i] = { deps, fn };
      return slots[i].fn;
    },
    useEffect(fn, deps) {
      const i = index++;
      if (!slots[i] || changed(slots[i].deps, deps)) {
        const old = slots[i]; slots[i] = { deps };
        effects.push(() => { old?.cleanup?.(); slots[i].cleanup = fn(); });
      }
    },
  };
  const client = {
    auth: { getSession: async () => ({ data: { session: { user: { id: 'owner' } } } }) },
    from(table) { return {
      upsert: async (data) => { writes.push({ table, data }); return { error: null }; },
      update: () => ({ eq: async () => ({ error: null }) }),
    }; },
  };
  const navigator = { onLine: true, geolocation: {
    watchPosition(callback) { gps = callback; return 1; }, clearWatch() {},
  } };
  const context = {
    console, crypto: { randomUUID }, navigator,
    localStorage: { getItem: key => log.get(key) ?? null, setItem: (key, value) => log.set(key, value), removeItem: key => log.delete(key) },
    window: { addEventListener: (name, cb) => { events[name] = cb; }, removeEventListener() {} },
    document: { addEventListener() {}, removeEventListener() {} },
    setInterval: (cb, ms) => { const id = ++timerId; timers.set(id, { cb, ms }); return id; },
    clearInterval: id => timers.delete(id), setTimeout: () => ++timerId, clearTimeout() {},
  };
  function load(path, require) {
    const exports = {};
    const source = ts.transpileModule(fs.readFileSync(path, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
    vm.runInNewContext(source, { ...context, exports, require });
    return exports;
  }
  const geo = load('src/lib/geo.ts');
  const hook = load('src/hooks/useGpsTracker.ts', name => {
    if (name === 'react') return react;
    if (name.endsWith('/geo')) return geo;
    if (name.endsWith('/trip-outbox')) return { notifyTripsChanged() {}, flushTripOutbox: async () => {}, queueCompletedTrip() {}, uploadCompletedTrip: async () => false };
    return { createClient: () => client, isSupabaseConfigured: () => true };
  }).useGpsTracker;
  function render() {
    for (let limit = 0; dirty && limit < 20; limit++) {
      dirty = false; index = 0; current = hook({ keepScreenActive: false });
      while (effects.length) effects.shift()();
    }
    return current;
  }
  return {
    render, log, writes, timers,
    offline() { navigator.onLine = false; events.offline(); render(); },
    async online() { navigator.onLine = true; events.online(); render(); await new Promise(setImmediate); },
    point(lat, seconds) { gps({ coords: { latitude: lat, longitude: 106.8, accuracy: 5, speed: 4 }, timestamp: 100000 + seconds * 1000 }); render(); },
    tick() { for (const timer of timers.values()) if (timer.ms === 1000) timer.cb(); render(); },
  };
}

test('GPS route continues offline, logs every point and synchronizes on reconnect', async () => {
  const h = trackerHarness();
  await h.render().startTracking('free_drive'); h.render();
  await new Promise(setImmediate);
  h.offline();
  h.point(-6.2, 0); h.point(-6.1999, 5);
  assert.equal(h.render().status, 'active');
  const persisted = JSON.parse(h.log.get('skuterran_active_trip_v1'));
  assert.equal(persisted.points.length, 2);
  assert.equal(persisted.userId, 'owner');
  assert.ok(persisted.points.every(p => p.clientPointId));
  await h.online();
  const uploaded = h.writes.filter(w => w.table === 'trip_locations');
  assert.equal(uploaded.at(-1).data.length, 2);
  assert.equal(h.render().status, 'active');
});

test('one-second duration updates do not restart the 15-second sync interval', async () => {
  const h = trackerHarness();
  await h.render().startTracking('free_drive'); h.render();
  const before = [...h.timers.entries()].find(([, timer]) => timer.ms === 15000)[0];
  for (let i = 0; i < 20; i++) h.tick();
  assert.equal(h.render().activeDurationSeconds, 20);
  assert.ok(h.timers.has(before));
});
