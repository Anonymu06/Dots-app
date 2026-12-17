-- 1. Droits de base pour les utilisateurs connectés
grant usage on schema public to authenticated;

-- 2. Table d'état personnel
create table if not exists public.dots_user_states (
  user_id uuid primary key references auth.users(id) on delete cascade,
  state_json jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.dots_user_states enable row level security;
grant select, insert, update, delete on table public.dots_user_states to authenticated;

drop policy if exists "Lecture de son propre etat DOTS" on public.dots_user_states;
create policy "Lecture de son propre etat DOTS"
  on public.dots_user_states for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Ecriture de son propre etat DOTS" on public.dots_user_states;
create policy "Ecriture de son propre etat DOTS"
  on public.dots_user_states for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Mise a jour de son propre etat DOTS" on public.dots_user_states;
create policy "Mise a jour de son propre etat DOTS"
  on public.dots_user_states for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 3. Table des réunions partagées
create table if not exists public.dots_shared_meetings (
  id text primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  session_json jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- 4. Table des membres autorisés (editor / viewer)
create table if not exists public.dots_meeting_members (
  meeting_id text not null references public.dots_shared_meetings(id) on delete cascade,
  member_email text not null,
  role text not null check (role in ('editor', 'viewer')),
  created_at timestamptz not null default now(),
  primary key (meeting_id, member_email)
);

alter table public.dots_shared_meetings enable row level security;
alter table public.dots_meeting_members enable row level security;

grant select, insert, update, delete on table public.dots_shared_meetings to authenticated;
grant select, insert, update, delete on table public.dots_meeting_members to authenticated;

-- Règles RLS sur dots_shared_meetings
drop policy if exists "Lecture reunion partagee" on public.dots_shared_meetings;
create policy "Lecture reunion partagee"
  on public.dots_shared_meetings for select to authenticated
  using (
    owner_id = auth.uid()
    or exists (
      select 1 from public.dots_meeting_members m
      where m.meeting_id = id
        and lower(m.member_email) = lower(auth.jwt() ->> 'email')
    )
  );

drop policy if exists "Creation reunion partagee" on public.dots_shared_meetings;
create policy "Creation reunion partagee"
  on public.dots_shared_meetings for insert to authenticated
  with check (owner_id = auth.uid());

drop policy if exists "Modification reunion partagee" on public.dots_shared_meetings;
create policy "Modification reunion partagee"
  on public.dots_shared_meetings for update to authenticated
  using (
    owner_id = auth.uid()
    or exists (
      select 1 from public.dots_meeting_members m
      where m.meeting_id = id
        and lower(m.member_email) = lower(auth.jwt() ->> 'email')
        and m.role = 'editor'
    )
  );

drop policy if exists "Suppression reunion partagee" on public.dots_shared_meetings;
create policy "Suppression reunion partagee"
  on public.dots_shared_meetings for delete to authenticated
  using (owner_id = auth.uid());

-- Règles RLS sur dots_meeting_members
drop policy if exists "Lecture membres reunion" on public.dots_meeting_members;
create policy "Lecture membres reunion"
  on public.dots_meeting_members for select to authenticated
  using (
    lower(member_email) = lower(auth.jwt() ->> 'email')
    or exists (
      select 1 from public.dots_shared_meetings s
      where s.id = meeting_id and s.owner_id = auth.uid()
    )
  );

drop policy if exists "Gestion membres par proprietaire" on public.dots_meeting_members;
create policy "Gestion membres par proprietaire"
  on public.dots_meeting_members for all to authenticated
  using (
    exists (
      select 1 from public.dots_shared_meetings s
      where s.id = meeting_id and s.owner_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.dots_shared_meetings s
      where s.id = meeting_id and s.owner_id = auth.uid()
    )
  );
