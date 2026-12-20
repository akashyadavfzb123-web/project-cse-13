-- CampusDrive 002: helper functions and tenant RPCs
-- Run this file after 001_schema.sql.

-- ---------------------------------------------------------------------------
-- Membership helpers. SECURITY DEFINER so they read tenant_members without
-- triggering RLS again. The frontend cannot fake auth.uid().
-- ---------------------------------------------------------------------------
create or replace function public.is_tenant_member(p_tenant_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.tenant_members
    where tenant_id = p_tenant_id
      and user_id = auth.uid()
  );
$$;

create or replace function public.is_tenant_owner(p_tenant_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.tenant_members
    where tenant_id = p_tenant_id
      and user_id = auth.uid()
      and role = 'owner'
  );
$$;

-- True when the caller and p_user_id belong to at least one common tenant.
create or replace function public.shares_tenant_with(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.tenant_members me
    join public.tenant_members other on other.tenant_id = me.tenant_id
    where me.user_id = auth.uid()
      and other.user_id = p_user_id
  );
$$;

-- ---------------------------------------------------------------------------
-- create_tenant(p_name): create a tenant and make the caller the owner.
-- ---------------------------------------------------------------------------
create or replace function public.create_tenant(p_name text)
returns public.tenants
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_name text := btrim(coalesce(p_name, ''));
  v_base text;
  v_slug text;
  v_tenant public.tenants;
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '28000';
  end if;

  if char_length(v_name) < 2 or char_length(v_name) > 80 then
    raise exception 'INVALID_TENANT_NAME' using errcode = '22023';
  end if;

  v_base := btrim(regexp_replace(lower(v_name), '[^a-z0-9]+', '-', 'g'), '-');
  if v_base = '' then
    v_base := 'tenant';
  end if;
  v_base := left(v_base, 40);
  v_slug := v_base || '-' || substr(md5(random()::text || clock_timestamp()::text), 1, 8);

  insert into public.profiles (id, full_name)
  values (v_uid, '')
  on conflict (id) do nothing;

  insert into public.tenants (name, slug, owner_id)
  values (v_name, v_slug, v_uid)
  returning * into v_tenant;

  insert into public.tenant_members (tenant_id, user_id, role)
  values (v_tenant.id, v_uid, 'owner');

  return v_tenant;
end;
$$;

-- ---------------------------------------------------------------------------
-- join_tenant(p_code): join a tenant as member using an invite code.
-- Uses a row lock so two users cannot use the last slot at the same time.
-- ---------------------------------------------------------------------------
create or replace function public.join_tenant(p_code text)
returns public.tenants
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_code text := upper(btrim(coalesce(p_code, '')));
  v_invite public.invite_codes;
  v_tenant public.tenants;
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '28000';
  end if;

  select * into v_invite
  from public.invite_codes
  where code = v_code
  for update;

  if not found then
    raise exception 'INVITE_NOT_FOUND' using errcode = '22023';
  end if;
  if v_invite.revoked_at is not null then
    raise exception 'INVITE_REVOKED' using errcode = '22023';
  end if;
  if v_invite.expires_at <= now() then
    raise exception 'INVITE_EXPIRED' using errcode = '22023';
  end if;
  if v_invite.uses >= v_invite.max_uses then
    raise exception 'INVITE_EXHAUSTED' using errcode = '22023';
  end if;

  if exists (
    select 1 from public.tenant_members
    where tenant_id = v_invite.tenant_id and user_id = v_uid
  ) then
    raise exception 'ALREADY_MEMBER' using errcode = '23505';
  end if;

  insert into public.profiles (id, full_name)
  values (v_uid, '')
  on conflict (id) do nothing;

  insert into public.tenant_members (tenant_id, user_id, role)
  values (v_invite.tenant_id, v_uid, 'member');

  update public.invite_codes
  set uses = uses + 1
  where id = v_invite.id;

  insert into public.activity_logs (tenant_id, user_id, action, metadata)
  values (
    v_invite.tenant_id,
    v_uid,
    'member.join',
    jsonb_build_object('invite_code_id', v_invite.id)
  );

  select * into v_tenant from public.tenants where id = v_invite.tenant_id;
  return v_tenant;
end;
$$;

-- ---------------------------------------------------------------------------
-- Function permissions
-- ---------------------------------------------------------------------------
-- Earlier draft helper, no longer used. Drop it if an older 002 was applied.
drop function if exists public.storage_tenant_id(text);

revoke all on function public.is_tenant_member(uuid) from public, anon;
grant execute on function public.is_tenant_member(uuid) to authenticated;

revoke all on function public.is_tenant_owner(uuid) from public, anon;
grant execute on function public.is_tenant_owner(uuid) to authenticated;

revoke all on function public.shares_tenant_with(uuid) from public, anon;
grant execute on function public.shares_tenant_with(uuid) to authenticated;

revoke all on function public.create_tenant(text) from public, anon;
grant execute on function public.create_tenant(text) to authenticated;

revoke all on function public.join_tenant(text) from public, anon;
grant execute on function public.join_tenant(text) to authenticated;

-- Trigger functions are not API endpoints.
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.set_updated_at() from public, anon, authenticated;

-- Ask PostgREST to pick up the new functions.
notify pgrst, 'reload schema';
