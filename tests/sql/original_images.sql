-- Assertions for the disposable in-memory fixture created by test-image-deletion.mjs.
-- Never execute fixture setup against a real Supabase project.
do $$
declare manifest jsonb; denied boolean;
begin
 if has_function_privilege('authenticated','public.begin_deletion(uuid,text,uuid[])','execute') then raise exception 'Authenticated can bypass deletion backend';end if;
 if not has_function_privilege('service_role','public.begin_deletion(uuid,text,uuid[])','execute') then raise exception 'Backend cannot delete';end if;
 denied=false;
 begin perform public.begin_deletion('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','images',array['22222222-2222-4222-8222-222222222222'::uuid]);
 exception when raise_exception then if sqlerrm='DELETE_NOT_FOUND' then denied=true;else raise;end if;end;
 if not denied then raise exception 'Cross-owner photo deletion accepted';end if;
 update public.generation_jobs set status='processing';
 denied=false;
 begin perform public.begin_deletion('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','images',array['11111111-1111-4111-8111-111111111111'::uuid]);
 exception when raise_exception then if sqlerrm='DELETE_PROCESSING' then denied=true;else raise;end if;end;
 if not denied then raise exception 'Original references deleted during generation';end if;
 update public.generation_jobs set status='completed';
 manifest=public.begin_deletion('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','images',array['11111111-1111-4111-8111-111111111111'::uuid]);
 if jsonb_array_length(manifest->'jobIds')<>0 then raise exception 'Original photo produced a null archive job';end if;
 if jsonb_array_length(manifest->'imagePaths')<>1 then raise exception 'Original storage path missing';end if;
 if not (select deleting from public.products where id='aaaaaaaa-1111-4111-8111-111111111111') then raise exception 'Product was not locked';end if;
 perform public.finish_deletion('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','images',array['11111111-1111-4111-8111-111111111111'::uuid],array['aaaaaaaa-1111-4111-8111-111111111111'::uuid]);
 if exists(select 1 from public.product_images where id='11111111-1111-4111-8111-111111111111') then raise exception 'Original metadata remains';end if;
 if (select deleting from public.products where id='aaaaaaaa-1111-4111-8111-111111111111') then raise exception 'Product lock was not released';end if;
 if not exists(select 1 from public.product_images where id='22222222-2222-4222-8222-222222222222') then raise exception 'Foreign photo was affected';end if;
 manifest=public.begin_deletion('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','images',array['33333333-3333-4333-8333-333333333333'::uuid]);
 if jsonb_array_length(manifest->'jobIds')<>1 then raise exception 'Generated archive invalidation changed';end if;
 perform public.finish_deletion('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','images',array['33333333-3333-4333-8333-333333333333'::uuid],array['aaaaaaaa-1111-4111-8111-111111111111'::uuid]);
 if exists(select 1 from public.product_images where id='33333333-3333-4333-8333-333333333333') then raise exception 'Generated metadata remains';end if;
end;$$;
