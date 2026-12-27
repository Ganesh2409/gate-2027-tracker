-- Run once in a dedicated project as the dashboard SQL owner.
-- Replace OWNER_UUID with the existing confirmed Auth user's UUID.
begin;
create schema tracker_private;
revoke all on schema tracker_private from public, anon, authenticated;
create table tracker_private.owner (
  singleton boolean primary key default true check (singleton),
  uid uuid not null references auth.users(id),
  revision bigint not null default 0,
  enabled boolean not null default true
);
insert into tracker_private.owner(uid) values ('OWNER_UUID'::uuid);

-- Both fields contain JSON-quoted JS strings, not parsed application JSON.
-- A fixed-size index also permits unusually long storage keys.
create table tracker_private.records (
  key_id bytea primary key,
  name text not null,
  payload text not null,
  version bigint not null
);
-- Five complete previous revisions. Insert and prune in the same transaction as CAS.
create table tracker_private.history (
  revision bigint primary key,
  archived_at timestamptz not null default now(),
  records jsonb not null
);
alter table tracker_private.history enable row level security;
alter table tracker_private.owner enable row level security;
alter table tracker_private.records enable row level security;
revoke all on all tables in schema tracker_private from public, anon, authenticated;

create function tracker_private.lock_owner() returns bigint
language plpgsql set search_path = '' as $$
declare head bigint;
begin
  select revision into head from tracker_private.owner
   where uid = auth.uid() and enabled
   and exists (select 1 from auth.sessions s where s.user_id = auth.uid()
      and s.id = (auth.jwt()->>'session_id')::uuid
      and (s.not_after is null or s.not_after > now()))
   for update;
  if not found then raise insufficient_privilege using message = 'Owner session required'; end if;
  return head;
end;
$$;
revoke all on function tracker_private.lock_owner() from public, anon, authenticated;

create function public.g27_history(p_revision bigint)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform tracker_private.lock_owner();
  if p_revision is null then
    return (select coalesce(jsonb_agg(jsonb_build_object('revision',revision,'archived',archived_at)
             order by revision desc),'[]'::jsonb) from tracker_private.history);
  end if;
  return (select jsonb_build_object('revision',revision,'records',records)
          from tracker_private.history where revision=p_revision);
end;
$$;
revoke all on function public.g27_history(bigint) from public, anon, authenticated;
grant execute on function public.g27_history(bigint) to authenticated;

-- PostgREST executes one RPC in one transaction. No direct client table access.
create function public.g27_exchange(p_since bigint, p_expected bigint, p_changes jsonb)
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
revoke all on function public.g27_exchange(bigint,bigint,jsonb) from public, anon, authenticated;
grant execute on function public.g27_exchange(bigint,bigint,jsonb) to authenticated;
commit;
