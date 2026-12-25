// An in-process Postgres with the parts of Supabase the migrations rely on, and every migration run.
import { PGlite } from '@electric-sql/pglite'
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist'
import { readdirSync, readFileSync } from 'node:fs'

export const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
export type TestDatabase = Awaited<ReturnType<typeof openDatabase>>

export async function openDatabase(members: string[], admin: string, others: string[] = []) {
  const db = await PGlite.create({ extensions: { btree_gist } })
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth;
    create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid', true), '')::uuid $$;
    grant usage on schema auth, public to anon, authenticated;
    alter default privileges in schema public grant all on tables to anon, authenticated;
    alter default privileges in schema public grant execute on functions to anon, authenticated;
  `)
  for (const file of readdirSync('supabase/migrations').sort()) await db.exec(readFileSync(`supabase/migrations/${file}`, 'utf8'))

  /** Runs one statement the way Supabase would for this user (null = not signed in). */
  async function as(user: string | null, sql: string) {
    await db.exec(`set role ${user ? 'authenticated' : 'anon'}; set app.uid = '${user ?? ''}'`)
    try {
      return await db.query<Record<string, unknown>>(sql)
    } finally {
      await db.exec('reset role')
    }
  }

  for (const id of [...members, ...others]) await db.exec(`insert into auth.users (id, email) values ('${id}', '${id}@x')`)
  await db.exec(`insert into settings (join_code) values ('right-code')`)
  for (const id of members) await as(id, `select join_yeshiva('right-code')`)
  await db.exec(`update members set role = 'admin' where user_id = '${admin}'`)
  return { exec: db.exec.bind(db), query: db.query.bind(db) as typeof db.query, as }
}
