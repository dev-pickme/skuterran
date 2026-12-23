// Copies objects via the Storage API and verifies their content. Never deletes source files.
require('@next/env').loadEnvConfig(process.cwd());
const { createClient } = require('@supabase/supabase-js');
const crypto = require('node:crypto');
let pg;
try { pg = require('pg'); }
catch { pg = require(require('node:path').join(process.env.TEMP, 'skuterran-migration-tools', 'node_modules', 'pg')); }
function config(side) {
  const u = new URL(process.env[`SUPABASE_${side}_DB_URL`]);
  const ref = decodeURIComponent(u.username).split('.').at(-1);
  return { ref, api: createClient(`https://${ref}.supabase.co`, process.env[`SUPABASE_${side}_SERVICE_ROLE_KEY`],
    { auth: { persistSession: false, autoRefreshToken: false } }),
    db: new pg.Client({ host: u.hostname, port: Number(u.port || 5432), user: decodeURIComponent(u.username),
      password: decodeURIComponent(u.password), database: u.pathname.slice(1) || 'postgres', ssl: { rejectUnauthorized: false } }) };
}
async function bytes(api, bucket, name) {
  const { data, error } = await api.storage.from(bucket).download(name);
  if (error || !data) throw new Error('Storage download failed');
  return { buffer: Buffer.from(await data.arrayBuffer()), type: data.type };
}
function hash(b) { return crypto.createHash('sha256').update(b).digest('hex'); }
async function main() {
  const old = config('OLD'), next = config('NEW');
  if (old.ref === next.ref) throw new Error('Projects must differ');
  await old.db.connect(); await next.db.connect();
  try {
    const objects = (await old.db.query('select bucket_id, name from storage.objects where not coalesce(is_delete_marker,false) order by bucket_id,name')).rows;
    const existing = new Set((await next.db.query('select bucket_id,name from storage.objects')).rows.map(x => JSON.stringify([x.bucket_id,x.name])));
    let copied = 0;
    for (const { bucket_id: bucket, name } of objects) {
      const original = await bytes(old.api, bucket, name);
      if (!existing.has(JSON.stringify([bucket,name]))) {
        const { error } = await next.api.storage.from(bucket).upload(name, original.buffer,
          { contentType: original.type || 'application/octet-stream', upsert: false });
        if (error) throw new Error('Storage upload failed: ' + bucket);
      }
      const actual = await bytes(next.api, bucket, name);
      if (hash(original.buffer) !== hash(actual.buffer)) throw new Error('Storage checksum mismatch: ' + bucket);
      copied++;
    }
    console.log('Verified storage objects', copied);
  } finally { await old.db.end(); await next.db.end(); }
}
main().catch(e => { console.error('Storage migration stopped:', e.code || e.message); process.exitCode = 1; });
