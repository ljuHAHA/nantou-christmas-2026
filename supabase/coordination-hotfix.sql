-- v3.26.1. Apply once, in one transaction. Keep safeupdate enabled.
-- Serialize with the same gate that handles live sign-ins and coordination.
select pg_advisory_xact_lock(hashtext('boarding'),323);

-- Two latest operation receipts, not a history. A missing receipt is valid
-- for 3.26 clients, which still use the catalog and previous round guards.
alter table boarding.board add column last_save uuid, add column last_goal uuid;

-- Patch only the reviewed fragments. Preserve function owners, grants,
-- security context and the rest of the existing session dispatcher.
do $hotfix$
declare
 f regprocedure;
 src text;
 patch record;
begin
 for patch in select * from (values
 ('boarding.bump()', 'af88e65f9ae261040399f77b8644b3e6',
    array['update boarding.board set version=version+1;'],
    array['update boarding.board set version=version+1 where singleton;']),
 ('boarding.progress(text,text,boolean,timestamptz)', 'c0f6f145de41c0c3215c8b0d64ea69f1',
    array['else array_remove(early,car_id) end;'],
    array['else array_remove(early,car_id) end where singleton;']),
 ('boarding.dispatch(text,text,text,jsonb)', 'f35e8ad4a0f0d6c9b8e940d86600bef8',
    array['update boarding.settings set trip_stage=step;',
          'update boarding.board set epoch=epoch+1,postponed=null;'],
    array['update boarding.settings set trip_stage=step where singleton;',
          'update boarding.board set epoch=epoch+1,postponed=null where singleton;']),
 ('boarding.coordinate(bigint,boolean,integer,timestamptz,jsonb)', '9fa42f16b1cb39a931af86481c3f2068',
    array[
      $old$ if a in ('view','ack') then$old$,
      $old$update boarding.board set catalog=catalog+1;$old$,
      $old$update boarding.board set postponed=t+interval '10 minutes';$old$,
      $old$update boarding.board set round_id=gen_random_uuid(),destination=dest;
   delete from boarding.stops;$old$,
      $old$'catalog',hub.catalog,'destination',hub.destination$old$
    ],
    array[
      $new$ -- The host check above must precede the duplicate receipt check.
 if (a='save' and hub.last_save::text=data->>'submission')
    or (a='destination' and hub.last_goal::text=data->>'submission') then
   return '{"ok":true,"duplicate":true}';
 end if;
 if a in ('view','ack') then$new$,
      $new$update boarding.board set catalog=catalog+1,
     last_save=case when a='save' then (data->>'submission')::uuid else last_save end
     where singleton;$new$,
      $new$update boarding.board set postponed=t+interval '10 minutes' where singleton;$new$,
      $new$update boarding.board set round_id=gen_random_uuid(),destination=dest,
     last_goal=(data->>'submission')::uuid where singleton;
   delete from boarding.stops where vehicle in (select car from convoy.cars where scope='trip');$new$,
      $new$'catalog',hub.catalog,'lastSave',case when admin then hub.last_save end,
    'lastGoal',case when admin then hub.last_goal end,'destination',hub.destination$new$
    ])
 ) as fixes(signature,expected,original,replacement)
 loop
   f:=patch.signature::regprocedure;
   select pg_get_functiondef(oid) into strict src from pg_proc where oid=f and md5(prosrc)=patch.expected;
   for i in 1..cardinality(patch.original) loop
     if cardinality(string_to_array(src,patch.original[i]))<>2 then
       raise exception 'Recheck deployed function % fragment %', f, i;
     end if;
     src:=replace(src,patch.original[i],patch.replacement[i]);
   end loop;
   execute src;
 end loop;
end $hotfix$;
