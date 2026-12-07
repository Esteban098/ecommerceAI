create table public.products (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
 sku text not null check(length(sku) between 1 and 80), code text not null default '' check(length(code)<=80),
 title text not null check(length(title) between 3 and 180), description text not null default '' check(length(description)<=5000),
 notes text not null default '' check(length(notes)<=3000), category text not null default 'opticas' check(category='opticas'),
 stock integer not null default 0 check(stock between 0 and 1000000), created_at timestamptz not null default now(), unique(owner_id,sku), unique(id,owner_id)
);
create table public.generation_jobs (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users(id) on delete cascade,
 product_id uuid not null, image_type text not null check(image_type in ('mercadolibre','catalogo')),
 status text not null check(status in ('processing','completed','failed')), callback_token_hash text not null,
 error text, created_at timestamptz not null default now(), finished_at timestamptz,
 foreign key(product_id,owner_id) references public.products(id,owner_id) on delete cascade, unique(id,product_id,owner_id)
);
create unique index one_active_job on public.generation_jobs(product_id) where status='processing';
create index jobs_owner_created on public.generation_jobs(owner_id,created_at);
create table public.product_images (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null default auth.uid(), product_id uuid not null,
 job_id uuid, kind text not null check(kind in ('original','generated')), path text unique not null, name text not null,
 created_at timestamptz not null default now(),
 foreign key(product_id,owner_id) references public.products(id,owner_id) on delete cascade,
 foreign key(job_id,product_id,owner_id) references public.generation_jobs(id,product_id,owner_id) on delete cascade,
 check((kind='original' and job_id is null) or (kind='generated' and job_id is not null)),
 check(split_part(path,'/',1)=owner_id::text and split_part(path,'/',2)=product_id::text)
);
alter table public.products enable row level security;
alter table public.product_images enable row level security;
alter table public.generation_jobs enable row level security;
create policy products_read on public.products for select to authenticated using(owner_id=auth.uid());
create policy products_insert on public.products for insert to authenticated with check(owner_id=auth.uid());
create policy products_update on public.products for update to authenticated using(owner_id=auth.uid()) with check(owner_id=auth.uid());
create policy images_read on public.product_images for select to authenticated using(owner_id=auth.uid());
create policy images_insert on public.product_images for insert to authenticated with check(owner_id=auth.uid() and kind='original' and job_id is null and split_part(path,'/',3)='original');
create policy jobs_read on public.generation_jobs for select to authenticated using(owner_id=auth.uid());
revoke all on public.generation_jobs from anon,authenticated;
grant select(id,owner_id,product_id,image_type,status,error,created_at,finished_at) on public.generation_jobs to authenticated;
grant select,insert,update on public.products to authenticated;
grant select,insert on public.product_images to authenticated;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('product-images','product-images',false,10485760,array['image/jpeg','image/png','image/webp']);
create policy storage_read on storage.objects for select to authenticated using(bucket_id='product-images' and (storage.foldername(name))[1]=auth.uid()::text);
create policy storage_insert on storage.objects for insert to authenticated with check(
 bucket_id='product-images' and (storage.foldername(name))[1]=auth.uid()::text and (storage.foldername(name))[3]='original'
 and exists(select 1 from public.products where id::text=(storage.foldername(name))[2] and owner_id=auth.uid())
);
create policy storage_delete on storage.objects for delete to authenticated using(bucket_id='product-images' and (storage.foldername(name))[1]=auth.uid()::text and (storage.foldername(name))[3]='original');
create function public.complete_generation(target_job uuid,expected_paths text[]) returns void language plpgsql security definer set search_path=public as $$
declare j public.generation_jobs; p text;
begin
 select * into j from public.generation_jobs where id=target_job for update;
 if j.status <> 'processing' then return; end if;
 if array_length(expected_paths,1)<>5 then raise exception 'Expected five images'; end if;
 foreach p in array expected_paths loop
 insert into public.product_images(owner_id,product_id,job_id,kind,path,name) values(j.owner_id,j.product_id,j.id,'generated',p,split_part(p,'/',5));
 end loop;
 update public.generation_jobs set status='completed',finished_at=now() where id=target_job;
end; $$;
revoke all on function public.complete_generation(uuid,text[]) from public,anon,authenticated;
grant execute on function public.complete_generation(uuid,text[]) to service_role;

-- Job-scoped access for n8n: no service-role key is shared with the workflow.
create extension if not exists pgcrypto with schema extensions;
alter table public.generation_jobs add column integration_context jsonb;
create function public.get_generation_context(target_job uuid,job_token text) returns jsonb
language plpgsql security definer set search_path=public,extensions as $$
declare j public.generation_jobs; p public.products;
begin
 select * into j from public.generation_jobs where id=target_job
 and callback_token_hash=encode(digest(job_token,'sha256'),'hex')
 and status='processing' and created_at>now()-interval '1 hour';
 if j.id is null then raise exception 'Invalid or expired generation token'; end if;
 select * into p from public.products where id=j.product_id and owner_id=j.owner_id;
 return jsonb_build_object('jobId',j.id,'workflow','opticas','imageType',j.image_type,'count',5,'product',to_jsonb(p),'images',j.integration_context->'images','outputs',j.integration_context->'outputs');
end; $$;
revoke all on function public.get_generation_context(uuid,text) from public;
grant execute on function public.get_generation_context(uuid,text) to anon,authenticated,service_role;

-- Archives are served directly by Storage, avoiding Vercel function payload limits.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('product-exports','product-exports',false,52428800,array['application/zip']);
create policy exports_read on storage.objects for select to authenticated
using(bucket_id='product-exports' and (storage.foldername(name))[1]=auth.uid()::text);
