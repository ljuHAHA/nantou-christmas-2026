-- v3.22. Run once on the handbook project. No changes to convoy or its schedule.
create schema whisper;
revoke all on schema whisper from public, anon, authenticated;
grant usage on schema whisper to trip_dispatch, anon;

create table whisper.windows (
  scope text primary key check (scope in ('trial','trip')),
  opens timestamptz not null, closes timestamptz not null check (closes > opens),
  enabled boolean not null, activation text, channel uuid not null default gen_random_uuid()
);
insert into whisper.windows(scope,opens,closes,enabled) values
 ('trial','2026-12-23 00:00+08','2026-12-24 23:00+08',false),
 ('trip','2026-12-25 07:00+08','2026-12-26 23:59+08',true);
create table whisper.trial (
  digest text primary key, tag uuid unique not null default gen_random_uuid(),
  member bigint not null references convoy.roster, stage int not null default 0 check(stage between 0 and 2),
  requested timestamptz not null, level text not null check(level in ('host','pending','view'))
);
create table whisper.posts (
  scope text not null, bucket bigint not null, id uuid not null, member bigint not null,
  stage int not null, vehicle text not null, sent timestamptz not null,
  kind text not null check(kind in ('say','quick','sticker','topic','poll')),
  body text not null check(char_length(body) between 1 and 200),
  primary key(scope,bucket,id)
);
create unique index one_poll on whisper.posts(scope,bucket) where kind='poll';
create table whisper.choices (
  scope text not null, bucket bigint not null, id uuid not null, member bigint not null,
  slot int not null check(slot between 0 and 6), value int not null,
  primary key(scope,bucket,id,member,slot),
  foreign key(scope,bucket,id) references whisper.posts on delete cascade
);
-- Short leases, not a visit log. Throttles apply across devices for the same member.
create table whisper.seats (
  scope text not null, member bigint not null, seen timestamptz, last_action timestamptz,
  primary key(scope,member)
);
alter table whisper.windows enable row level security;
alter table whisper.trial enable row level security;
alter table whisper.posts enable row level security;
alter table whisper.choices enable row level security;
alter table whisper.seats enable row level security;
revoke all on all tables in schema whisper from public,anon,authenticated;
grant select,update(activation) on whisper.windows to trip_dispatch;
grant select,insert,update,delete on whisper.trial,whisper.seats,whisper.choices to trip_dispatch;
grant select,insert on whisper.posts to trip_dispatch;

create function whisper.slot() returns bigint language sql volatile set search_path='' as $$
  select floor(extract(epoch from clock_timestamp()) / 600)::bigint
$$;
create policy allowed on whisper.windows to trip_dispatch using (
 enabled and clock_timestamp()>=opens and clock_timestamp()<closes
 and (scope='trial' or exists(select from convoy.events where slug='trip'))
);
create policy test_devices on whisper.trial to trip_dispatch using (
 current_setting('whisper.scope',true)='trial' and exists(select from whisper.windows where scope='trial')
);
create policy present on whisper.seats to trip_dispatch using (
 scope=current_setting('whisper.scope',true) and exists(select from whisper.windows w where w.scope=seats.scope)
);
create policy current_only on whisper.posts to trip_dispatch using (
 scope=current_setting('whisper.scope',true) and bucket=(select whisper.slot())
 and exists(select from whisper.windows w where w.scope=posts.scope)
);
create policy current_only on whisper.choices to trip_dispatch using (
 scope=current_setting('whisper.scope',true) and bucket=(select whisper.slot())
 and exists(select from whisper.windows w where w.scope=choices.scope)
);

-- No text, names, votes, credentials or coordinates ever enter a broadcast.
create function whisper.signal() returns void language plpgsql security definer set search_path='' as $$
declare ch uuid;
begin
 select channel into ch from whisper.windows where scope=current_setting('whisper.scope',true)
   and enabled and clock_timestamp()>=opens and clock_timestamp()<closes;
 if ch is not null then perform realtime.send('{}'::jsonb,'refresh',ch::text,false); end if;
exception when others then null; -- polling takes over
end $$;

create function whisper.dispatch(device text, op text, data jsonb) returns jsonb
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
 if w.scope='trip' and ((step=2) is distinct from (t>='2026-12-26 00:00+08'::timestamptz)) then
   return jsonb_build_object('phase','confirm','now',t,'scope',w.scope,'closes',w.closes);
 end if;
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
       or body_!~'[^[:space:]]' or char_length(body_)>200 or body_~'[[:cntrl:]]'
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
 with grouped as (
   select id,slot,value,count(*) as qty,bool_or(member=m) as mine from whisper.choices group by id,slot,value
 ), totals as (
   select id,jsonb_agg(jsonb_build_array(slot,value,qty,mine) order by slot,value) as tally from grouped group by id
 )
 select jsonb_agg(jsonb_build_array(p.id,p.member,p.stage,p.vehicle,p.sent,p.kind,p.body,
    coalesce(tally,'[]'::jsonb)) order by p.sent,p.id) into list from whisper.posts p left join totals using(id);
 if b<>whisper.slot() or clock_timestamp()>=w.closes then return '{"error":"expired"}'; end if;
 return resp||jsonb_build_object('online',online_,'posts',coalesce(list,'[]'::jsonb));
exception when check_violation or insufficient_privilege or invalid_text_representation or numeric_value_out_of_range then
 return '{"error":"invalid"}';
end $$;
-- Cleanup does not depend on an open browser. Disable also supports early stop.
create function whisper.close_room() returns trigger language plpgsql set search_path='' as $$
begin
 perform pg_advisory_xact_lock(hashtext('whisper'),hashtext(old.scope));
 delete from whisper.posts where scope=old.scope;
 delete from whisper.seats where scope=old.scope;
 if old.scope='trial' then delete from whisper.trial; end if;
 new.activation:=null; new.channel:=gen_random_uuid();
 begin perform realtime.send('{}'::jsonb,'refresh',old.channel::text,false);
 exception when others then null; end;
 return new;
end $$;
create trigger close_room before update of enabled on whisper.windows for each row
 when(old.enabled and not new.enabled) execute function whisper.close_room();

create function whisper.cleanup() returns void language plpgsql set search_path='' as $$
begin
 update whisper.windows set enabled=false where enabled and (clock_timestamp()>=closes
   or (scope='trip' and not exists(select from convoy.events where slug='trip' and enabled)));
 delete from whisper.posts p where p.bucket<whisper.slot()
   or not exists(select from whisper.windows w where w.scope=p.scope and w.enabled and w.closes>clock_timestamp());
 delete from whisper.seats where greatest(seen,last_action)<clock_timestamp()-interval '1 minute'
   or (seen is null and last_action is null);
 delete from whisper.trial where level='pending' and requested<=clock_timestamp()-interval '10 minutes';
 if not exists(select from whisper.windows where closes>clock_timestamp()) then
   perform cron.unschedule('whisper-cleanup') where exists(select from cron.job where jobname='whisper-cleanup');
 end if;
end $$;
revoke all on all functions in schema whisper from public,anon,authenticated;
grant create on schema whisper to trip_dispatch;
alter function whisper.dispatch(text,text,jsonb) owner to trip_dispatch;
revoke create on schema whisper from trip_dispatch;
grant execute on function whisper.slot(),whisper.signal() to trip_dispatch;
grant execute on function whisper.dispatch(text,text,jsonb) to anon;
create function public.trip_chat(device text,op text,data jsonb) returns jsonb
 language sql volatile security invoker set search_path='' as $$ select whisper.dispatch(device,op,data) $$;
revoke all on function public.trip_chat(text,text,jsonb) from public,authenticated;
grant execute on function public.trip_chat(text,text,jsonb) to anon;
select cron.schedule('whisper-cleanup','* * * * *','select whisper.cleanup()');
notify pgrst, 'reload schema';
