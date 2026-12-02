-- Hadassa Sophia: armazenamento permanente das confirmações.
create extension if not exists pgcrypto;
create table if not exists public.confirmations (
  id uuid primary key default gen_random_uuid(),
  names text not null check (char_length(trim(names)) between 2 and 200),
  confirmation_text text not null default 'Confirmo minha presença'
    check (confirmation_text = 'Confirmo minha presença'),
  created_at timestamptz not null default now()
);
create index if not exists confirmations_created_at_idx on public.confirmations (created_at desc);
create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.confirmations enable row level security;
alter table public.admin_users enable row level security;
drop policy if exists public_can_submit_confirmation on public.confirmations;
create policy public_can_submit_confirmation on public.confirmations for insert to anon, authenticated
with check (char_length(trim(names)) between 2 and 200 and confirmation_text = 'Confirmo minha presença');
create or replace function public.is_hadassa_admin()
returns boolean language sql stable security definer set search_path = public
as $$ select exists(select 1 from public.admin_users where user_id = auth.uid()); $$;
revoke all on function public.is_hadassa_admin() from public;
grant execute on function public.is_hadassa_admin() to authenticated;
drop policy if exists only_hadassa_admin_can_read_confirmations on public.confirmations;
create policy only_hadassa_admin_can_read_confirmations on public.confirmations for select to authenticated using (public.is_hadassa_admin());
revoke all on public.confirmations from anon, authenticated;
grant insert on public.confirmations to anon, authenticated;
grant select on public.confirmations to authenticated;
revoke all on public.admin_users from anon, authenticated;
create or replace function public.prevent_confirmation_changes()
returns trigger language plpgsql as $$
begin raise exception 'As confirmações são permanentes e não podem ser alteradas ou apagadas.'; end; $$;
revoke all on function public.prevent_confirmation_changes() from public;
drop trigger if exists confirmations_are_immutable on public.confirmations;
create trigger confirmations_are_immutable before update or delete on public.confirmations
for each row execute function public.prevent_confirmation_changes();
alter table public.confirmations replica identity full;
do $$
begin
  if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='confirmations') then
    alter publication supabase_realtime add table public.confirmations;
  end if;
end $$;
-- Após criar o usuário do anfitrião em Authentication > Users, autorize-o:
-- insert into public.admin_users(user_id)
-- select id from auth.users where email='SEU-EMAIL'
-- on conflict do nothing;
