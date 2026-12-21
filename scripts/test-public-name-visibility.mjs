// Uses an isolated, in-memory PostgreSQL instance. No project credentials.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { PGlite } = require(path.resolve(process.argv[2] ?? 'scratch/growth-test-deps/node_modules/@electric-sql/pglite'));
const db = new PGlite();
const sql = await readFile(new URL('../supabase/migrations/20261221083000_public_name_visibility.sql', import.meta.url), 'utf8');
const migrate = () => db.exec('begin;\n' + sql + '\ncommit;');
try {
    await db.exec(`
        create schema auth;
        create table auth.users (id uuid primary key);
        create table public.auspicious_names (
            id bigint generated always as identity primary key, name text unique,
            pronunciation text, meaning text, meaning_status text
        );
        insert into public.auspicious_names (name, pronunciation, meaning, meaning_status)
        values ('กมล', 'กะ-มน', 'ใจ', 'approved'), ('อรุณ', null, null, 'pending');
        insert into public.auspicious_names (name)
        select 'test-' || i from generate_series(1,14626) as i;
    `);
    await migrate();
    const count = async () => (await db.query(`
        select count(*)::int as total,
            count(*) filter (where publication_status = 'published')::int as published
        from public.auspicious_names
    `)).rows[0];
    assert.deepEqual(await count(), { total: 14628, published: 14628 });
    await db.exec(`
        update public.auspicious_names set publication_status = 'hidden', publication_reason = 'manual'
        where name = 'กมล';
        update public.auspicious_names set publication_status = 'hidden', publication_reason = 'catalog-replacement'
        where name = 'อรุณ' and publication_status = 'published';
    `);
    await migrate();
    assert.deepEqual(await count(), { total: 14628, published: 14626 });
    await db.exec(`
        update public.auspicious_names set publication_status = 'published', publication_reason = null
        where name in ('กมล', 'อรุณ') and publication_status = 'hidden' and publication_reason = 'catalog-replacement';
    `);
    assert.deepEqual(await count(), { total: 14628, published: 14627 });
    const hidden = await db.query(`
        select name, pronunciation, meaning, meaning_status, publication_reason
        from public.auspicious_names where publication_status = 'hidden'
    `);
    assert.deepEqual(hidden.rows, [{ name: 'กมล', pronunciation: 'กะ-มน', meaning: 'ใจ', meaning_status: 'approved', publication_reason: 'manual' }]);
    await assert.rejects(db.exec("update public.auspicious_names set publication_status = 'bad' where name = 'กมล'"), { code: '23514' });
    console.log('Verified migration twice, 14,628 synthetic rows, preserved reviews and manual withdrawal.');
} finally {
    await db.close();
}
