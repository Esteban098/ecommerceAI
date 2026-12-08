-- Optional identifiers and free, optional category labels.
alter table public.products drop constraint if exists products_sku_check;
alter table public.products add constraint products_sku_check check(length(sku)<=80);
alter table public.products alter column sku set default '';
alter table public.products drop constraint if exists products_owner_id_sku_key;
create unique index products_owner_nonempty_sku on public.products(owner_id,sku)
where nullif(btrim(sku),'') is not null;
alter table public.products drop constraint if exists products_category_check;
alter table public.products add constraint products_category_check check(length(category)<=80);
alter table public.products alter column category set default '';

create table public.product_categories (
 owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 name text not null check(length(name) between 1 and 80 and name=btrim(name)),
 primary key(owner_id,name)
);
create unique index categories_owner_name on public.product_categories(owner_id,lower(name));
alter table public.product_categories enable row level security;
revoke all on public.product_categories from public,anon,authenticated;
grant select,insert,update,delete on public.product_categories to authenticated;
grant all on public.product_categories to service_role;
create policy categories_owned on public.product_categories for all to authenticated
using(owner_id=auth.uid()) with check(owner_id=auth.uid());
insert into public.product_categories(owner_id,name)
select distinct on (owner_id,lower(btrim(category))) owner_id,btrim(category)
from public.products where btrim(category)<>'' order by owner_id,lower(btrim(category)),category;

create table public.publication_style_preferences (
 owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 style_id text not null references public.publication_styles(id) on delete cascade,
 name text not null check(length(name) between 1 and 100 and name=btrim(name)),
 primary key(owner_id,style_id)
);
alter table public.publication_style_preferences enable row level security;
revoke all on public.publication_style_preferences from public,anon,authenticated;
grant select,insert,update,delete on public.publication_style_preferences to authenticated;
grant all on public.publication_style_preferences to service_role;
create policy style_names_owned on public.publication_style_preferences for all to authenticated
using(owner_id=auth.uid()) with check(owner_id=auth.uid());

-- Invoker rights keep category changes inside the signed-in account.
create function public.rename_product_category(old_name text,new_name text) returns void
language plpgsql security invoker set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'Unauthorized';end if;
 if new_name is null or length(btrim(new_name)) not between 1 and 80 then raise exception 'Invalid category';end if;
 new_name=btrim(new_name);
 if old_name=new_name then return;end if;
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,1));
 if exists(select 1 from public.product_categories where owner_id=auth.uid() and lower(name)=lower(new_name) and name<>old_name)
 or exists(select 1 from public.products where owner_id=auth.uid() and lower(category)=lower(new_name) and category<>old_name) then raise exception 'Category exists';end if;
 if not exists(select 1 from public.product_categories where owner_id=auth.uid() and name=old_name)
 and not exists(select 1 from public.products where owner_id=auth.uid() and category=old_name)
 then raise exception 'Category not found';end if;
 update public.product_categories set name=new_name where owner_id=auth.uid() and name=old_name;
 if not found then insert into public.product_categories(owner_id,name) values(auth.uid(),new_name);end if;
 update public.products set category=new_name where owner_id=auth.uid() and category=old_name;
end;$$;
revoke all on function public.rename_product_category(text,text) from public,anon;
grant execute on function public.rename_product_category(text,text) to authenticated;

-- Category is an organizational label; style IDs and routing remain unchanged.
create or replace function public.reserve_publication(job_input uuid,owner_input uuid,product_input uuid,style_input text,tasks_input jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare p public.products;s public.publication_styles;t jsonb;expected integer;display_name text;
begin
 perform pg_advisory_xact_lock(hashtextextended(owner_input::text,0));
 select * into p from public.products where id=product_input and owner_id=owner_input for update;
 if p.id is null or p.deleting then raise exception 'PRODUCT_UNAVAILABLE';end if;
 select * into s from public.publication_styles where id=style_input and active;
 if s.id is null then raise exception 'STYLE_UNAVAILABLE';end if;
 select coalesce((select pref.name from public.publication_style_preferences pref where pref.owner_id=owner_input and pref.style_id=s.id),s.name) into display_name;
 select coalesce(sum(jsonb_array_length(x->'context'->'outputs')),0) into expected from jsonb_array_elements(tasks_input) x;
 if jsonb_array_length(tasks_input)<>s.workflow_count or expected<>s.image_count then raise exception 'STYLE_PLAN_CHANGED';end if;
 if (select count(*) from public.generation_jobs where owner_id=owner_input and created_at>now()-interval '1 hour')>=20 then raise exception 'RATE_LIMIT';end if;
 insert into public.generation_jobs(id,owner_id,product_id,image_type,style_id,style_name,expected_images,status,callback_token_hash,integration_context)
 values(job_input,owner_input,product_input,style_input,s.id,display_name,s.image_count,'processing',encode(extensions.gen_random_bytes(32),'hex'),jsonb_build_object('style',display_name,'expectedImages',s.image_count));
 for t in select * from jsonb_array_elements(tasks_input) loop
  if not exists(select 1 from jsonb_array_elements(s.workflow_routes) r where r->>'id'=t->>'routeKey' and r->>'workflow'=t->>'workflow') then raise exception 'STYLE_PLAN_CHANGED';end if;
  insert into public.generation_tasks(id,job_id,route_key,workflow,callback_token_hash,output_manifest,integration_context)
  values((t->>'id')::uuid,job_input,t->>'routeKey',t->>'workflow',t->>'tokenHash',t->'context'->'outputs',t->'context');
 end loop;
 return job_input;
end;$$;
revoke all on function public.reserve_publication(uuid,uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.reserve_publication(uuid,uuid,uuid,text,jsonb) to service_role;
