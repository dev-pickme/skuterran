const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
function load(file, require) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText, { exports, require });
  return exports;
}
const geo = load('src/lib/geo.ts');
const { estimateTripSeconds, remainingRouteMeters } = load('src/lib/trip-estimate.ts', () => geo);

test('preview duration uses selected scooter speed, including custom scooters', () => {
  assert.equal(estimateTripSeconds(10000, 25), 1440);
  assert.equal(estimateTripSeconds(10000, 40), 900);
});
test('live duration adapts to measured ride average and respects scooter speed', () => {
  assert.equal(estimateTripSeconds(5000, 25, 10, 600), 1800);
  assert.equal(estimateTripSeconds(5000, 25, 50, 600), 720);
  assert.equal(estimateTripSeconds(5000, 25, 10, 5), 720);
});
test('stationary, missing scooter and invalid values remain finite', () => {
  assert.equal(estimateTripSeconds(15000, null), 3600);
  assert.equal(estimateTripSeconds(1000, 25, 0, 60), 144);
  assert.equal(estimateTripSeconds(0, 25), 0);
  assert.equal(estimateTripSeconds(-1, 25), 0);
  assert.equal(estimateTripSeconds(NaN, -5), 0);
});
test('remaining distance follows bends instead of straight line shortcuts', () => {
  const route = [[0, 0], [0, 0.01], [0.01, 0.01]];
  const remaining = remainingRouteMeters(route, {lat: 0, lon: 0.005});
  assert.ok(Math.abs(remaining - 1667.9) < 2);
  assert.equal(remainingRouteMeters(route, {lat: 0.01, lon: 0.01}), 0);
});
test('new route measures from current position without subtracting prior travel', () => {
  const route = [[0, 0.01], [0.01, 0.01]];
  const remaining = remainingRouteMeters(route, {lat: 0, lon: 0.01});
  assert.ok(Math.abs(remaining - 1111.95) < 1);
  assert.equal(remainingRouteMeters([], {lat: 0, lon: 0}), 0);
});
