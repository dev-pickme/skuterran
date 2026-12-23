// Run with a PostgreSQL driver installed locally or in the temporary migration tools directory.
// Credentials are read from .env.local and are never printed.
require('@next/env').loadEnvConfig(process.cwd());
const fs = require('node:fs');
const path = require('node:path');
let pg;
try { pg = require('pg'); }
catch { pg = require(path.join(process.env.TEMP, 'skuterran-migration-tools', 'node_modules', 'pg')); }

function connect(side) {
  const u = new URL(process.env[`SUPABASE_${side}_DB_URL`]);
  if (!u.hostname.endsWith('.pooler.supabase.com') || !decodeURIComponent(u.username).startsWith('postgres.')) {
    throw new Error('Expected a Supabase session pooler URL');
  }
  return new pg.Client({ host: u.hostname, port: Number(u.port || 5432),
    user: decodeURIComponent(u.username), password: decodeURIComponent(u.password),
    database: u.pathname.slice(1) || 'postgres', ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 15000, statement_timeout: 120000 });
}
async function columns(c, schema, table) {
  return (await c.query(`select column_name, udt_name, is_generated, identity_generation
    from information_schema.columns where table_schema=$1 and table_name=$2 order by ordinal_position`, [schema, table])).rows;
}
async function tables(c) {
  return (await c.query("select table_name from information_schema.tables where table_schema='public' and table_type='BASE TABLE' order by 1")).rows.map(r => r.table_name);
}
function ident(s) { return '"' + s.replaceAll('"', '""') + '"'; }
async function main() {
  const mode = process.argv[2] || 'check-schema';
  if (!['check-schema', 'apply-schema', 'copy-data'].includes(mode)) throw new Error('Unknown mode');
  const old = connect('OLD'), next = connect('NEW');
  const oldRef = decodeURIComponent(new URL(process.env.SUPABASE_OLD_DB_URL).username);
  const newRef = decodeURIComponent(new URL(process.env.SUPABASE_NEW_DB_URL).username);
  if (oldRef === newRef) throw new Error('Source and destination must differ');
  await old.connect(); await next.connect();
  try {
    if (mode !== 'copy-data') {
      if ((await tables(next)).length || (await next.query('select count(*)::int n from auth.users')).rows[0].n) {
        throw new Error('Destination must be empty before applying schema');
      }
      await next.query('begin');
      try {
        const dir = path.join(process.cwd(), 'supabase', 'migrations');
        for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.sql')).sort()) {
          await next.query(fs.readFileSync(path.join(dir, f), 'utf8'));
          console.log('Applied in transaction', f);
        }
        const sourceTables = await tables(old), destTables = await tables(next);
        if (sourceTables.join() !== destTables.join()) throw new Error('Public table sets differ');
        for (const t of sourceTables) {
          const a = await columns(old, 'public', t), b = await columns(next, 'public', t);
          if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error('Column definitions differ: ' + t);
        }
        await next.query(mode === 'apply-schema' ? 'commit' : 'rollback');
        console.log(mode === 'apply-schema' ? 'Schema committed' : 'Schema check passed; rolled back');
      } catch (e) { await next.query('rollback').catch(() => {}); throw e; }
    } else {
      // Data copy requires a committed, empty destination and a consistent source snapshot.
      if ((await next.query('select count(*)::int n from auth.users')).rows[0].n) throw new Error('Destination users already exist');
      const list = await tables(old);
      for (const t of list) if ((await next.query(`select count(*)::int n from public.${ident(t)}`)).rows[0].n) throw new Error('Destination table not empty: ' + t);
      const oldHost = decodeURIComponent(new URL(process.env.SUPABASE_OLD_DB_URL).username).split('.').at(-1) + '.supabase.co';
      const newHost = decodeURIComponent(new URL(process.env.SUPABASE_NEW_DB_URL).username).split('.').at(-1) + '.supabase.co';
      await old.query('begin isolation level repeatable read read only');
      await next.query('begin');
      try {
        // Supabase's postgres role does not own auth.users. This transaction-local
        // setting avoids the signup trigger creating duplicate profiles during import.
        await next.query('set local session_replication_role = replica');
        const order = ['profiles', 'user_settings', 'trips', 'trip_locations', 'saved_locations', 'scooter_parking', 'user_follows'];
        if (list.some(t => !order.includes(t))) throw new Error('Unrecognized public table');
        for (const [schema, table] of [['auth','users'], ['auth','identities'], ...order.filter(t => list.includes(t)).map(t => ['public',t])]) {
          const cols = (await columns(old, schema, table)).filter(c => c.is_generated === 'NEVER' && !c.identity_generation).map(c => c.column_name);
          const destCols = new Set((await columns(next, schema, table)).map(c => c.column_name));
          if (cols.some(c => !destCols.has(c))) throw new Error('Missing destination columns: ' + table);
          const names = cols.map(ident).join(', ');
          const rows = (await old.query(`select ${cols.map(c => `${ident(c)}::text as ${ident(c)}`).join(', ')} from ${ident(schema)}.${ident(table)}`)).rows;
          for (let i = 0; i < rows.length; i += 100) {
            const values = [], groups = rows.slice(i, i + 100).map(row => '(' + cols.map(c => {
              let v = row[c];
              if (schema === 'public' && typeof v === 'string') v = v.replaceAll(oldHost, newHost);
              values.push(v); return '$' + values.length;
            }).join(',') + ')');
            await next.query(`insert into ${ident(schema)}.${ident(table)} (${names}) values ${groups.join(',')}`, values);
          }
          const n = (await next.query(`select count(*)::int n from ${ident(schema)}.${ident(table)}`)).rows[0].n;
          if (n !== rows.length) throw new Error('Count mismatch: ' + table);
          console.log('Copied', schema + '.' + table, n);
        }
        await next.query('set local session_replication_role = origin');
        // Replication mode skips foreign-key triggers, so verify the imported links.
        for (const [table, column, parent, parentColumn] of [
          ['profiles','id','auth.users','id'], ['user_settings','user_id','auth.users','id'],
          ['trips','user_id','auth.users','id'], ['trip_locations','trip_id','public.trips','id'],
          ['saved_locations','user_id','auth.users','id'], ['scooter_parking','user_id','auth.users','id'],
          ['user_follows','follower_id','auth.users','id'], ['user_follows','following_id','auth.users','id'],
        ]) {
          const result = await next.query(`select count(*)::int n from public.${ident(table)} c left join ${parent} p on p.${ident(parentColumn)}=c.${ident(column)} where c.${ident(column)} is not null and p.${ident(parentColumn)} is null`);
          if (result.rows[0].n) throw new Error('Broken reference: ' + table + '.' + column);
        }
        await next.query('commit'); await old.query('commit');
        console.log('Data committed');
      } catch (e) { await next.query('rollback').catch(() => {}); await old.query('rollback').catch(() => {}); throw e; }
    }
  } finally { await old.end().catch(() => {}); await next.end().catch(() => {}); }
}
main().catch(e => { console.error('Migration stopped:', e.code || e.message); process.exitCode = 1; });
