-- Leagues: private leaderboards for a group of friends.
--
--   * Anyone with a display name can create a league (up to 10 they own).
--     The creator is the owner and its first member.
--   * Every member can see the league's invite code and share the link.
--     Anyone with the code can join, up to 50 members.
--   * Only the owner can rename the league, delete it, or remove members.
--     A removed member stays on record (removed_at) so the invite link can't
--     bring them back; the owner can clear that by deleting the row.
--   * Members can leave. The owner can't leave; they delete the league.
--   * League standings reuse the global leaderboard views, filtered to the
--     members; the app re-ranks within the league.
--
-- Leagues are created and joined only through create_league() and
-- join_league(), so the caps and the removed-member rule can't be skipped.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table mindright.leagues (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 40),
  owner_id uuid not null references mindright.profiles (id) on delete cascade,
  invite_code text not null default substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)
    check (invite_code ~ '^[0-9a-f]{12}$'),
  created_at timestamptz not null default now()
);
create unique index leagues_invite_code_key on mindright.leagues (invite_code);
create index leagues_owner_id_idx on mindright.leagues (owner_id);

create table mindright.league_members (
  league_id uuid not null references mindright.leagues (id) on delete cascade,
  user_id uuid not null references mindright.profiles (id) on delete cascade,
  joined_at timestamptz not null default now(),
  removed_at timestamptz,
  primary key (league_id, user_id)
);
create index league_members_user_id_idx on mindright.league_members (user_id);

-- ---------------------------------------------------------------------------
-- Helpers for RLS (security definer so the policies don't recurse)
-- ---------------------------------------------------------------------------

create or replace function mindright_private.is_league_member(p_league_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from mindright.league_members m
    where m.league_id = p_league_id
      and m.user_id = (select auth.uid())
      and m.removed_at is null
  );
$$;

create or replace function mindright_private.is_league_owner(p_league_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from mindright.leagues l
    where l.id = p_league_id and l.owner_id = (select auth.uid())
  );
$$;

revoke all on function mindright_private.is_league_member(uuid) from public;
revoke all on function mindright_private.is_league_owner(uuid) from public;
grant execute on function mindright_private.is_league_member(uuid) to authenticated;
grant execute on function mindright_private.is_league_owner(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------

alter table mindright.leagues enable row level security;
alter table mindright.league_members enable row level security;

create policy "leagues: members read" on mindright.leagues
  for select to authenticated
  using ((select mindright_private.is_league_member(id)));
create policy "leagues: owner renames" on mindright.leagues
  for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
create policy "leagues: owner deletes" on mindright.leagues
  for delete to authenticated
  using (owner_id = (select auth.uid()));

-- Members see the current roster; the owner also sees who they removed.
create policy "league_members: read roster" on mindright.league_members
  for select to authenticated
  using (
    (removed_at is null and (select mindright_private.is_league_member(league_id)))
    or (select mindright_private.is_league_owner(league_id))
  );
-- The owner removes someone else by setting removed_at. It can't be cleared
-- this way; letting someone back in deletes the row instead.
create policy "league_members: owner removes" on mindright.league_members
  for update to authenticated
  using ((select mindright_private.is_league_owner(league_id)) and user_id <> (select auth.uid()))
  with check (
    (select mindright_private.is_league_owner(league_id))
    and user_id <> (select auth.uid())
    and removed_at is not null
  );
-- A member leaves (not the owner), or the owner lets a removed player back.
create policy "league_members: leave or let back" on mindright.league_members
  for delete to authenticated
  using (
    (
      user_id = (select auth.uid())
      and removed_at is null
      and not (select mindright_private.is_league_owner(league_id))
    )
    or (removed_at is not null and (select mindright_private.is_league_owner(league_id)))
  );

grant select, delete on mindright.leagues to authenticated;
grant update (name) on mindright.leagues to authenticated;
grant select, delete on mindright.league_members to authenticated;
grant update (removed_at) on mindright.league_members to authenticated;

-- ---------------------------------------------------------------------------
-- Create, preview, and join
-- ---------------------------------------------------------------------------

create or replace function mindright.create_league(p_name text)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  clean text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
  new_id uuid;
begin
  if uid is null then
    raise exception 'Sign in to create a league.' using errcode = '42501';
  end if;
  if not exists (select 1 from mindright.profiles where id = uid) then
    raise exception 'Choose a display name first.' using errcode = 'P0001';
  end if;
  if char_length(clean) not between 2 and 40 then
    raise exception 'Use between 2 and 40 characters for the name.' using errcode = 'P0001';
  end if;

  -- Serialise this player's creates so two at once can't pass the cap.
  perform 1 from mindright.profiles where id = uid for update;
  if (select count(*) from mindright.leagues where owner_id = uid) >= 10 then
    raise exception 'You already run 10 leagues. Delete one to start another.' using errcode = 'P0001';
  end if;

  insert into mindright.leagues (name, owner_id) values (clean, uid) returning id into new_id;
  insert into mindright.league_members (league_id, user_id) values (new_id, uid);
  return new_id;
end;
$$;

-- What an invite link points at, so the join page can show it before joining.
-- status: 'member', 'removed', 'full', 'open', or 'signed_out'.
create or replace function mindright.league_invite(p_code text)
returns table (league_id uuid, name text, owner_name text, member_count integer, status text)
language sql
stable
security definer
set search_path = ''
as $$
  with l as (
    select * from mindright.leagues where invite_code = lower(btrim(p_code))
  ), n as (
    select count(*)::integer as c
    from mindright.league_members m, l
    where m.league_id = l.id and m.removed_at is null
  ), me as (
    select m.removed_at
    from mindright.league_members m, l
    where m.league_id = l.id and m.user_id = (select auth.uid())
  )
  select
    l.id,
    l.name,
    p.display_name,
    n.c,
    case
      when (select auth.uid()) is null then 'signed_out'
      when exists (select 1 from me where removed_at is not null) then 'removed'
      when exists (select 1 from me) then 'member'
      when n.c >= 50 then 'full'
      else 'open'
    end
  from l
  join mindright.profiles p on p.id = l.owner_id
  cross join n;
$$;

create or replace function mindright.join_league(p_code text)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  lg mindright.leagues;
  mine mindright.league_members;
begin
  if uid is null then
    raise exception 'Sign in to join a league.' using errcode = '42501';
  end if;
  if not exists (select 1 from mindright.profiles where id = uid) then
    raise exception 'Choose a display name first.' using errcode = 'P0001';
  end if;

  -- Lock the league so two joins at once can't both take the 50th spot.
  select * into lg from mindright.leagues where invite_code = lower(btrim(p_code)) for update;
  if not found then
    raise exception 'That invite link doesn''t lead to a league any more.' using errcode = 'P0001';
  end if;

  select * into mine from mindright.league_members where league_id = lg.id and user_id = uid;
  if found then
    if mine.removed_at is not null then
      raise exception 'The owner removed you from this league.' using errcode = 'P0001';
    end if;
    return lg.id;
  end if;

  if (select count(*) from mindright.league_members
       where league_id = lg.id and removed_at is null) >= 50 then
    raise exception 'This league is full. Leagues hold up to 50 players.' using errcode = 'P0001';
  end if;

  insert into mindright.league_members (league_id, user_id) values (lg.id, uid);
  return lg.id;
end;
$$;

revoke all on function mindright.create_league(text) from public, anon;
revoke all on function mindright.league_invite(text) from public;
revoke all on function mindright.join_league(text) from public, anon;
grant execute on function mindright.create_league(text) to authenticated;
grant execute on function mindright.league_invite(text) to anon, authenticated;
grant execute on function mindright.join_league(text) to authenticated;
