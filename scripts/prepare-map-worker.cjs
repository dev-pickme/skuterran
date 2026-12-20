const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const packageDir = path.dirname(require.resolve("maplibre-gl/package.json"));
const { version } = require(path.join(packageDir, "package.json"));
const destination = path.join(root, "public", "maplibre", version);
fs.mkdirSync(destination, { recursive: true });
for (const file of ["maplibre-gl-worker.mjs", "maplibre-gl-shared.mjs"]) {
  fs.copyFileSync(path.join(packageDir, "dist", file), path.join(destination, file));
}
