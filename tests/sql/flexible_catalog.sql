-- Integration checks: run with a database admin on a test project with an Auth user.
-- Every temporary row is rolled back; no workflow or paid API is invoked.
begin;
select set_config('request.jwt.claim.sub',(select id::text from auth.users order by created_at limit 1),true);
set local role authenticated;
do $$
declare
 owner uuid=auth.uid(); suffix text=extensions.gen_random_uuid()::text;
 p1 uuid; p2 uuid; old_name text; new_name text; denied boolean; foreign_owner uuid=extensions.gen_random_uuid();
begin
 if owner is null then raise exception 'At least one Auth user is required';end if;
 old_name='Test category '||suffix;new_name='Renamed category '||suffix;
 insert into public.products(title) values('Test without SKU or category') returning id into p1;
 insert into public.products(title) values('Second product without SKU') returning id into p2;
 if (select count(*) from public.products where id in(p1,p2) and sku='' and category='')<>2 then raise exception 'Empty SKU/category failed';end if;
 insert into public.product_categories(name) values(old_name);
 update public.products set category=old_name where id=p2;
 perform public.rename_product_category(old_name,new_name);
 if (select category from public.products where id=p2)<>new_name then raise exception 'Category rename failed';end if;
 if exists(select 1 from public.product_categories where name=old_name) then raise exception 'Old category retained';end if;
 update public.products set sku='SKU-'||suffix where id=p1;
 denied=false;
 begin update public.products set sku='SKU-'||suffix where id=p2;
 exception when unique_violation then denied=true;end;
 if not denied then raise exception 'Duplicate SKU was accepted';end if;
 insert into public.publication_style_preferences(style_id,name) values('opticas','Personal name '||suffix)
 on conflict(owner_id,style_id) do update set name=excluded.name;
 denied=false;
 begin insert into public.product_categories(owner_id,name) values(foreign_owner,'Should fail');
 exception when insufficient_privilege then denied=true;end;
 if not denied then raise exception 'Cross-owner category insert accepted';end if;
 denied=false;
 begin insert into public.publication_style_preferences(owner_id,style_id,name) values(foreign_owner,'opticas','Should fail');
 exception when insufficient_privilege then denied=true;end;
 if not denied then raise exception 'Cross-owner style rename accepted';end if;
 perform set_config('request.jwt.claim.sub',foreign_owner::text,true);
 if exists(select 1 from public.product_categories where name=new_name)
 or exists(select 1 from public.publication_style_preferences where name='Personal name '||suffix)
 then raise exception 'Cross-owner data visible';end if;
 perform set_config('request.jwt.claim.sub',owner::text,true);
 perform set_config('larcher.test_product',p1::text,true);
end;$$;
reset role;
do $$
declare p public.products; s public.publication_styles; j uuid=extensions.gen_random_uuid(); tasks jsonb; title text;
begin
 select * into p from public.products where id=current_setting('larcher.test_product')::uuid;
 select * into s from public.publication_styles where id='opticas';
 select jsonb_agg(jsonb_build_object('id',extensions.gen_random_uuid(),'routeKey',r->>'id','workflow',r->>'workflow','tokenHash',repeat('a',64),'context',jsonb_build_object('images','[]'::jsonb,'outputs',(
   select jsonb_agg(jsonb_build_object('name',(o->>'slot')||'.png','path',p.owner_id::text||'/'||p.id::text||'/generated/'||j::text||'/'||(o->>'slot')||'.png')) from jsonb_array_elements(r->'outputs') o
 )))) into tasks from jsonb_array_elements(s.workflow_routes) r;
 perform public.reserve_publication(j,p.owner_id,p.id,s.id,tasks);
 select name into title from public.publication_style_preferences where owner_id=p.owner_id and style_id=s.id;
 if (select style_name from public.generation_jobs where id=j)<>title then raise exception 'Personal style name missing from snapshot';end if;
 if (select category from public.products where id=p.id)<>'' then raise exception 'Wrong uncategorized fixture';end if;
end;$$;
rollback;
