-- Local draft: permit deletion of owned original photos, preserving generation locks.
create or replace function public.begin_deletion(owner_input uuid,kind_input text,ids_input uuid[]) returns jsonb
language plpgsql security definer set search_path='' as $$
declare product_ids uuid[]; job_ids uuid[]; image_paths text[]; found_count int;
begin
 if kind_input not in ('products','images') or coalesce(cardinality(ids_input),0) not between 1 and 100 then raise exception 'DELETE_INVALID';end if;
 if cardinality(ids_input)<>(select count(distinct x) from unnest(ids_input) x) then raise exception 'DELETE_INVALID';end if;
 if kind_input='products' then
  select count(*),array_agg(id) into found_count,product_ids from public.products where owner_id=owner_input and id=any(ids_input);
 else
  select count(*),array_agg(distinct product_id),array_agg(distinct job_id) filter (where job_id is not null),array_agg(path) into found_count,product_ids,job_ids,image_paths from public.product_images where owner_id=owner_input and kind in ('original','generated') and id=any(ids_input);
 end if;
 if found_count<>cardinality(ids_input) then raise exception 'DELETE_NOT_FOUND';end if;
 perform id from public.products where id=any(product_ids) order by id for update;
 if exists(select 1 from public.products where id=any(product_ids) and deleting) then raise exception 'DELETE_BUSY';end if;
 if exists(select 1 from public.generation_jobs where product_id=any(product_ids) and status='processing') then raise exception 'DELETE_PROCESSING';end if;
 if kind_input='products' then select array_agg(id) into job_ids from public.generation_jobs where product_id=any(product_ids);end if;
 update public.products set deleting=true where id=any(product_ids) and owner_id=owner_input;
 return jsonb_build_object('productIds',product_ids,'jobIds',coalesce(job_ids,'{}'::uuid[]),'imagePaths',coalesce(image_paths,'{}'::text[]));
end;$$;
create or replace function public.finish_deletion(owner_input uuid,kind_input text,ids_input uuid[],products_input uuid[]) returns void
language plpgsql security definer set search_path='' as $$
begin
 if kind_input='products' then delete from public.products where owner_id=owner_input and id=any(ids_input) and deleting;
 elsif kind_input='images' then delete from public.product_images where owner_id=owner_input and kind in ('original','generated') and id=any(ids_input);
 else raise exception 'DELETE_INVALID';end if;
 update public.products set deleting=false where owner_id=owner_input and id=any(products_input);
end;$$;
revoke all on function public.begin_deletion(uuid,text,uuid[]),public.finish_deletion(uuid,text,uuid[],uuid[]) from public,anon,authenticated;
grant execute on function public.begin_deletion(uuid,text,uuid[]),public.finish_deletion(uuid,text,uuid[],uuid[]) to service_role;
