-- Dedicated trip project only. No credentials, names, tracks or location history.
-- Schema bootstrap. Only POST /rest/v1/rpc/trip_sync is exposed.
create extension if not exists pg_cron;
create schema fleet;
revoke all on schema fleet from public, anon, authenticated;
create role trip_dispatch nologin nobypassrls noinherit;
grant trip_dispatch to postgres;
grant usage on schema fleet to anon, trip_dispatch;
create table fleet.event (
  id boolean primary key default true check(id),
  enabled boolean not null default true,
  opens timestamptz not null default '2026-12-25 07:00+08',
  closes timestamptz not null default '2026-12-27 00:00+08',
  topic uuid not null default gen_random_uuid(),
  check (opens < closes)
);
insert into fleet.event default values;
create table fleet.vehicles (
  id text primary key,
  owner_hash text,
  revision uuid not null default gen_random_uuid(),
  latitude double precision check(latitude between -90 and 90),
  longitude double precision check(longitude between -180 and 180),
  accuracy double precision check(accuracy between 0 and 1000000),
  fixed_at timestamptz, last_write timestamptz, stopped boolean not null default false,
  report text check(report in ('ready','going','pickup','picked','arrived','home')),
  reported_at timestamptz
);
insert into fleet.vehicles(id) values ('pine'),('star'),('loan'),('bell'),('snow');
create table fleet.trip_access (
  label text primary key, digest text unique not null check(length(digest)=64),
  car text references fleet.vehicles(id), enabled boolean not null default true
);
create index trip_access_car on fleet.trip_access(car);
alter table fleet.event enable row level security;
alter table fleet.vehicles enable row level security;
alter table fleet.trip_access enable row level security;
revoke all on all tables in schema fleet from public, anon, authenticated;
grant select on fleet.event,fleet.trip_access,fleet.vehicles to trip_dispatch;
grant update (owner_hash,revision,latitude,longitude,accuracy,fixed_at,last_write,stopped,report,reported_at)
  on fleet.vehicles to trip_dispatch;
create policy event_window on fleet.event for select to trip_dispatch using(true);
create policy check_invite on fleet.trip_access for select to trip_dispatch using (
  enabled and digest = (select current_setting('fleet.digest',true))
);
create function fleet.is_open() returns boolean language sql stable security invoker set search_path=''
as $$ select exists(select from fleet.event where enabled and now() >= opens and now() < closes) $$;
revoke all on function fleet.is_open() from public;
grant execute on function fleet.is_open() to trip_dispatch;
create policy see_cars on fleet.vehicles for select to trip_dispatch using (
  (select fleet.is_open()) and exists(select from fleet.trip_access)
);
create policy own_car on fleet.vehicles for update to trip_dispatch using (
  (select fleet.is_open()) and id = (select car from fleet.trip_access)
) with check ((select fleet.is_open()) and id = (select car from fleet.trip_access));

-- The topic only signals a re-read. Neither GPS nor identifiers go to Realtime.
create function fleet.signal() returns trigger language plpgsql security definer set search_path='' as $$
begin
  begin
    perform realtime.send('{}'::jsonb, 'refresh', (select topic::text from fleet.event), false);
  exception when others then
    -- A transient Realtime outage must not prevent stopping. Clients also revalidate.
    raise warning 'Trip notification unavailable';
  end;
  return null;
end $$;
revoke all on function fleet.signal() from public,anon,authenticated;
create trigger changed after update on fleet.vehicles for each statement execute function fleet.signal();
create trigger revoked after update or delete on fleet.trip_access for each statement execute function fleet.signal();

-- Early shutdown and cron use the same transaction. No client needs to be online.
create function fleet.clear_event() returns trigger language plpgsql security invoker set search_path='' as $$
begin
  update fleet.vehicles set latitude=null,longitude=null,accuracy=null,fixed_at=null,last_write=null,
    owner_hash=null,revision=gen_random_uuid(),report=null,reported_at=null,stopped=true;
  delete from fleet.trip_access;
  return null;
end $$;
revoke all on function fleet.clear_event() from public,anon,authenticated;
create trigger shutdown after update of enabled on fleet.event for each row
  when (not new.enabled) execute function fleet.clear_event();
select cron.schedule('trip-end-cleanup','* * * * *',$cleanup$
  -- A phone can disappear before it can send stop. Keep the timestamp for
  -- the stale badge but forget abandoned coordinates, even with zero clients.
  do $expiry$
  begin
    if exists (select from fleet.vehicles where latitude is not null and fixed_at < now()-interval '5 minutes') then
      update fleet.vehicles set latitude=null,longitude=null,accuracy=null
        where latitude is not null and fixed_at < now()-interval '5 minutes';
    end if;
  end $expiry$;
  update fleet.event set enabled=false where enabled and now() >= closes;
  select cron.unschedule('trip-end-cleanup') where exists(select from fleet.event where not enabled);
$cleanup$);

-- Dedicated NOLOGIN / NOBYPASSRLS role, no direct Data API table access.
-- The invitation is a 256-bit bearer capability, independent of the handbook PIN.
create function fleet.dispatch(invite text, device text, op text, car_id text, data jsonb)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare
  v_car text; v_owner text; v_current fleet.vehicles; e fleet.event;
  t timestamptz; result jsonb; lat float8; lng float8; acc float8;
begin
  if coalesce(current_setting('request.method',true),'') <> 'POST'
    or invite is null or invite !~ '^[a-f0-9]{64}$' or device is null or device !~ '^[a-f0-9]{64}$'
    then return '{"error":"denied"}'; end if;
  perform set_config('fleet.digest',encode(sha256(convert_to(invite,'UTF8')),'hex'),true);
  v_owner := encode(sha256(convert_to(invite || device,'UTF8')),'hex');
  select * into e from fleet.event;
  if not e.enabled or clock_timestamp() >= e.closes then return '{"error":"closed"}'; end if;
  select car into v_car from fleet.trip_access;
  if not found then return '{"error":"denied"}'; end if;
  result := jsonb_build_object('vehicle',v_car,'opens',e.opens,'closes',e.closes,'now',clock_timestamp());
  if not fleet.is_open() then
    if op <> 'read' then return '{"error":"closed"}'; end if;
    return result || '{"phase":"waiting"}'::jsonb;
  end if;
  if op is distinct from 'read' then
    if v_car is null or v_car is distinct from car_id then return '{"error":"denied"}'; end if;
    select * into v_current from fleet.vehicles where id=v_car for update;
    t := clock_timestamp();
    if not found or t >= e.closes then return '{"error":"closed"}'; end if;
    if op='claim' then
      if v_current.owner_hash is distinct from v_owner then
        if v_current.owner_hash is not null and data->>'takeover' is distinct from v_current.revision::text then
          return jsonb_build_object('error','busy','revision',v_current.revision);
        end if;
        update fleet.vehicles set owner_hash=v_owner, revision=gen_random_uuid(), stopped=false,
          latitude=null,longitude=null,accuracy=null,fixed_at=null where id=v_car;
      end if;
    elsif v_current.owner_hash is distinct from v_owner then return '{"error":"lost"}';
    elsif op='stop' then
      update fleet.vehicles set owner_hash=null, revision=gen_random_uuid(), stopped=true,
        latitude=null,longitude=null,accuracy=null,fixed_at=null where id=v_car;
    elsif op='report' and data->>'state' in ('ready','going','pickup','picked','arrived','home') then
      if v_current.reported_at > t - interval '2 seconds' then return '{"error":"slow"}'; end if;
      update fleet.vehicles set report=data->>'state',reported_at=t where id=v_car;
    elsif op='fix' then
      if v_current.last_write > t - interval '15 seconds' then return '{"error":"slow"}'; end if;
      if jsonb_typeof(data->'latitude') is distinct from 'number'
        or jsonb_typeof(data->'longitude') is distinct from 'number'
        or jsonb_typeof(data->'accuracy') is distinct from 'number' then return '{"error":"invalid"}'; end if;
      lat := (data->>'latitude')::float8; lng := (data->>'longitude')::float8; acc := (data->>'accuracy')::float8;
      if not (lat between -90 and 90 and lng between -180 and 180 and acc between 0 and 1000000)
        then return '{"error":"invalid"}'; end if;
      update fleet.vehicles set latitude=lat,longitude=lng,accuracy=acc,fixed_at=t,last_write=t,stopped=false where id=v_car;
    else return '{"error":"invalid"}';
    end if;
  end if;
  if clock_timestamp() >= e.closes then return '{"error":"closed"}'; end if;
  return result || jsonb_build_object('phase','open','now',clock_timestamp(),'topic',e.topic,
    'cars',(select jsonb_agg(jsonb_build_object(
      'id',id,'mine',owner_hash is not distinct from v_owner,'occupied',owner_hash is not null,
      'latitude',latitude,'longitude',longitude,'accuracy',accuracy,'fixed_at',fixed_at,
      'state',report,'reported_at',reported_at,'stopped',stopped) order by id) from fleet.vehicles));
end $$;
grant create on schema fleet to trip_dispatch;
alter function fleet.dispatch(text,text,text,text,jsonb) owner to trip_dispatch;
revoke create on schema fleet from trip_dispatch;
revoke all on function fleet.dispatch(text,text,text,text,jsonb) from public,authenticated;
grant execute on function fleet.dispatch(text,text,text,text,jsonb) to anon;
create function public.trip_sync(invite text, device text, op text, car_id text, data jsonb)
returns jsonb language sql volatile security invoker set search_path=''
as $$ select fleet.dispatch(invite,device,op,car_id,data) $$;
revoke all on function public.trip_sync(text,text,text,text,jsonb) from public,authenticated;
grant execute on function public.trip_sync(text,text,text,text,jsonb) to anon;
notify pgrst, 'reload schema';
