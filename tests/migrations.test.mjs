import test from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {migrate,checkMigrations,migrationFiles} from '../src/db/migrate.mjs';
import {readFile} from 'node:fs/promises';

const adapter=db=>({query:(sql,params)=>params||/^SELECT (?!pg_advisory)/.test(sql)?db.query(sql,params):db.exec(sql)});

test('versioned migrations initialize, replay and reject a changed checksum',async t=>{
  const db=new PGlite();
  t.after(()=>db.close());
  await assert.rejects(checkMigrations(db));
  const version=(await migrationFiles()).at(-1).name;
  assert.equal(await migrate(adapter(db)),version);
  assert.equal(await migrate(adapter(db)),version);
  assert.equal(await checkMigrations(db),version);
  const {rows:[{count}]}=await db.query('SELECT count(*)::int AS count FROM erp_core.schema_migration');
  assert.equal(count,(await migrationFiles()).length);
  await db.query("UPDATE erp_core.schema_migration SET hash='unexpected'");
  await assert.rejects(migrate(adapter(db)),/differs/);
});

test('migration retains existing production identity and rejects a cross-campus program link',async t=>{
  const db=new PGlite();
  t.after(()=>db.close());
  await db.exec(await readFile(new URL('../production/schema.sql',import.meta.url),'utf8'));
  const {rows:[institution]}=await db.query("INSERT INTO erp_identity.institution(name) VALUES ('Demo institution') RETURNING id");
  const {rows:campuses}=await db.query("INSERT INTO erp_identity.campus(institution_id,name) VALUES ($1,'North'),($1,'South') RETURNING id",[institution.id]);
  await migrate(adapter(db));
  const {rows:[dept]}=await db.query("INSERT INTO erp_academics.department(campus_id,code,name) VALUES ($1,'CS','Computing') RETURNING id",[campuses[0].id]);
  await assert.rejects(db.query("INSERT INTO erp_academics.program(campus_id,department_id,code,name,degree_level,duration_semesters,total_credits_required) VALUES ($1,$2,'CS','Computing','UG',8,120)",[campuses[1].id,dept.id]),/foreign key/);
});
