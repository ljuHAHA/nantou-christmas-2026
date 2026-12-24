-- v3.25. Install in one transaction. No changes to any existing credential.
select pg_advisory_xact_lock(hashtext('boarding'),323);
-- Refuse to overwrite any changes made after the reviewed 3.24 release.
do $$ begin
 if (select md5(prosrc) from pg_proc where oid='boarding.dispatch(text,text,text,jsonb)'::regprocedure)
      is distinct from 'd3bf59e056ea61ca954a230164a84e4d'
 or (select md5(prosrc) from pg_proc where oid='whisper.dispatch(text,text,jsonb)'::regprocedure)
      is distinct from '7f85026df0fcaecb454d6ecc5bc41b54'
 or (select md5(prosrc) from pg_proc where oid='boarding.cleanup()'::regprocedure)
      is distinct from 'd3975fd6b4f78934c3ebf484146472ef'
 then raise exception 'Unexpected baseline, recheck migration'; end if;
end $$;
alter table boarding.settings add column switch_channel uuid not null default gen_random_uuid();
alter table convoy.events add column available boolean not null default true,
  add column changed_at timestamptz not null default clock_timestamp();
alter table whisper.windows add column available boolean not null default true,
  add column changed_at timestamptz not null default clock_timestamp();

-- Keep the original enabled/time and membership policies. A GPS pause must
-- still allow a session with no location to prove membership for chat.
create policy live_room on whisper.windows as restrictive for select to trip_dispatch using(available);
create policy live_cars on convoy.cars as restrictive to trip_dispatch using(
 exists(select from convoy.events e where e.slug=cars.scope and e.available)
);
create policy live_fixes on convoy.devices as restrictive to trip_dispatch using(
 (lat is null and lng is null and accuracy is null and fixed_at is null and tab is null)
 or exists(select from convoy.events e where e.slug=devices.scope and e.available)
);

create or replace function boarding.dispatch(device text,token text,op text,data jsonb) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare
 host constant bigint:=658652; cutoff constant timestamptz:='2026-12-26 23:59+08';
 t timestamptz; d text; h text; m bigint; wanted bigint; b boarding.bindings; r boarding.requests;
 cfg boarding.settings; c whisper.windows; g convoy.events; a text:=data->>'what';
 guard text; pass text; result jsonb; step int; is_trip boolean; s text; bucket_id bigint; controls jsonb;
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
 controls:=jsonb_build_object('channel',cfg.switch_channel,'until',cutoff,
   'gps',jsonb_build_object('on',g.enabled and g.available and is_trip and t<g.closes,'changed',g.changed_at),
   'room',jsonb_build_object('on',c.enabled and c.available and t>=c.opens and t<c.closes,'changed',c.changed_at));
 step:=case when is_trip then cfg.trip_stage else cfg.trial_stage end;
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
     result:=convoy.dispatch(token,a,data);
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
   step:=(data->>'stage')::int;
   if is_trip and (step=2)<>(t>='2026-12-26 00:00+08') then return '{"error":"day"}'; end if;
   if is_trip then update boarding.settings set trip_stage=step;
   else update boarding.settings set trial_stage=step; update whisper.trial set stage=step; end if;
   s:=case when is_trip then 'trip' else 'test' end;
   update convoy.devices set stage=step,tab=null,suspect=false,lat=null,lng=null,accuracy=null,fixed_at=null
     where scope=s and stage<>step;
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
   delete from boarding.requests;
   delete from boarding.tickets; delete from boarding.attempts;
   perform cron.unschedule('boarding-cleanup') where exists(select from cron.job where jobname='boarding-cleanup');
 end if;
end $$;

create or replace function whisper.dispatch(device text, op text, data jsonb) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare
 w whisper.windows; a whisper.trial; t timestamptz; b bigint; k text; m bigint; who bigint;
 cars text[]; step int; level_ text; tag_ uuid; last_ timestamptz;
 resp jsonb; list jsonb; existing whisper.posts; kind_ text; body_ text;
 post_id uuid; n int; changed boolean:=false; online_ int;
begin
 if coalesce(current_setting('request.method',true),'')<>'POST' or data is null
   or jsonb_typeof(data)<>'object' or octet_length(data::text)>2400 or op is null
 then return '{"error":"denied"}'; end if;
 t:=clock_timestamp();
 select * into w from whisper.windows;
 if not found then return jsonb_build_object('phase','closed','now',t); end if;
 if op='clock' then return jsonb_build_object('scope',w.scope,'now',t,'closes',w.closes); end if;
 if coalesce(device,'')!~'^[0-9a-f]{64}$' or coalesce(data->>'member','')!~'^[0-9]{1,10}$'
    or data->>'scope' is distinct from w.scope then return '{"error":"denied"}'; end if;
 k:=encode(sha256(convert_to(device,'UTF8')),'hex');
 m:=(data->>'member')::bigint;
 select r.cars into cars from convoy.roster r where r.member=m;
 if not found then return '{"error":"denied"}'; end if;
 perform set_config('whisper.scope',w.scope,true);
 if w.scope='trip' then
   perform set_config('convoy.scope','trip',true);
   perform pg_advisory_xact_lock_shared(hashtext('convoy'),hashtext('trip'));
   select d.member,d.stage,d.access_level,d.tag into who,step,level_,tag_
     from convoy.devices d where d.scope='trip' and d.digest=k;
   if not found or who<>m or level_ not in ('view','share','host')
     then return '{"error":"denied"}'; end if;
 else
   perform pg_advisory_xact_lock(hashtext('whisper'),hashtext('trial'));
   select * into w from whisper.windows where scope='trial';
   if not found then return '{"error":"closed"}'; end if;
   select * into a from whisper.trial where digest=k;
   if a.level='pending' and a.requested<=clock_timestamp()-interval '10 minutes' then
     delete from whisper.trial where digest=k; a:=null;
   end if;
   if a.member<>m then return '{"error":"mismatch"}'; end if;
   if op='logout' then
     delete from whisper.trial where digest=k;
     if a.level in ('host','view') then delete from whisper.seats where scope='trial' and member=m; end if;
     return '{"phase":"out"}';
   end if;
   if op='host' then
     if w.activation is null or encode(sha256(convert_to(coalesce(data->>'key',''),'UTF8')),'hex')<>w.activation
       then return '{"error":"bad_key"}'; end if;
     insert into whisper.trial(digest,member,level,requested) values(k,m,'host',clock_timestamp())
       on conflict(digest) do update set level='host' returning * into a;
   elsif op='apply' and a.tag is null then
     if (select count(*) from whisper.trial where member=m and level='pending')>=5
       then return '{"error":"limit"}'; end if;
     insert into whisper.trial(digest,member,level,requested) values(k,m,'pending',clock_timestamp()) returning * into a;
   end if;
   if a.tag is null or a.level='pending' then
     if op not in ('read','watch','apply') then return '{"error":"denied"}'; end if;
     return jsonb_build_object('phase',coalesce(a.level,'locked'),'tag',a.tag,'now',clock_timestamp(),
       'scope',w.scope,'closes',w.closes);
   end if;
   if op in ('approve','revoke') then
     if a.level<>'host' then return '{"error":"denied"}'; end if;
     if op='approve' then
       update whisper.trial set level='view' where tag::text=data->>'tag' and level='pending'
         and requested>clock_timestamp()-interval '10 minutes';
     else
       delete from whisper.trial where tag::text=data->>'tag' and level<>'host';
     end if;
     changed:=true;
   elsif op='stage' and data->>'stage' in ('0','1','2') then
     update whisper.trial set stage=(data->>'stage')::int where digest=k returning * into a;
   end if;
   step:=a.stage; level_:=a.level; tag_:=a.tag;
 end if;
 if op not in ('read','watch','post','react','vote','leave') and
    (w.scope<>'trial' or op not in ('approve','revoke','host','apply','stage')) then return '{"error":"denied"}'; end if;
 if op in ('post','react','vote') then
   perform pg_advisory_xact_lock(hashtext('whisper'),hashtext(w.scope||m::text));
 end if;
 t:=clock_timestamp(); b:=whisper.slot();
 if t>=w.closes then return '{"error":"closed"}'; end if;
 resp:=jsonb_build_object('now',t,'scope',w.scope,'closes',w.closes,'bucket',b,'member',m,
   'stage',step,'channel',w.channel,'phase','open','vehicle',cars[step+1]);
 if op='watch' then
   return resp||jsonb_build_object('unread',coalesce((select jsonb_agg(id) from whisper.posts where member<>m),'[]'::jsonb));
 end if;
 if op='leave' then
   update whisper.seats set seen=null where member=m and scope=w.scope;
   return '{"phase":"out"}';
 end if;
 -- Chat stays open across midnight using the last host-confirmed stage.
 -- The GPS dispatcher's independent day/vehicle checks remain in force.
 if op in ('post','react','vote') then
   if data->>'bucket' is distinct from b::text then return '{"error":"expired"}'; end if;
   if data->>'stage' is distinct from step::text then return '{"error":"moved"}'; end if;
   if coalesce(data->>'id','')!~'^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$' then return '{"error":"invalid"}'; end if;
   post_id:=(data->>'id')::uuid;
   select * into existing from whisper.posts where id=post_id;
   if op='post' and existing.member=m then return resp||'{"ack":true}'::jsonb; end if;
   select last_action into last_ from whisper.seats where member=m and scope=w.scope;
   if last_>t-interval '350 milliseconds' then return '{"error":"limit"}'; end if;
   if op='post' then
     kind_:=data->>'kind'; body_:=btrim(data->>'body');
     if coalesce(kind_,'') not in ('say','quick','sticker','topic','poll') or coalesce(jsonb_typeof(data->'body'),'')<>'string'
       or body_!~'[^[:space:]]' or char_length(body_)>200 or replace(body_,chr(10),'')~'[[:cntrl:]]'
       then return '{"error":"invalid"}'; end if;
     if kind_<>'say' and (body_!~'^[1-9][0-9]?$' or body_::int>case kind_
       when 'quick' then 44 when 'topic' then 15 when 'poll' then 5 else 16 end)
       then return '{"error":"invalid"}'; end if;
     if (select count(*) from whisper.posts where member=m and sent>t-interval '10 seconds')>=5
       or (select count(*) from whisper.posts where member=m)>=60 then return '{"error":"limit"}'; end if;
     insert into whisper.posts values(w.scope,b,post_id,m,step,cars[step+1],t,kind_,body_)
       on conflict do nothing;
     if not found then return '{"error":"exists"}'; end if;
   else
     if existing.id is null or coalesce(data->>'value','')!~'^[1-9][0-9]?$' then return '{"error":"invalid"}'; end if;
     n:=(data->>'value')::int;
     if op='react' then
       if n>6 then return '{"error":"invalid"}'; end if;
       if data->'on'='true'::jsonb then
         insert into whisper.choices values(w.scope,b,post_id,m,n,1) on conflict do nothing;
       else delete from whisper.choices where id=post_id and member=m and slot=n; end if;
     else
       if existing.kind<>'poll' or n>(case when existing.body='2' then 20 else 5 end)
         then return '{"error":"invalid"}'; end if;
       insert into whisper.choices values(w.scope,b,post_id,m,0,n)
         on conflict(scope,bucket,id,member,slot) do update set value=excluded.value;
     end if;
   end if;
   insert into whisper.seats values(w.scope,m,t,t) on conflict(scope,member)
     do update set last_action=t,seen=t;
   perform whisper.signal();
   return resp||'{"ack":true}'::jsonb;
 end if;
 if changed then perform whisper.signal(); end if;
 insert into whisper.seats values(w.scope,m,t,null) on conflict(scope,member)
   do update set seen=t where whisper.seats.seen is null or whisper.seats.seen<t-interval '8 seconds';
 select count(*) into online_ from whisper.seats where seen>t-interval '32 seconds';
 if w.scope='trial' and level_='host' then
   resp:=resp||jsonb_build_object('manage',coalesce((select jsonb_agg(jsonb_build_object(
    'member',q.member,'tag',q.tag,'level',q.level) order by q.requested)
    from whisper.trial q where q.level='view' or (q.level='pending' and q.requested>t-interval '10 minutes')),'[]'::jsonb));
 end if;
 -- The client can cache immutable messages for this bucket. Send only IDs
 -- and current tallies for retained rows. Omitted IDs are deleted messages.
 with checkpoint as (
   select p.sent,p.id from whisper.posts p where p.id::text=data->>'through'
 ), grouped as (
   select id,slot,value,count(*) as qty,bool_or(member=m) as mine from whisper.choices group by id,slot,value
 ), totals as (
   select id,jsonb_agg(jsonb_build_array(slot,value,qty,mine) order by slot,value) as tally from grouped group by id
 )
 select jsonb_agg(case when (p.sent,p.id)<=(select sent,id from checkpoint)
    then jsonb_build_array(p.id,coalesce(tally,'[]'::jsonb))
    else jsonb_build_array(p.id,p.member,p.stage,p.vehicle,p.sent,p.kind,p.body,
      coalesce(tally,'[]'::jsonb)) end order by p.sent,p.id) into list from whisper.posts p left join totals using(id);
 if b<>whisper.slot() or clock_timestamp()>=w.closes then return '{"error":"expired"}'; end if;
 return resp||jsonb_build_object('online',online_,'posts',coalesce(list,'[]'::jsonb));
exception when check_violation or insufficient_privilege or invalid_text_representation or numeric_value_out_of_range then
 return '{"error":"invalid"}';
end $$;
