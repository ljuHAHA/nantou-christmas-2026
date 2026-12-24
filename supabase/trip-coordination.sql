-- v3.26 | Run once in one transaction after live-controls and open-trip.
-- Serialize with the live gate. No copies, upserts or restores of member credentials.
select pg_advisory_xact_lock(hashtext('boarding'),323);
do $$ begin
 if (select md5(prosrc) from pg_proc where oid='boarding.dispatch(text,text,text,jsonb)'::regprocedure)
      is distinct from '0dd8ad4a64d2af5d3f1abf16b52ac6a6'
 or (select md5(prosrc) from pg_proc where oid='boarding.cleanup()'::regprocedure)
      is distinct from '9acb32b7c41bc6b771cb981c283c8dc4'
 or (select md5(prosrc) from pg_proc where oid='convoy.dispatch(text,text,jsonb)'::regprocedure)
      is distinct from 'a4cff05b3ee8e4ab822a1d18e952d77e'
 or (select md5(prosrc) from pg_proc where oid='convoy.elect(text,timestamptz)'::regprocedure)
      is distinct from '7ef3b901c3a846f31ca64163b35297a2'
 then raise exception 'Recheck the deployed trip functions before updating'; end if;
end $$;

-- Compare state under the lock. No credential or temporary snapshot is exported.
create temporary view trip326_integrity as select md5(jsonb_build_array(
 (select jsonb_agg(x order by member) from boarding.bindings x),
 (select jsonb_agg(x order by tag) from boarding.requests x),
 (select jsonb_agg(x order by device_hash) from boarding.tickets x),
 (select to_jsonb(x) from boarding.settings x),
 (select to_jsonb(x) from whisper.windows x where scope='trip'),
 (select to_jsonb(x) from convoy.events x where slug='trip'),
 (select jsonb_agg(x order by tag) from convoy.devices x where scope='trip')
)::text) as fingerprint;
create temporary table trip326_guard on commit drop as select * from pg_temp.trip326_integrity;

create table boarding.board (
 singleton boolean primary key default true check(singleton),
 epoch int not null default 0, version int not null default 0, catalog int not null default 0,
 day_at date not null default (clock_timestamp() at time zone 'Asia/Taipei')::date,
 postponed timestamptz, round_id uuid, destination text, early text[] not null default '{}'
);
insert into boarding.board default values;
create table boarding.stops (
 vehicle text primary key, revision uuid not null default gen_random_uuid(),
 progress text not null check(progress in ('waiting','ready','departed','going','pickup','picked','arrived','home','skip','early')),
 reported timestamptz, by_host boolean not null default false
);
create table boarding.notices (
 id uuid primary key default gen_random_uuid(), edition int not null default 1,
 revision uuid not null default gen_random_uuid(), kind int not null check(kind between 0 and 7),
 title text not null check(length(title) between 1 and 50),
 body text not null check(length(body) between 1 and 400),
 target text not null, pinned boolean not null, important boolean not null, ask boolean not null,
 starts timestamptz not null, expires timestamptz not null check(expires>starts),
 published boolean not null default false
);
create table boarding.receipts (
 notice uuid references boarding.notices on delete cascade, recipient bigint references convoy.roster,
 viewed boolean not null default false, acknowledged boolean not null default false,
 primary key(notice,recipient)
);
alter table boarding.board enable row level security;
alter table boarding.stops enable row level security;
alter table boarding.notices enable row level security;
alter table boarding.receipts enable row level security;
revoke all on boarding.board,boarding.stops,boarding.notices,boarding.receipts from public,anon,authenticated,trip_dispatch;

-- The gate owns stage, day and vehicle checks. A calendar day changes consent,
-- never the roster. The GPS dispatcher still checks the projected car, stage,
-- tab, window and accuracy. Keep the original owner's permissions and RLS.
do $migration$
declare src text; old text;
begin
 src:=pg_get_functiondef('convoy.dispatch(text,text,jsonb)'::regprocedure);
 old:=$fragment$if e.slug='trip' and op in ('stage','start','fix','report') and
       ((case when op='stage' then data->>'stage' else d.stage::text end = '2')
         is distinct from (t>='2026-12-26 00:00+08'::timestamptz))$fragment$;
 if position(old in src)=0 then raise exception 'Unknown fleet day check'; end if;
 execute replace(src,old,$fragment$if e.slug='trip' and op in ('start','fix','report') and
       data->>'consentDay' is distinct from (t at time zone 'Asia/Taipei')::date::text$fragment$);
 src:=pg_get_functiondef('convoy.elect(text,timestamptz)'::regprocedure);
 old:=$fragment$(d.stage=2)=(t>='2026-12-26 00:00+08'::timestamptz)$fragment$;
 if position(old in src)=0 then raise exception 'Unknown fleet election'; end if;
 execute replace(src,old,$fragment$(d.fixed_at at time zone 'Asia/Taipei')::date=(t at time zone 'Asia/Taipei')::date$fragment$);
end $migration$;

-- All helpers are private SECURITY INVOKER functions. Only the authenticated
-- branch of boarding.dispatch supplies a member id, never request JSON.
create function boarding.bump() returns void language plpgsql set search_path='' as $$
begin
 update boarding.board set version=version+1;
 begin
   perform realtime.send('{}'::jsonb,'refresh',(select switch_channel::text from boarding.settings),false);
 exception when others then null; end;
end $$;

-- Run before any stage change, on signed reads, and from the existing minute job.
-- This fixes recipients at publication even if no guest was online at the time.
create function boarding.due(t timestamptz) returns void language plpgsql set search_path='' as $$
declare n boarding.notices; dirty boolean:=false;
begin
 update boarding.board set day_at=(t at time zone 'Asia/Taipei')::date,postponed=null
 where day_at<>(t at time zone 'Asia/Taipei')::date;
 if found then
   update convoy.devices set tab=null,lat=null,lng=null,accuracy=null,suspect=false,fixed_at=null,last_sent=null
     where scope='trip' and (tab is not null or fixed_at is not null or suspect);
   update convoy.cars set leader=null,last_seen=null,stopped=true where scope='trip';
   dirty:=true;
 end if;
 delete from boarding.notices where expires<=t;
 dirty:=found or dirty;
 for n in update boarding.notices set published=true where not published and starts<=t returning * loop
   insert into boarding.receipts(notice,recipient)
     select n.id,r.member from convoy.roster r cross join boarding.settings s
     where n.target='all' or r.cars[s.trip_stage+1]=n.target;
   dirty:=true;
 end loop;
 if dirty then perform boarding.bump(); end if;
end $$;

create function boarding.meta(t timestamptz,admin boolean) returns jsonb
language sql stable set search_path='' as $$
 select jsonb_build_object('version',version,'stage',trip_stage,'epoch',epoch,'day',day_at,'round',round_id,
  'next',case when admin and trip_stage<2 then
    case when day_at>='2026-12-26' or trip_stage=1 then 2 else 1 end end,
  'remind',case when admin and trip_stage<2 then
    greatest(postponed,case when day_at>='2026-12-26' or trip_stage=1 then '2026-12-26 10:35+08'::timestamptz
                            else '2026-12-25 12:45+08'::timestamptz end) end,
  'now',t)
 from boarding.board cross join boarding.settings
$$;

-- Called only under the gate lock, for a validated current destination and vehicle.
create function boarding.progress(car_id text,action text,manual boolean,t timestamptz)
returns void language plpgsql set search_path='' as $$
begin
 update boarding.stops set progress=action, reported=case when action not in ('waiting','skip') then t end,
   by_host=manual,revision=gen_random_uuid() where vehicle=car_id;
 if manual then
   update boarding.board set early=case when action='early' then array_append(array_remove(early,car_id),car_id)
     else array_remove(early,car_id) end;
 end if;
 update convoy.cars set report=case when action not in ('waiting','skip','early') then action end,
    reported_at=case when action not in ('waiting','skip','early') then t end where scope='trip' and car=car_id;
 perform boarding.bump();
end $$;

create function boarding.coordinate(m bigint,admin boolean,step int,t timestamptz,data jsonb)
returns jsonb language plpgsql set search_path='' as $$
declare
 a text:=data->>'what'; hub boarding.board; n boarding.notices; car_id text:=data->>'car';
 action text:=data->>'progress'; row_state boarding.stops; critical boolean; meta jsonb;
 dest text:=data->>'destination'; who text:=data->>'target'; start_at timestamptz; end_at timestamptz;
 cutoff constant timestamptz:='2026-12-26 23:59+08'; pin_it boolean; flag boolean; needs_ack boolean;
begin
 select * into strict hub from boarding.board;
 if a is null or (not admin and a not in ('read','view','ack','arrive')) then return '{"error":"denied"}'; end if;
 if a in ('view','ack') then
   update boarding.receipts r set viewed=true,acknowledged=(r.acknowledged or a='ack')
   from boarding.notices p where p.id=r.notice and p.id::text=data->>'id' and p.edition::text=data->>'edition'
    and r.recipient=m and (a='view' or p.ask) and (not r.viewed or (a='ack' and not r.acknowledged));
   if found then perform boarding.bump();
   elsif not exists(select from boarding.receipts r join boarding.notices p on p.id=r.notice where
    p.id::text=data->>'id' and p.edition::text=data->>'edition' and r.recipient=m and (a='view' or p.ask))
    then return '{"error":"stale"}'; end if;
 elsif a in ('save','withdraw','pin') then
   if data->>'id' is not null then
     select * into n from boarding.notices where id::text=data->>'id' and revision::text=data->>'revision';
     if not found then return '{"error":"stale"}'; end if;
   elsif a<>'save' or data->>'catalog' is distinct from hub.catalog::text then return '{"error":"stale"}'; end if;
   if a='withdraw' then delete from boarding.notices where id=n.id;
   elsif a='pin' then update boarding.notices set pinned=not pinned,revision=gen_random_uuid() where id=n.id;
   else
     if data->>'epoch' is distinct from hub.epoch::text then return '{"error":"stale"}'; end if;
     start_at:=coalesce((data->>'starts')::timestamptz,t);
     end_at:=coalesce((data->>'expires')::timestamptz,cutoff);
     if who is null or (who<>'all' and not exists(select from convoy.cars where scope='trip' and car=who))
       or not (end_at>greatest(start_at,t) and end_at<=cutoff)
       or coalesce(data->>'kind','')!~'^[0-7]$'
       or jsonb_typeof(data->'body') is distinct from 'string' or jsonb_typeof(data->'title') is distinct from 'string'
       or length(btrim(data->>'title')) not between 1 and 50 or length(btrim(data->>'body')) not between 1 and 400
       then return '{"error":"invalid"}'; end if;
     pin_it:=coalesce((data->>'pinned')::boolean,false);
     flag:=coalesce((data->>'important')::boolean,false);
     needs_ack:=coalesce((data->>'ask')::boolean,false);
     if n.id is null then
       insert into boarding.notices(kind,title,body,target,pinned,important,ask,starts,expires)
       values((data->>'kind')::int,btrim(data->>'title'),btrim(data->>'body'),who,pin_it,flag,needs_ack,greatest(start_at,t),end_at);
     else
       critical:=(n.title,n.body,n.kind,n.target,n.important,n.ask) is distinct from
          (btrim(data->>'title'),btrim(data->>'body'),(data->>'kind')::int,who,flag,needs_ack);
       if critical then delete from boarding.receipts where notice=n.id; end if;
       update boarding.notices set title=btrim(data->>'title'),body=btrim(data->>'body'),kind=(data->>'kind')::int,
         target=who,pinned=pin_it,important=flag,ask=needs_ack,revision=gen_random_uuid(),
         starts=case when published and not critical then starts else greatest(t,start_at) end,
         edition=edition+critical::int,published=published and not critical,expires=end_at where id=n.id;
     end if;
   end if;
   update boarding.board set catalog=catalog+1;
   perform boarding.due(t);
   if (select version from boarding.board)=hub.version then perform boarding.bump(); end if;
 elsif a='later' then
   meta:=boarding.meta(t,true);
   if meta->>'next' is null or data->>'next' is distinct from meta->>'next'
     or data->'remind' is distinct from meta->'remind' or (meta->>'remind')::timestamptz>t
     then return '{"error":"stale"}'; end if;
   update boarding.board set postponed=t+interval '10 minutes';
   perform boarding.bump();
 elsif a='destination' then
   if data->>'round' is distinct from hub.round_id::text or data->>'epoch' is distinct from hub.epoch::text
     then return '{"error":"stale"}'; end if;
   if dest is null or dest not in ('church','douliu','lunch','bike','hotel','dinner','craft','green','pear','hsr','home')
     or jsonb_typeof(data->'cars') is distinct from 'array' or jsonb_array_length(data->'cars') not between 1 and 5
     or exists(select from jsonb_array_elements_text(data->'cars') x where x is null or not exists
       (select from convoy.cars where scope='trip' and car=x)) then return '{"error":"invalid"}'; end if;
   update boarding.board set round_id=gen_random_uuid(),destination=dest;
   delete from boarding.stops;
   insert into boarding.stops(vehicle,progress)
    select car,case when (data->'cars')?car then 'waiting' when car=any(hub.early) then 'early' else 'skip' end
    from convoy.cars where scope='trip';
   update convoy.cars set report=null,reported_at=null where scope='trip';
   perform boarding.bump();
 elsif a in ('arrive','correct') then
   select * into row_state from boarding.stops where vehicle=car_id;
   if not found or hub.round_id is null or data->>'round' is distinct from hub.round_id::text
      or data->>'epoch' is distinct from hub.epoch::text then return '{"error":"stale"}'; end if;
   if a='arrive' then
     if car_id is distinct from (select cars[step+1] from convoy.roster where member=m)
       or row_state.progress in ('early','skip') then return '{"error":"denied"}'; end if;
     if row_state.progress in ('arrived','home') then return '{"ok":true}'; end if;
     action:='arrived';
   elsif action is null or action not in ('waiting','arrived','early','skip','home') then return '{"error":"invalid"}'; end if;
   if data->>'revision' is distinct from row_state.revision::text then return '{"error":"stale"}'; end if;
   perform boarding.progress(car_id,action,a='correct',t);
 elsif a='read' then
   return jsonb_build_object('meta',boarding.meta(t,admin),'catalog',hub.catalog,'destination',hub.destination,'early',hub.early,
    'stops',coalesce((select jsonb_agg(jsonb_build_object('car',s.vehicle,'revision',s.revision,'progress',s.progress,
      'reported',s.reported,'manual',s.by_host,'stopped',c.stopped,'fix',case when c.leader is not null then c.last_seen end)
      order by s.vehicle) from boarding.stops s join convoy.cars c on c.car=s.vehicle and c.scope='trip'),'[]'::jsonb),
    'notices',coalesce((select jsonb_agg(to_jsonb(p)||jsonb_build_object('viewed',r.viewed,'ack',r.acknowledged,
      'mine',r.recipient is not null,'audience',case when admin then
        (select jsonb_agg(jsonb_build_array(u.recipient,u.viewed,u.acknowledged) order by u.recipient)
          from boarding.receipts u where u.notice=p.id) end)
      order by p.pinned desc,p.starts desc)
     from boarding.notices p left join boarding.receipts r on r.notice=p.id and r.recipient=m
     where admin or r.recipient is not null),'[]'::jsonb));
 else return '{"error":"denied"}';
 end if;
 return '{"ok":true}';
exception when invalid_text_representation or datetime_field_overflow or invalid_datetime_format then return '{"error":"invalid"}';
end $$;

revoke all on function boarding.bump(),boarding.due(timestamptz),boarding.meta(timestamptz,boolean),
 boarding.progress(text,text,boolean,timestamptz),boarding.coordinate(bigint,boolean,int,timestamptz,jsonb)
 from public,anon,authenticated,trip_dispatch;

create or replace function boarding.dispatch(device text,token text,op text,data jsonb) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare
 host constant bigint:=658652; cutoff constant timestamptz:='2026-12-26 23:59+08';
 t timestamptz; d text; h text; m bigint; wanted bigint; b boarding.bindings; r boarding.requests;
 cfg boarding.settings; c whisper.windows; g convoy.events; a text:=data->>'what';
 guard text; pass text; result jsonb; step int; is_trip boolean; s text; bucket_id bigint; controls jsonb; hub boarding.board; progress_row boarding.stops;
begin
 if current_setting('request.method',true) is distinct from 'POST' or op is null
   or coalesce(device,'')!~'^[0-9a-f]{64}$' or coalesce(token,'')!~'^[0-9a-f]{64}$' or token=device
   or jsonb_typeof(data) is distinct from 'object' or octet_length(data::text)>2400
 then return '{"error":"denied"}'; end if;
 d:=encode(sha256(convert_to(device,'UTF8')),'hex');
 h:=encode(sha256(convert_to(token,'UTF8')),'hex');
 -- Serialize the approval, projection and use of a session, including revocation.
 perform pg_advisory_xact_lock(hashtext('boarding'),323);
 t:=clock_timestamp();
 if t>=cutoff then
   if op='pin' and jsonb_typeof(data->'pin')='string' and (data->>'pin')~'^[0-9]{4}$' and
     (select extensions.crypt(data->>'pin',common_hash)=common_hash from boarding.settings)
     then return '{"phase":"archive"}';
   elsif op='pin' then return '{"error":"pin"}'; end if;
   return '{"phase":"ended"}';
 end if;
 select * into strict cfg from boarding.settings;
 select * into b from boarding.bindings where device_hash=d;
 if op in ('pin','login') then
   if op='login' then
     if not exists(select from boarding.tickets where device_hash=d and session_hash=h and expires>t)
       then return '{"error":"ticket"}'; end if;
     select member into wanted from convoy.roster where member::text=data->>'member';
     if wanted is null then return '{"error":"unknown"}'; end if;
     if b.member<>wanted then return '{"error":"device"}'; end if;
     if b.member is null and exists(select from boarding.bindings where member=wanted)
       and data->'replace' is distinct from 'true'::jsonb then return '{"error":"taken"}'; end if;
   end if;
   if op='pin' or wanted=host then
     guard:=case when op='pin' then d when b.member=host then 'primary' else 'transfer' end;
     if exists(select from boarding.attempts where until_at>t and
        ((k=guard and failures>=5) or (op='pin' and k='global' and failures>=60)))
       then return '{"error":"limit"}'; end if;
     pass:=case when op='pin' then cfg.common_hash else cfg.host_hash end;
     if pass is null or jsonb_typeof(data->'pin') is distinct from 'string' or
        (data->>'pin') !~ (case when op='pin' then '^[0-9]{4}$' else '^[0-9]{8}$' end)
        or extensions.crypt(data->>'pin',pass) is distinct from pass then
       insert into boarding.attempts as x
       select k,1,t+interval '10 minutes' from unnest(array[guard,'global']) k where k=guard or op='pin'
       on conflict(k) do update set failures=case when x.until_at<=t then 1 else x.failures+1 end,
         until_at=case when x.until_at<=t then excluded.until_at else x.until_at end;
       return '{"error":"pin"}';
     end if;
     delete from boarding.attempts where k=guard;
   end if;
   if op='pin' then
     if b.member is not null and b.session_hash=h then return '{"error":"denied"}'; end if;
     delete from boarding.tickets where device_hash=d;
     insert into boarding.tickets(device_hash,session_hash,expires) values(d,h,t+interval '10 minutes');
     return '{"phase":"name"}';
   end if;
   -- The same transaction lock covers checking, claiming and activating.
   -- Only a never-claimed roster member can skip the replacement queue.
   if b.member is null and not exists(select from boarding.bindings where member=wanted) then
     if wanted=host or data->'replace'='true'::jsonb then return '{"error":"denied"}'; end if;
     if data->'confirm' is distinct from 'true'::jsonb or not exists(
       select from boarding.tickets where device_hash=d and session_hash=h and confirming=wanted
     ) then
       update boarding.tickets set confirming=wanted where device_hash=d;
       return jsonb_build_object('phase','confirm','member',wanted);
     end if;
     insert into boarding.bindings(member,device_hash) values(wanted,d) returning * into b;
   end if;
   delete from boarding.tickets where device_hash=d;
   delete from boarding.requests where device_hash=d;
   if b.member is null then
     if (select count(*) from boarding.requests where member=wanted and expires>t)>=5 then return '{"error":"limit"}'; end if;
     insert into boarding.requests(member,device_hash,session_hash,replacing,expires)
       values(wanted,d,h,true,t+interval '10 minutes')
       returning * into r;
     return jsonb_build_object('phase','pending','member',r.member,'tag',r.tag,'replace',r.replacing);
   end if;
   perform boarding.detach(b.member);
   update boarding.bindings set session_hash=h,expires=cutoff where member=b.member returning * into b;
 end if;
 if b.session_hash is distinct from h or b.expires<=t then
   if op='status' and exists(select from boarding.tickets where device_hash=d and session_hash=h and expires>t)
     then return '{"phase":"name"}'; end if;
   select * into r from boarding.requests where device_hash=d and session_hash=h and replacing and expires>t;
   if found and op='status' then
     return jsonb_build_object('phase','pending','member',r.member,'tag',r.tag,'replace',r.replacing);
   end if;
   if op='cancel' then delete from boarding.requests where device_hash=d and session_hash=h; return '{"phase":"out"}'; end if;
   return '{"error":"revoked"}';
 end if;
 m:=b.member;
 if op='logout' then
   perform boarding.detach(m);
   delete from boarding.tickets where device_hash=d;
   return '{"phase":"out"}';
 end if;
 if b.seen is null or b.seen<t-interval '10 seconds' then update boarding.bindings set seen=t where member=m; end if;
 select * into c from whisper.windows where scope='trip';
 select * into g from convoy.events where slug='trip';
 is_trip:=t>=g.opens;
 perform boarding.due(t);
 select * into strict hub from boarding.board;
 controls:=jsonb_build_object('coord',boarding.meta(t,m=host),'channel',cfg.switch_channel,'until',cutoff,
   'gps',jsonb_build_object('on',g.enabled and g.available and is_trip and t<g.closes,'changed',g.changed_at),
   'room',jsonb_build_object('on',c.enabled and c.available and t>=c.opens and t<c.closes,'changed',c.changed_at));
 step:=case when is_trip then cfg.trip_stage else cfg.trial_stage end;
 if op='coord' then return boarding.coordinate(m,m=host,step,t,data); end if;
 if op in ('status','login') then
   return jsonb_build_object('phase','in','member',m,'host',m=host,'stage',step,'expires',b.expires,'controls',case when is_trip then controls end);
 end if;
 select * into c from whisper.windows where enabled and t>=opens and t<closes;
 select * into g from convoy.events where enabled and t>=opens and t<closes;
 if op in ('fleet','chat') then
   if a is null or (data?'member' and data->>'member' is distinct from m::text) then return '{"error":"denied"}'; end if;
   data:=(data-'what')||jsonb_build_object('member',m);
   if op='chat' and a not in ('clock','read','watch','post','react','vote','leave')
     or op='fleet' and a not in ('read','start','stop','fix','report') then return '{"error":"denied"}'; end if;
   if op='chat' and not c.available or op='fleet' and not g.available then
     return jsonb_build_object('error','closed','now',t,'phase','closed');
   end if;
   -- A delayed consent from before a pause must not restore a GPS lease.
   if op='fleet' and a='start' and g.slug='trip' and data->'revision' is distinct from to_jsonb(g.changed_at)
     then return '{"error":"lost"}'; end if;
   if op='chat' and a='clock' then return whisper.dispatch(token,a,data); end if;
   if op='chat' and (c.scope is null or c.scope is distinct from data->>'scope')
     or op='fleet' and (g.slug is null or (a<>'read' and g.slug is distinct from data->>'scope'))
     then return '{"error":"closed"}'; end if;
   if op='fleet' or c.scope='trip' then
     if g.slug is null then return '{"error":"closed"}'; end if;
     insert into convoy.devices(scope,digest,member,access_level,stage)
       values(g.slug,h,m,'share',step) on conflict(scope,digest) do nothing;
   else
     insert into whisper.trial(digest,member,stage,requested,level)
       values(h,m,step,t,'view') on conflict(digest) do nothing;
   end if;
   if op='fleet' then
     -- Keep old clients signed in, but require fresh day/epoch for any
     -- upload. A stale tab can always stop its own lease, never a new one.
     if a in ('start','fix','report') and
       (data->>'epoch' is distinct from hub.epoch::text or data->>'consentDay' is distinct from hub.day_at::text
        or data->>'from' is distinct from step::text) then return '{"error":"refresh"}'; end if;
     -- A stop in flight over a same-car phase transition still owns its tab.
     if a='stop' and exists(select from convoy.devices x join convoy.roster rr using(member)
       where x.scope='trip' and x.digest=h and x.tab::text=data->>'tab' and rr.cars[step+1]=data->>'car')
       then data:=jsonb_set(data,'{from}',to_jsonb(step)); end if;
     if a='report' then
       if data->>'round' is distinct from hub.round_id::text then return '{"error":"refresh"}'; end if;
       if hub.round_id is not null then
         select * into progress_row from boarding.stops where vehicle=data->>'car';
         if not found or progress_row.progress in ('early','skip','arrived','home')
           or data->>'revisionStop' is distinct from progress_row.revision::text then return '{"error":"refresh"}'; end if;
       end if;
     end if;
     result:=convoy.dispatch(token,a,data);
     if result->>'phase'='open' then
       if a='report' and hub.round_id is not null then
         perform boarding.progress(data->>'car',data->>'state',false,t);
       end if;
       result:=result||jsonb_build_object('coord',boarding.meta(t,m=host));
     end if;
     if result->>'phase'='open' then return result||jsonb_build_object('revision',g.changed_at); end if;
     return result;
   end if;
   result:=whisper.dispatch(token,a,data);
   if a='read' and result->>'phase'='open' then
     return result||jsonb_build_object('onlineIds',coalesce((select jsonb_agg(x.member)
       from whisper.seats x join boarding.bindings y using(member)
       where x.scope=c.scope and x.seen>clock_timestamp()-interval '32 seconds' and y.expires>t),'[]'::jsonb));
   end if;
   return result;
 end if;
if op<>'manage' or m<>host then return '{"error":"denied"}'; end if;
 bucket_id:=whisper.slot();
 if a in ('approve','reject') then
   select * into r from boarding.requests where tag::text=data->>'tag' and replacing and expires>t;
   if not found then return '{"error":"stale"}'; end if;
   if a='reject' then delete from boarding.requests where tag=r.tag;
   else
     if exists(select from boarding.bindings where member=r.member)<>r.replacing
       or exists(select from boarding.bindings where device_hash=r.device_hash)
       then return '{"error":"stale"}'; end if;
     perform boarding.detach(r.member);
     delete from boarding.tickets where device_hash in (r.device_hash,(select device_hash from boarding.bindings where member=r.member));
     insert into boarding.bindings(member,device_hash,session_hash,expires)
       values(r.member,r.device_hash,r.session_hash,cutoff) on conflict(member)
       do update set device_hash=excluded.device_hash,session_hash=excluded.session_hash,expires=excluded.expires,seen=null;
     delete from boarding.requests where member=r.member;
     if r.member=host then return '{"error":"revoked"}'; end if;
   end if;
 elsif a='unbind' then
   select member into wanted from boarding.bindings where member::text=data->>'target' and member<>host;
   if not found then return '{"error":"stale"}'; end if;
   perform boarding.detach(wanted);
   delete from boarding.tickets where device_hash=(select device_hash from boarding.bindings where member=wanted);
   -- Keep the member reserved after a reset. Only an approved replacement
   -- may attach a new device. Keep this reservation after interaction access expires.
   update boarding.bindings set device_hash=null where member=wanted;
   delete from boarding.requests where member=wanted;
 elsif a in ('remove','clear') then
   if not c.available or c.scope is null or data->>'bucket' is distinct from bucket_id::text then return '{"error":"stale"}'; end if;
   delete from whisper.posts where scope=c.scope and bucket=bucket_id and (a='clear' or id::text=data->>'id');
   perform set_config('whisper.scope',c.scope,true); perform whisper.signal();
 elsif a in ('gps','room') and jsonb_typeof(data->'on')='boolean' then
   -- Compare the revision shown in the host's panel under the same lock as
   -- session validation. A stale tab cannot undo a newer decision.
   if not is_trip then return '{"error":"stale"}'; end if;
   if a='gps' then
     update convoy.events set available=(data->>'on')::boolean, changed_at=t, topic=gen_random_uuid()
       where slug='trip' and enabled and t<closes and data->'revision'=to_jsonb(changed_at)
       and available<>(data->>'on')::boolean;
     if not found then return '{"error":"stale"}'; end if;
     if not (data->>'on')::boolean then
       -- Projections are also used for chat identity. Keep them, drop only GPS.
       update convoy.devices set tab=null,suspect=false,lat=null,lng=null,accuracy=null,
         fixed_at=null,last_sent=null where scope='trip';
       update convoy.cars set leader=null,last_seen=null,stopped=true where scope='trip';
     end if;
   else
     update whisper.windows set available=(data->>'on')::boolean, changed_at=t, channel=gen_random_uuid()
       where scope='trip' and enabled and t<closes and data->'revision'=to_jsonb(changed_at)
       and available<>(data->>'on')::boolean;
     if not found then return '{"error":"stale"}'; end if;
     if not (data->>'on')::boolean then delete from whisper.seats where scope='trip'; end if;
   end if;
   -- No content or state in broadcasts. Connected clients re-check the gate.
   begin perform realtime.send('{}'::jsonb,'refresh',cfg.switch_channel::text,false);
   exception when others then null; end;
   begin perform realtime.send('{}'::jsonb,'refresh',
     case when a='gps' then g.topic::text else c.channel::text end,false);
   exception when others then null; end;
   controls:=jsonb_set(controls,array[a],jsonb_build_object('on',data->'on','changed',t));
 elsif a='stage' and data->>'stage' in ('0','1','2') then
   if data->>'epoch' is distinct from hub.epoch::text or not is_trip then return '{"error":"stale"}'; end if;
   step:=(data->>'stage')::int;
   if step=cfg.trip_stage then return '{"error":"stale"}'; end if;
   s:='trip';
   -- No coordinates cross vehicle boundaries. All healthy same-car leases
   -- (including backups) stay in place. Midnight and pause revoke independently.
   update convoy.devices x set tab=null,suspect=false,lat=null,lng=null,accuracy=null,fixed_at=null,last_sent=null
     from convoy.roster roster_row where x.scope=s and x.member=roster_row.member and
       (not coalesce(g.available,false) or roster_row.cars[x.stage+1]<>roster_row.cars[step+1]
        or not exists(select from boarding.bindings y where y.member=x.member and y.session_hash=x.digest and y.expires>t));
   update convoy.devices set stage=step where scope=s and stage<>step;
   update boarding.settings set trip_stage=step;
   update boarding.board set epoch=epoch+1,postponed=null;
   perform boarding.bump();
   controls:=jsonb_set(controls,'{coord}',boarding.meta(t,true));
   if g.available then
     perform set_config('convoy.scope',s,true);
     perform convoy.elect(s,t);
     begin perform convoy.signal(); exception when others then null; end;
   end if;
   if c.available then perform set_config('whisper.scope',c.scope,true); perform whisper.signal(); end if;
 elsif a is distinct from 'read' then return '{"error":"denied"}';
 end if;
 select * into c from whisper.windows where enabled and available and t>=opens and t<closes;
 result:=jsonb_build_object('phase','admin','now',t,'until',least(c.closes,to_timestamp((bucket_id+1)*600)),'stage',step,'trip',is_trip,'bucket',bucket_id,'room',c.scope,
   'roster',(select jsonb_agg(jsonb_build_object('id',z.member,'bound',y.device_hash is not null,
      'online',coalesce(y.seen>t-interval '45 seconds',false))) from convoy.roster z left join boarding.bindings y using(member)),
   'pending',(select coalesce(jsonb_agg(jsonb_build_object('id',x.member,'tag',x.tag,'replace',x.replacing)
      order by x.expires),'[]'::jsonb) from boarding.requests x where x.replacing and x.expires>t),
   'controls',case when is_trip then controls end,
   -- Old admin tabs render disabled controls until the new shell loads.
   'gpsTest',jsonb_build_array(false,false,cutoff),'chatTest',jsonb_build_array(false,false,cutoff),
   'posts',(select coalesce(jsonb_agg(jsonb_build_array(id,member,kind,body) order by sent desc),'[]'::jsonb)
      from whisper.posts where scope=c.scope and bucket=bucket_id));
 if whisper.slot()<>bucket_id or c.closes<=clock_timestamp() then return '{"error":"stale"}'; end if;
 return result;
exception when unique_violation then return '{"error":"stale"}';
end $$;

-- Expire interactive sessions without resetting the host or the device reservations.
create or replace function boarding.cleanup() returns void language plpgsql set search_path='' as $$
declare t timestamptz; m bigint;
begin
 perform pg_advisory_xact_lock(hashtext('boarding'),323);
 t:=clock_timestamp();
 delete from boarding.tickets where expires<=t;
 delete from boarding.requests where expires<=t;
 delete from boarding.attempts where until_at<=t;
 for m in select member from boarding.bindings where expires<=t loop perform boarding.detach(m); end loop;
 if t>='2026-12-26 23:59+08' then
   delete from boarding.notices;
   delete from boarding.stops;
   delete from boarding.board;
   delete from boarding.requests;
   delete from boarding.tickets; delete from boarding.attempts;
   perform cron.unschedule('boarding-cleanup') where exists(select from cron.job where jobname='boarding-cleanup');
 else perform boarding.due(t);
 end if;
end $$;

do $verify$ begin
 if (select fingerprint from pg_temp.trip326_guard) is distinct from
    (select fingerprint from pg_temp.trip326_integrity) then
   raise exception 'Unexpected change to active trip data. Rolling back.';
 end if;
end $verify$;
drop view pg_temp.trip326_integrity;
