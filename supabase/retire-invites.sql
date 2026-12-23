-- Run after Pages moves to 3.21. Older cached handbooks get a normal closed response.
-- No v3.20 invitations or coordinates are migrated into the new authorization system.
do $retire$
begin
  if to_regclass('fleet_trial.event') is not null then
    update fleet_trial.event set enabled=false where enabled;
    perform fleet_trial.finish();
    revoke execute on function fleet_trial.dispatch(text,text,text,text,jsonb) from anon;
  end if;
end $retire$;
revoke execute on function fleet.dispatch(text,text,text,text,jsonb) from anon;
create or replace function public.trip_sync(invite text, device text, op text, car_id text, data jsonb)
returns jsonb language sql volatile security invoker set search_path=''
as $$ select '{"error":"closed"}'::jsonb $$;
notify pgrst,'reload schema';
