import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
// No URL or data directory: this PostgreSQL instance exists only in memory.
const db = new PGlite();
try {
  await db.exec(`
 create role anon; create role authenticated; create role service_role;
 create table public.products(id uuid primary key,owner_id uuid not null,deleting boolean not null default false);
 create table public.generation_jobs(id uuid primary key,product_id uuid not null,status text not null);
 create table public.product_images(id uuid primary key,owner_id uuid not null,product_id uuid not null,job_id uuid,kind text not null,path text not null);
 insert into public.products(id,owner_id) values
 ('aaaaaaaa-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
 ('bbbbbbbb-1111-4111-8111-111111111111','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
 insert into public.generation_jobs values('cccccccc-1111-4111-8111-111111111111','aaaaaaaa-1111-4111-8111-111111111111','completed');
 insert into public.product_images values
 ('11111111-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','aaaaaaaa-1111-4111-8111-111111111111',null,'original','owner/product/original/front.png'),
 ('22222222-2222-4222-8222-222222222222','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','bbbbbbbb-1111-4111-8111-111111111111',null,'original','other/product/original/front.png'),
 ('33333333-3333-4333-8333-333333333333','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','aaaaaaaa-1111-4111-8111-111111111111','cccccccc-1111-4111-8111-111111111111','generated','owner/product/generated/front.png');
 `);
  await db.exec(
    await readFile(
      new URL(
        "../supabase/migrations/011_delete_original_images.sql",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  await db.exec(
    await readFile(
      new URL("../tests/sql/original_images.sql", import.meta.url),
      "utf8",
    ),
  );
  console.log(
    "PostgreSQL en memoria: borrado de originales/generadas, pertenencia, permisos y bloqueo de generación correctos.",
  );
} finally {
  await db.close();
}
