create table if not exists public.dots_user_states (
  user_id uuid primary key references auth.users(id) on delete cascade,
  state_json jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.dots_user_states enable row level security;

create policy "Lecture de son propre etat DOTS"
  on public.dots_user_states for select
  using (auth.uid() = user_id);

create policy "Ecriture de son propre etat DOTS"
  on public.dots_user_states for insert
  with check (auth.uid() = user_id);

create policy "Mise a jour de son propre etat DOTS"
  on public.dots_user_states for update
  using (auth.uid() = user_id);