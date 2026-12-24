-- Local, empty 3.26.1 integration fixture only. Load pg-safeupdate in this
-- psql session first (as PostgREST does). No credentials or sign-ins.
begin;
do $verify$
declare
 original boarding.board; st int; before_state text; receipt jsonb; probe jsonb;
 op1 uuid:=gen_random_uuid(); op2 uuid:=gen_random_uuid(); payload jsonb; goal jsonb; who bigint; fixture_time constant timestamptz:='2026-12-25 08:00:00+08';
begin
 if current_database() not like 'test3261_%' or current_setting('safeupdate.enabled',true) is distinct from 'on'
 then raise exception 'Requires a test3261_ database with safeupdate loaded'; end if;
 perform pg_advisory_xact_lock(hashtext('boarding'),323);
 select * into strict original from boarding.board where singleton;
 select trip_stage into strict st from boarding.settings where singleton;
 if st<>0 or original.round_id is not null or exists(select from boarding.stops) or exists(select from boarding.notices)
   or exists(select from convoy.cars where scope='trip' and reported_at is not null)
 then raise exception 'Live data present, skip empty-board smoke'; end if;
 select md5(jsonb_agg(t order by t.car)::text) into before_state from convoy.cars t where scope='trip';
 -- All DML, including Realtime inserts, is inside a deliberately aborted subtransaction.
 begin
   payload:=jsonb_build_object('what','save','catalog',original.catalog,'epoch',original.epoch,
       'submission',op1,'target','pine','title','Rollback fixture','body','Transient','kind',0,'ask',true,
       'starts',null,'expires','2026-12-26T23:59:00+08:00');
   goal:=jsonb_build_object('what','destination','round',original.round_id,'epoch',original.epoch,
       'submission',op2,'destination','douliu','cars',jsonb_build_array('loan','snow'));
   if boarding.coordinate(0,false,st,fixture_time,payload)->>'error' is distinct from 'denied' then raise exception 'access';end if;
   if boarding.coordinate(0,true,st,fixture_time,payload)->>'ok' is distinct from 'true' then raise exception 'save';end if;
   if boarding.coordinate(0,true,st,fixture_time,goal)->>'ok' is distinct from 'true' then raise exception 'goal';end if;
   if boarding.coordinate(0,true,st,fixture_time,payload)->>'duplicate' is distinct from 'true' or
      boarding.coordinate(0,true,st,fixture_time,goal)->>'duplicate' is distinct from 'true' then raise exception 'duplicate';end if;
   probe:=boarding.coordinate(0,true,st,fixture_time,'{"what":"read"}');
   if (probe->>'lastGoal')::uuid is distinct from op2 or (probe->>'lastSave')::uuid is distinct from op1
     or jsonb_array_length(probe->'notices')<>1 or jsonb_array_length(probe#>'{notices,0,audience}')<>4
     or (select count(*) from boarding.stops where progress='waiting')<>2 then raise exception 'round or recipient count';end if;
   if boarding.coordinate(0,true,st,fixture_time,payload-'submission')->>'error' is distinct from 'stale'
     then raise exception 'old catalog'; end if;
   if boarding.coordinate(0,true,st,fixture_time,goal-'submission')->>'error' is distinct from 'stale'
     then raise exception 'old round'; end if;
   select member into strict who from convoy.roster where cars[st+1]='loan' order by member limit 1;
   probe:=boarding.coordinate(who,false,st,fixture_time,'{"what":"read"}');
   if probe->>'lastSave' is not null or probe->>'lastGoal' is not null then raise exception 'private receipts';end if;
   receipt:=jsonb_build_object('what','arrive','car','loan','epoch',original.epoch,'round',probe#>>'{meta,round}',
     'revision',(select revision from boarding.stops where vehicle='loan'));
   probe:=boarding.coordinate(who,false,st,fixture_time,receipt);
   if probe->>'ok' is distinct from 'true' then raise exception 'arrival %',probe->>'error'; end if;
   probe:=boarding.coordinate(who,false,st,fixture_time,receipt);
   if probe->>'ok' is distinct from 'true' then raise exception 'repeat arrival'; end if;
   if (select count(*) from boarding.stops where progress='arrived')<>1 then raise exception 'arrival count';end if;
   raise exception using errcode='Z0326',message='intentionally roll back test';
 exception when sqlstate 'Z0326' then null;
 end;
 if (select b from boarding.board b where singleton) is distinct from original
   or exists(select from boarding.notices) or exists(select from boarding.receipts) or exists(select from boarding.stops)
   or before_state is distinct from (select md5(jsonb_agg(t order by t.car)::text) from convoy.cars t where scope='trip')
 then raise exception 'State mismatch'; end if;
end $verify$;
select 'rollback verified' result, (select count(*) from boarding.notices) notices, (select count(*) from boarding.stops) stops;

rollback;
