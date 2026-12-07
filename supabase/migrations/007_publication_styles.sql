create function public.publication_image_count(routes jsonb) returns integer language sql immutable strict set search_path='' as $$select coalesce(sum(jsonb_array_length(route->'outputs')),0)::integer from jsonb_array_elements(routes) route;$$;
create table public.publication_styles (
 id text primary key check(id ~ '^[a-z0-9][a-z0-9_-]{0,79}$'),name text not null,description text not null default '',category text,
 active boolean not null default true,workflow_routes jsonb not null check(jsonb_typeof(workflow_routes)='array'),
 image_count integer generated always as(public.publication_image_count(workflow_routes)) stored check(image_count between 1 and 100),
 workflow_count integer generated always as(jsonb_array_length(workflow_routes)) stored check(workflow_count between 1 and 10),created_at timestamptz not null default now()
);
alter table public.publication_styles enable row level security;
revoke all on public.publication_styles from anon,authenticated;
grant select(id,name,description,category,active,image_count,workflow_count) on public.publication_styles to authenticated;
grant all on public.publication_styles to service_role;
create policy styles_read on public.publication_styles for select to authenticated using(active);
insert into public.publication_styles(id,name,description,category,workflow_routes) values('opticas','Ópticas','Publicación de ópticas automotrices a partir de fotos originales.','opticas',
'[{"id":"opticas","workflow":"opticas","webhook":"https://linux.rapitools.com.ar/webhook/ecommerce-ai-opticas-v1","outputs":[{"slot":"portada","brief":"Portada de producto: óptica completa, centrada, gran tamaño, fondo blanco limpio, sin textos, vehículos, montajes ni accesorios."},{"slot":"detalle","brief":"Fotografía secundaria fiel: mantener la vista real de la referencia con iluminación suave y fondo blanco."},{"slot":"vista-original","brief":"Conservar exactamente la vista de la foto elegida, sin inventar reverso ni conexiones ocultas."},{"slot":"composicion","brief":"Composición de catálogo: producto completo sobre fondo neutro, sin añadir objetos, respetar orientación."},{"slot":"presentacion","brief":"Producto completo sobre fondo blanco con sombra suave realista. No escribir medidas ni inventar dimensiones."}]}]'::jsonb);
alter table public.products drop constraint products_category_check;
alter table public.products add constraint products_category_check check(category ~ '^[a-z0-9][a-z0-9_-]{0,79}$');
alter table public.products alter column category set default 'general';
alter table public.generation_jobs drop constraint generation_jobs_image_type_check;
alter table public.generation_jobs add column style_id text references public.publication_styles(id);
alter table public.generation_jobs add column style_name text;
alter table public.generation_jobs add column expected_images integer check(expected_images between 1 and 100);
update public.generation_jobs set style_id='opticas',style_name='Ópticas',expected_images=coalesce(nullif(jsonb_array_length(integration_context->'outputs'),0),(select image_count from public.publication_styles where id='opticas'));
grant select(style_id,style_name,expected_images) on public.generation_jobs to authenticated;
create table public.generation_tasks (
 id uuid primary key,job_id uuid not null references public.generation_jobs(id) on delete cascade,route_key text not null,workflow text not null,
 status text not null default 'processing' check(status in ('processing','completed','failed')),callback_token_hash text not null,
 output_manifest jsonb not null,integration_context jsonb not null,claimed_at timestamptz,error text,finished_at timestamptz,unique(job_id,route_key)
);
create index tasks_job_idx on public.generation_tasks(job_id);
alter table public.generation_tasks enable row level security;
revoke all on public.generation_tasks from public,anon,authenticated;
grant all on public.generation_tasks to service_role;
create function public.reserve_publication(job_input uuid,owner_input uuid,product_input uuid,style_input text,tasks_input jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare p public.products;s public.publication_styles;t jsonb;expected integer;
begin
 perform pg_advisory_xact_lock(hashtextextended(owner_input::text,0));
 select * into p from public.products where id=product_input and owner_id=owner_input for update;
 if p.id is null or p.deleting then raise exception 'PRODUCT_UNAVAILABLE';end if;
 select * into s from public.publication_styles where id=style_input and active;
 if s.id is null or (s.category is not null and s.category<>p.category) then raise exception 'STYLE_UNAVAILABLE';end if;
 select coalesce(sum(jsonb_array_length(x->'context'->'outputs')),0) into expected from jsonb_array_elements(tasks_input) x;
 if jsonb_array_length(tasks_input)<>s.workflow_count or expected<>s.image_count then raise exception 'STYLE_PLAN_CHANGED';end if;
 if (select count(*) from public.generation_jobs where owner_id=owner_input and created_at>now()-interval '1 hour')>=20 then raise exception 'RATE_LIMIT';end if;
 insert into public.generation_jobs(id,owner_id,product_id,image_type,style_id,style_name,expected_images,status,callback_token_hash,integration_context)
 values(job_input,owner_input,product_input,style_input,s.id,s.name,s.image_count,'processing',encode(extensions.gen_random_bytes(32),'hex'),jsonb_build_object('style',s.name,'expectedImages',s.image_count));
 for t in select * from jsonb_array_elements(tasks_input) loop
  if not exists(select 1 from jsonb_array_elements(s.workflow_routes) r where r->>'id'=t->>'routeKey' and r->>'workflow'=t->>'workflow') then raise exception 'STYLE_PLAN_CHANGED';end if;
  insert into public.generation_tasks(id,job_id,route_key,workflow,callback_token_hash,output_manifest,integration_context)
  values((t->>'id')::uuid,job_input,t->>'routeKey',t->>'workflow',t->>'tokenHash',t->'context'->'outputs',t->'context');
 end loop;
 return job_input;
end;$$;
revoke all on function public.reserve_publication(uuid,uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.reserve_publication(uuid,uuid,uuid,text,jsonb) to service_role;
create or replace function public.get_generation_context(target_job uuid,job_token text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare j public.generation_jobs;t public.generation_tasks;p public.products;
begin
 select * into t from public.generation_tasks where id=target_job and callback_token_hash=encode(extensions.digest(job_token,'sha256'),'hex');
 if t.id is not null then
  select * into j from public.generation_jobs where id=t.job_id for update;
  select * into t from public.generation_tasks where id=target_job for update;
  if j.status<>'processing' or t.status<>'processing' or j.created_at<now()-interval '1 hour' then raise exception 'Invalid or expired generation token';end if;
  if t.claimed_at is not null then return '[]'::jsonb;end if;
  update public.generation_tasks set claimed_at=now() where id=t.id;
  update public.generation_jobs set claimed_at=coalesce(claimed_at,now()) where id=j.id;
  select * into p from public.products where id=j.product_id and owner_id=j.owner_id;
  return jsonb_build_object('jobId',t.id,'publicationId',j.id,'workflow',t.workflow,'style',jsonb_build_object('id',j.style_id,'name',j.style_name),'count',jsonb_array_length(t.output_manifest),'product',to_jsonb(p),'images',t.integration_context->'images','outputs',t.output_manifest);
 end if;
 select * into j from public.generation_jobs where id=target_job and callback_token_hash=encode(extensions.digest(job_token,'sha256'),'hex') and status='processing' and created_at>now()-interval '1 hour' and integration_context ? 'outputs' for update;
 if j.id is null then raise exception 'Invalid or expired generation token';end if;
 if j.claimed_at is not null then return '[]'::jsonb;end if;
 update public.generation_jobs set claimed_at=now() where id=j.id;
 select * into p from public.products where id=j.product_id and owner_id=j.owner_id;
 return jsonb_build_object('jobId',j.id,'workflow','opticas','style',jsonb_build_object('id',j.style_id,'name',j.style_name),'count',jsonb_array_length(j.integration_context->'outputs'),'product',to_jsonb(p),'images',j.integration_context->'images','outputs',j.integration_context->'outputs');
end;$$;
create function public.finish_publication_task(task_input uuid,success_input boolean,error_input text default null) returns void
language plpgsql security definer set search_path='' as $$
declare t public.generation_tasks;j public.generation_jobs;o jsonb;
begin
 select * into t from public.generation_tasks where id=task_input;
 if t.id is null then raise exception 'TASK_NOT_FOUND';end if;
 select * into j from public.generation_jobs where id=t.job_id for update;
 select * into t from public.generation_tasks where id=task_input for update;
 if t.status<>'processing' then return;end if;
 if success_input then
  for o in select * from jsonb_array_elements(t.output_manifest) loop
   if not starts_with(o->>'path',j.owner_id::text||'/'||j.product_id::text||'/generated/'||j.id::text||'/') then raise exception 'INVALID_OUTPUT_PATH';end if;
   insert into public.product_images(owner_id,product_id,job_id,kind,path,name) values(j.owner_id,j.product_id,j.id,'generated',o->>'path',o->>'name');
  end loop;
 end if;
 update public.generation_tasks set status=case when success_input then 'completed' else 'failed' end,error=case when success_input then null else left(error_input,500) end,finished_at=now() where id=t.id;
 if not exists(select 1 from public.generation_tasks where job_id=j.id and status='processing') then
  update public.generation_jobs set status=case when exists(select 1 from public.generation_tasks where job_id=j.id and status='failed') then 'failed' else 'completed' end,
   error=(select left(string_agg(error,' · '),500) from public.generation_tasks where job_id=j.id and status='failed'),finished_at=now() where id=j.id;
 end if;
end;$$;
revoke all on function public.finish_publication_task(uuid,boolean,text) from public,anon,authenticated;
grant execute on function public.finish_publication_task(uuid,boolean,text) to service_role;
create or replace function public.complete_generation(target_job uuid,expected_paths text[]) returns void
language plpgsql security definer set search_path='' as $$
declare j public.generation_jobs;p text;
begin
 select * into j from public.generation_jobs where id=target_job for update;
 if j.id is null or j.status<>'processing' then return;end if;
 if coalesce(cardinality(expected_paths),0)<>j.expected_images then raise exception 'OUTPUT_COUNT_MISMATCH';end if;
 foreach p in array expected_paths loop
  insert into public.product_images(owner_id,product_id,job_id,kind,path,name) values(j.owner_id,j.product_id,j.id,'generated',p,regexp_replace(p,'^.*/',''));
 end loop;
 update public.generation_jobs set status='completed',finished_at=now() where id=j.id;
end;$$;
