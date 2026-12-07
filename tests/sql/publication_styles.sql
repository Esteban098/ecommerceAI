begin;
do $$
declare owner_id uuid;product_id uuid;publication uuid;task_a uuid;task_b uuid;payload jsonb;ctx jsonb;token_a text:=repeat('a',64);token_b text:=repeat('b',64);status_value text;actual int;
begin
 select p.id,p.owner_id into product_id,owner_id from public.products p where p.sku='OP101629';
 if product_id is null then raise exception 'Test requires OP101629';end if;
 insert into public.publication_styles(id,name,category,workflow_routes) values('test-multiflow-rollback','Test rollback','opticas','[{"id":"first","workflow":"opticas","webhook":"https://example.com/unused","outputs":[{"slot":"one","brief":"one"},{"slot":"two","brief":"two"}]},{"id":"second","workflow":"opticas","webhook":"https://example.com/unused","outputs":[{"slot":"three","brief":"three"}]}]');
 publication:=gen_random_uuid();task_a:=gen_random_uuid();task_b:=gen_random_uuid();
 payload:=jsonb_build_array(
  jsonb_build_object('id',task_a,'routeKey','first','workflow','opticas','tokenHash',encode(extensions.digest(token_a,'sha256'),'hex'),'context',jsonb_build_object('images','[]'::jsonb,'outputs',jsonb_build_array(jsonb_build_object('name','001-first-one.png','path',owner_id||'/'||product_id||'/generated/'||publication||'/001-first-one.png','brief','one'),jsonb_build_object('name','002-first-two.png','path',owner_id||'/'||product_id||'/generated/'||publication||'/002-first-two.png','brief','two')))),
  jsonb_build_object('id',task_b,'routeKey','second','workflow','opticas','tokenHash',encode(extensions.digest(token_b,'sha256'),'hex'),'context',jsonb_build_object('images','[]'::jsonb,'outputs',jsonb_build_array(jsonb_build_object('name','003-second-three.png','path',owner_id||'/'||product_id||'/generated/'||publication||'/003-second-three.png','brief','three')))));
 perform public.reserve_publication(publication,owner_id,product_id,'test-multiflow-rollback',payload);
 ctx:=public.get_generation_context(task_a,token_a);
 if (ctx->>'count')::int<>2 or ctx->'style'->>'name'<>'Test rollback' then raise exception 'Incorrect style context';end if;
 if public.get_generation_context(task_a,token_a)<>'[]'::jsonb then raise exception 'Context replay accepted';end if;
 perform public.finish_publication_task(task_a,true);
 select status into status_value from public.generation_jobs where id=publication;if status_value<>'processing' then raise exception 'Publication completed before every workflow';end if;
 perform public.finish_publication_task(task_b,true);
 perform public.finish_publication_task(task_b,true);
 select status,expected_images into status_value,actual from public.generation_jobs where id=publication;if status_value<>'completed' or actual<>3 then raise exception 'Variable count publication failed';end if;
 select count(*) into actual from public.product_images where job_id=publication;if actual<>3 then raise exception 'Duplicate or missing images';end if;
 -- A mixed result stays in progress until every workflow is terminal.
 publication:=gen_random_uuid();task_a:=gen_random_uuid();task_b:=gen_random_uuid();
 payload:=jsonb_build_array(
  jsonb_build_object('id',task_a,'routeKey','first','workflow','opticas','tokenHash',encode(extensions.digest(token_a,'sha256'),'hex'),'context',jsonb_build_object('outputs',jsonb_build_array(jsonb_build_object('name','001-a.png','path',owner_id||'/'||product_id||'/generated/'||publication||'/001-a.png'),jsonb_build_object('name','002-a.png','path',owner_id||'/'||product_id||'/generated/'||publication||'/002-a.png')))),
  jsonb_build_object('id',task_b,'routeKey','second','workflow','opticas','tokenHash',encode(extensions.digest(token_b,'sha256'),'hex'),'context',jsonb_build_object('outputs',jsonb_build_array(jsonb_build_object('name','003-b.png','path',owner_id||'/'||product_id||'/generated/'||publication||'/003-b.png')))));
 perform public.reserve_publication(publication,owner_id,product_id,'test-multiflow-rollback',payload);
 perform public.finish_publication_task(task_a,false,'Synthetic failure');
 select status into status_value from public.generation_jobs where id=publication;if status_value<>'processing' then raise exception 'Publication released while a workflow was active';end if;
 perform public.finish_publication_task(task_b,true);
 select status into status_value from public.generation_jobs where id=publication;if status_value<>'failed' then raise exception 'Mixed result not recorded';end if;
end $$;
rollback;
