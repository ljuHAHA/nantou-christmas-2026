-- Run once, atomically, after Pages serves v3.25. Never replay to reset a switch.
do $$
declare t timestamptz; saved jsonb;
begin
 perform pg_advisory_xact_lock(hashtext('boarding'),323);
 -- Private, transaction-local comparison only. Nothing is exported or logged.
 select jsonb_build_array(
   (select jsonb_agg(b order by b.member) from boarding.bindings b),
   (select jsonb_agg(r order by r.tag) from boarding.requests r),
   (select jsonb_agg(k order by k.device_hash) from boarding.tickets k),
   (select to_jsonb(s) from boarding.settings s)
 ) into saved;
 t:=clock_timestamp();
 if (t at time zone 'Asia/Taipei')::date <> date '2026-12-24' then raise exception 'outside release day'; end if;
 if not exists(select from boarding.bindings where member=658652 and device_hash is not null)
   or (select count(*) from convoy.roster)<>20 then raise exception 'check existing bindings'; end if;
 update convoy.events set opens=t,changed_at=t where slug='trip' and enabled and available
   and opens>t and closes='2026-12-26 23:59+08';
 if not found then raise exception 'check GPS window'; end if;
 update whisper.windows set opens=t,changed_at=t where scope='trip' and enabled and available
   and opens>t and closes='2026-12-26 23:59+08';
 if not found then raise exception 'check chat window'; end if;
 -- Existing triggers only retire temporary test data. Session authority
 -- lives in boarding.bindings, including the host, not in the trial tables.
 update whisper.windows set enabled=false where scope='trial' and enabled;
 update convoy.events set enabled=false where slug='test' and enabled;
 if saved is distinct from jsonb_build_array(
   (select jsonb_agg(b order by b.member) from boarding.bindings b),
   (select jsonb_agg(r order by r.tag) from boarding.requests r),
   (select jsonb_agg(k order by k.device_hash) from boarding.tickets k),
   (select to_jsonb(s) from boarding.settings s)
 ) then raise exception 'Identity changed during cutover, rolling back'; end if;
end $$;
