revoke execute on function public.get_generation_context(uuid,text) from anon,authenticated;
grant execute on function public.get_generation_context(uuid,text) to service_role;
