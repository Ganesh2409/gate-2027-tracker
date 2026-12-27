-- Run once on an already installed tracker. Preserves function grants and stored data.
begin;
create or replace function public.g27_exchange(p_since bigint, p_expected bigint, p_changes jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  head bigint;
  n integer;
  writing boolean;
  delta jsonb;
begin
  head := tracker_private.lock_owner();
  if p_since is null or p_since < 0 or jsonb_typeof(p_changes) is distinct from 'array' then
    raise exception 'Invalid request';
  end if;
  n := jsonb_array_length(p_changes);
  writing := n > 0;
  if writing then
    if p_expected is distinct from head or p_since > head then
      return jsonb_build_object('conflict',true,'revision',head);
    end if;
    if exists (select 1 from jsonb_array_elements(p_changes) as t(pair)
        where jsonb_typeof(pair) <> 'array' or jsonb_array_length(pair) <> 2
        or jsonb_typeof(pair->0) is distinct from 'string'
        or jsonb_typeof(pair->1) is distinct from 'string'
        or left(pair->>0,5) <> '"g27_'
        or json_typeof((pair->>0)::json) <> 'string'
        or json_typeof((pair->>1)::json) <> 'string') then
      raise exception 'Invalid tracker entry';
    end if;
    if head > 0 then
      insert into tracker_private.history(revision,records)
        select head,jsonb_agg(jsonb_build_array(name,payload,version)) from tracker_private.records;
      delete from tracker_private.history where revision <= head - 5;
    end if;
    head := head + 1;
    insert into tracker_private.records as r(key_id,name,payload,version)
      select sha256(convert_to(pair->>0,'UTF8')),pair->>0,pair->>1,head
        from jsonb_array_elements(p_changes) as t(pair)
    on conflict(key_id) do update set payload=excluded.payload,version=excluded.version
      where r.name=excluded.name;
    if not found or (select count(*) from tracker_private.records where version=head) <> n then
      raise exception 'Duplicate or ambiguous key';
    end if;
    update tracker_private.owner set revision=head where singleton = true;
  end if;
  select coalesce(jsonb_agg(jsonb_build_array(name,payload,version)), '[]'::jsonb)
    into delta from tracker_private.records where version > p_since;
  return jsonb_build_object('revision',head,'records',delta);
end;
$$;
commit;
