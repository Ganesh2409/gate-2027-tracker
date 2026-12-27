-- Apply once to an installed tracker as the same trusted SQL owner.
begin;
create function public.g27_storage_bytes() returns bigint
language plpgsql security definer set search_path = '' as $$
begin
  perform tracker_private.lock_owner();
  return pg_catalog.pg_database_size(pg_catalog.current_database());
end;
$$;
revoke all on function public.g27_storage_bytes() from public, anon, authenticated;
grant execute on function public.g27_storage_bytes() to authenticated;
commit;
