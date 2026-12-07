alter table public.generation_jobs add column claimed_at timestamptz;
create index images_owner_product_idx on public.product_images(owner_id,product_id);
create index images_job_idx on public.product_images(job_id);
create schema if not exists ecommerce_private;
revoke all on schema ecommerce_private from public,anon,authenticated;
grant usage on schema ecommerce_private to service_role;
create table ecommerce_private.bootstrap_tokens(token_hash text primary key,email text not null,expires_at timestamptz not null);
grant select,delete on ecommerce_private.bootstrap_tokens to service_role;
create function public.consume_bootstrap_token(token_hash_input text,email_input text) returns boolean
language plpgsql security definer set search_path='' as $$
declare consumed integer;
begin
 delete from ecommerce_private.bootstrap_tokens where token_hash=token_hash_input and email=email_input and expires_at>now();
 get diagnostics consumed=row_count;
 return consumed=1;
end;$$;
revoke all on function public.consume_bootstrap_token(text,text) from public,anon,authenticated;
grant execute on function public.consume_bootstrap_token(text,text) to service_role;
create function public.reserve_generation(owner_input uuid,product_input uuid,image_type_input text,token_hash_input text) returns uuid
language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
 perform pg_advisory_xact_lock(hashtextextended(owner_input::text,0));
 if (select count(*) from public.generation_jobs where owner_id=owner_input and created_at>now()-interval '1 hour')>=20 then raise exception 'RATE_LIMIT';end if;
 insert into public.generation_jobs(owner_id,product_id,image_type,status,callback_token_hash)
 values(owner_input,product_input,image_type_input,'processing',token_hash_input) returning id into result;
 return result;
end;$$;
revoke all on function public.reserve_generation(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.reserve_generation(uuid,uuid,text,text) to service_role;
create or replace function public.get_generation_context(target_job uuid,job_token text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare j public.generation_jobs;p public.products;
begin
 select * into j from public.generation_jobs where id=target_job
 and callback_token_hash=encode(extensions.digest(job_token,'sha256'),'hex')
 and status='processing' and created_at>now()-interval '1 hour' for update;
 if j.id is null then raise exception 'Invalid or expired generation token';end if;
 if j.claimed_at is not null then return '[]'::jsonb;end if;
 update public.generation_jobs set claimed_at=now() where id=j.id;
 select * into p from public.products where id=j.product_id and owner_id=j.owner_id;
 return jsonb_build_object('jobId',j.id,'workflow','opticas','imageType',j.image_type,'count',5,'product',to_jsonb(p),'images',j.integration_context->'images','outputs',j.integration_context->'outputs');
end;$$;
