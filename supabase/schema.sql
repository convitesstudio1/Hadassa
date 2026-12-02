-- Hadassa Sophia: confirmações compartilhadas, acumulativas e em tempo real.
-- O acesso EstherHadassa é uma barreira visual simples, não autenticação segura.
create extension if not exists pgcrypto;

create table if not exists public.confirmations (
  id uuid primary key default gen_random_uuid(),
  names text not null check (char_length(trim(names)) between 2 and 200),
  confirmation_text text not null default 'Confirmo minha presença'
    check (confirmation_text = 'Confirmo minha presença'),
  created_at timestamptz not null default now()
);
create index if not exists confirmations_created_at_idx
  on public.confirmations (created_at asc);

alter table public.confirmations enable row level security;
drop policy if exists public_can_submit_confirmation on public.confirmations;
drop policy if exists public_can_read_confirmations on public.confirmations;
drop policy if exists only_hadassa_admin_can_read_confirmations on public.confirmations;

create policy public_can_submit_confirmation
  on public.confirmations for insert to anon, authenticated
  with check (char_length(trim(names)) between 2 and 200
    and confirmation_text = 'Confirmo minha presença');
create policy public_can_read_confirmations
  on public.confirmations for select to anon, authenticated using (true);

grant insert, select on public.confirmations to anon, authenticated;
revoke update, delete, truncate, references, trigger on public.confirmations from anon, authenticated;

create or replace function public.prevent_confirmation_changes()
returns trigger language plpgsql as $$
begin
  raise exception 'As confirmações são permanentes e não podem ser alteradas ou apagadas.';
end;
$$;
revoke all on function public.prevent_confirmation_changes() from public;
drop trigger if exists confirmations_are_immutable on public.confirmations;
create trigger confirmations_are_immutable
  before update or delete on public.confirmations
  for each row execute function public.prevent_confirmation_changes();

do $$
begin
  if not exists (select 1 from pg_publication_tables
    where pubname='supabase_realtime' and schemaname='public' and tablename='confirmations') then
    alter publication supabase_realtime add table public.confirmations;
  end if;
end $$;
