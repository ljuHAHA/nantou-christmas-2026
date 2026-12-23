-- v3.23, once, after convoy and whisper. Substitute independently salted bcrypt
-- verifiers privately at install time. Never put the configured SQL into Git.
create schema boarding;
revoke all on schema boarding from public,anon,authenticated;
create table boarding.settings (
 singleton boolean primary key default true check(singleton),
 common_hash text not null check(common_hash like '$2a$%'),
 host_hash text check(host_hash like '$2a$%'),
 trial_stage int not null default 0 check(trial_stage between 0 and 2),
 trip_stage int not null default 0 check(trip_stage between 0 and 2)
);
insert into boarding.settings(common_hash,host_hash) values('__COMMON_BCRYPT__','__HOST_BCRYPT__');
create table boarding.bindings (
 member bigint primary key references convoy.roster,
 device_hash text unique not null, session_hash text unique, expires timestamptz, seen timestamptz
);
create table boarding.tickets (
 device_hash text primary key, session_hash text unique not null, expires timestamptz not null
);
create table boarding.requests (
 tag uuid primary key default gen_random_uuid(), member bigint not null references convoy.roster,
 device_hash text unique not null, session_hash text unique not null, replacing boolean not null,
 expires timestamptz not null
);
create table boarding.attempts (
 k text primary key, failures int not null, until_at timestamptz not null
);
alter table boarding.settings enable row level security;
alter table boarding.bindings enable row level security;
alter table boarding.requests enable row level security;
alter table boarding.tickets enable row level security;
alter table boarding.attempts enable row level security;
revoke all on all tables in schema boarding from public,anon,authenticated;

-- Carry forward only the already verified organizer device. No legacy secret
-- confers a session. The migration aborts if the trusted anchor is absent.
lock table whisper.trial,convoy.devices in share row exclusive mode;
insert into boarding.bindings(member,device_hash)
 select member,digest from whisper.trial where level='host' and member=658652;
do $$ begin
 if (select count(*) from boarding.bindings)<>1 or (select count(*) from convoy.roster)<>20
   or exists(select from convoy.devices) then raise exception 'check roster and active devices'; end if;
end $$;
update convoy.events set host_digest=null, closes=least(closes,'2026-12-26 23:59+08');
update whisper.windows set activation=null;
-- Invalidate legacy entry points even from cached clients.
revoke execute on function public.trip_fleet(text,text,jsonb),public.trip_chat(text,text,jsonb),
 convoy.dispatch(text,text,jsonb),whisper.dispatch(text,text,jsonb) from public,anon,authenticated;
do $$ declare f regprocedure; begin
 for f in select oid::regprocedure from pg_proc where pronamespace='public'::regnamespace and proname='trip_sync' loop
   execute format('revoke execute on function %s from public,anon,authenticated',f);
 end loop;
end $$;

create function boarding.detach(m bigint) returns void language plpgsql set search_path='' as $$
declare s text;
begin
 delete from whisper.seats where member=m;
 delete from whisper.trial where member=m and level<>'host';
 for s in delete from convoy.devices where member=m returning scope loop
   perform set_config('convoy.scope',s,true);
   perform convoy.elect(s,clock_timestamp());
   begin perform convoy.signal(); exception when others then null; end;
 end loop;
 update boarding.bindings set session_hash=null,expires=null,seen=null where member=m;
end $$;

create function boarding.cleanup() returns void language plpgsql set search_path='' as $$
declare t timestamptz; m bigint;
begin
 perform pg_advisory_xact_lock(hashtext('boarding'),323);
 t:=clock_timestamp();
 delete from boarding.tickets where expires<=t;
 delete from boarding.requests where expires<=t;
 delete from boarding.attempts where until_at<=t;
 for m in select member from boarding.bindings where expires<=t loop perform boarding.detach(m); end loop;
 if t>='2026-12-26 23:59+08' then
   delete from boarding.requests; delete from boarding.bindings;
   delete from boarding.tickets; delete from boarding.attempts; update boarding.settings set host_hash=null,trial_stage=0,trip_stage=0;
   perform cron.unschedule('boarding-cleanup') where exists(select from cron.job where jobname='boarding-cleanup');
 end if;
end $$;

create function boarding.dispatch(device text,token text,op text,data jsonb) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare
 host constant bigint:=658652; cutoff constant timestamptz:='2026-12-26 23:59+08';
 t timestamptz; d text; h text; m bigint; wanted bigint; b boarding.bindings; r boarding.requests;
 cfg boarding.settings; c whisper.windows; g convoy.events; a text:=data->>'what';
 guard text; pass text; result jsonb; step int; is_trip boolean; s text; bucket_id bigint;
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
     if jsonb_typeof(data->'pin') is distinct from 'string' or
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
     insert into boarding.tickets values(d,h,t+interval '10 minutes');
     return '{"phase":"name"}';
   end if;
   delete from boarding.tickets where device_hash=d;
   delete from boarding.requests where device_hash=d;
   if b.member is null then
     if (select count(*) from boarding.requests where member=wanted and expires>t)>=5 then return '{"error":"limit"}'; end if;
     insert into boarding.requests(member,device_hash,session_hash,replacing,expires)
       values(wanted,d,h,exists(select from boarding.bindings where member=wanted),t+interval '10 minutes')
       returning * into r;
     return jsonb_build_object('phase','pending','member',r.member,'tag',r.tag,'replace',r.replacing);
   end if;
   perform boarding.detach(b.member);
   update boarding.bindings set session_hash=h,expires=cutoff where member=b.member returning * into b;
 end if;
 if b.session_hash is distinct from h or b.expires<=t then
   select * into r from boarding.requests where device_hash=d and session_hash=h and expires>t;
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
 is_trip:=t>='2026-12-25 07:00+08';
 step:=case when is_trip then cfg.trip_stage else cfg.trial_stage end;
 if op in ('status','login') then
   return jsonb_build_object('phase','in','member',m,'host',m=host,'stage',step,'expires',b.expires);
 end if;
 select * into c from whisper.windows where enabled and t>=opens and t<closes;
 select * into g from convoy.events where enabled and t>=opens and t<closes;
 if op in ('fleet','chat') then
   if a is null or (data?'member' and data->>'member' is distinct from m::text) then return '{"error":"denied"}'; end if;
   data:=(data-'what')||jsonb_build_object('member',m);
   if op='chat' and a not in ('clock','read','watch','post','react','vote','leave')
     or op='fleet' and a not in ('read','start','stop','fix','report') then return '{"error":"denied"}'; end if;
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
   if op='fleet' then return convoy.dispatch(token,a,data); end if;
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
   select * into r from boarding.requests where tag::text=data->>'tag' and expires>t;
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
   delete from boarding.bindings where member=wanted;
   delete from boarding.requests where member=wanted;
 elsif a in ('remove','clear') then
   if c.scope is null or data->>'bucket' is distinct from bucket_id::text then return '{"error":"stale"}'; end if;
   delete from whisper.posts where scope=c.scope and bucket=bucket_id and (a='clear' or id::text=data->>'id');
   perform set_config('whisper.scope',c.scope,true); perform whisper.signal();
 elsif a in ('gps','room') and jsonb_typeof(data->'on')='boolean' then
   if a='gps' then
     update convoy.events set enabled=(data->>'on')::boolean where slug='test' and t>=opens and t<closes and enabled<>(data->>'on')::boolean;
   else
     update whisper.windows set enabled=(data->>'on')::boolean where scope='trial' and t>=opens and t<closes and enabled<>(data->>'on')::boolean;
   end if;
   if not found then return '{"error":"stale"}'; end if;
 elsif a='stage' and data->>'stage' in ('0','1','2') then
   step:=(data->>'stage')::int;
   if is_trip and (step=2)<>(t>='2026-12-26 00:00+08') then return '{"error":"day"}'; end if;
   if is_trip then update boarding.settings set trip_stage=step;
   else update boarding.settings set trial_stage=step; update whisper.trial set stage=step; end if;
   s:=case when is_trip then 'trip' else 'test' end;
   update convoy.devices set stage=step,tab=null,suspect=false,lat=null,lng=null,accuracy=null,fixed_at=null
     where scope=s and stage<>step;
   perform set_config('convoy.scope',s,true);
   perform convoy.elect(s,t);
   begin perform convoy.signal(); exception when others then null; end;
   perform set_config('whisper.scope',c.scope,true); perform whisper.signal();
 elsif a is distinct from 'read' then return '{"error":"denied"}';
 end if;
 select * into c from whisper.windows where enabled and t>=opens and t<closes;
 result:=jsonb_build_object('phase','admin','now',t,'until',least(c.closes,to_timestamp((bucket_id+1)*600)),'stage',step,'trip',is_trip,'bucket',bucket_id,'room',c.scope,
   'roster',(select jsonb_agg(jsonb_build_object('id',z.member,'bound',y.device_hash is not null,
      'online',coalesce(y.seen>t-interval '45 seconds',false))) from convoy.roster z left join boarding.bindings y using(member)),
   'pending',(select coalesce(jsonb_agg(jsonb_build_object('id',x.member,'tag',x.tag,'replace',x.replacing)
      order by x.expires),'[]'::jsonb) from boarding.requests x where x.expires>t),
   'gpsTest',(select jsonb_build_array(enabled,t>=opens and t<closes,closes) from convoy.events where slug='test'),
   'chatTest',(select jsonb_build_array(enabled,t>=opens and t<closes,closes) from whisper.windows where scope='trial'),
   'posts',(select coalesce(jsonb_agg(jsonb_build_array(id,member,kind,body) order by sent desc),'[]'::jsonb)
      from whisper.posts where scope=c.scope and bucket=bucket_id));
 if whisper.slot()<>bucket_id or c.closes<=clock_timestamp() then return '{"error":"stale"}'; end if;
 return result;
exception when unique_violation then return '{"error":"stale"}';
end $$;
revoke all on all functions in schema boarding from public,anon,authenticated;
grant usage on schema boarding to anon;
grant execute on function boarding.dispatch(text,text,text,jsonb) to anon;
create function public.trip_gate(device text,token text,op text,data jsonb) returns jsonb
language sql volatile security invoker set search_path='' as $$select boarding.dispatch(device,token,op,data)$$;
revoke all on function public.trip_gate(text,text,text,jsonb) from public,authenticated;
grant execute on function public.trip_gate(text,text,text,jsonb) to anon;
select cron.schedule('boarding-cleanup','* * * * *','select boarding.cleanup()');
notify pgrst,'reload schema';
