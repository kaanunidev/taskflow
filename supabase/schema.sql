-- TaskFlow Supabase schema
-- Warning: this script drops and recreates the public TaskFlow tables.

drop table if exists public.cards cascade;
drop table if exists public.columns cascade;
drop table if exists public.boards cascade;

create extension if not exists pgcrypto;

create table public.boards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.columns (
  id uuid primary key default gen_random_uuid(),
  board_id uuid not null references public.boards(id) on delete cascade,
  title text not null,
  position integer not null default 1000,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.cards (
  id uuid primary key default gen_random_uuid(),
  column_id uuid not null references public.columns(id) on delete cascade,
  title text not null,
  description text,
  due_date date,
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high')),
  position integer not null default 1000,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index boards_user_id_idx on public.boards(user_id);
create index columns_board_id_idx on public.columns(board_id);
create index columns_board_position_idx on public.columns(board_id, position);
create index cards_column_id_idx on public.cards(column_id);
create index cards_column_position_idx on public.cards(column_id, position);
create index cards_due_date_idx on public.cards(due_date);
create index cards_priority_idx on public.cards(priority);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger boards_set_updated_at
before update on public.boards
for each row execute function public.set_updated_at();

create trigger columns_set_updated_at
before update on public.columns
for each row execute function public.set_updated_at();

create trigger cards_set_updated_at
before update on public.cards
for each row execute function public.set_updated_at();

alter table public.boards enable row level security;
alter table public.columns enable row level security;
alter table public.cards enable row level security;

grant usage on schema public to anon, authenticated;

grant select, insert, update, delete
on public.boards to authenticated;

grant select, insert, update, delete
on public.columns to authenticated;

grant select, insert, update, delete
on public.cards to authenticated;

create policy "Users can read own boards"
on public.boards
for select
to authenticated
using (auth.uid() = user_id);

create policy "Users can create own boards"
on public.boards
for insert
to authenticated
with check (auth.uid() = user_id);

create policy "Users can update own boards"
on public.boards
for update
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create policy "Users can delete own boards"
on public.boards
for delete
to authenticated
using (auth.uid() = user_id);

create policy "Users can read own columns"
on public.columns
for select
to authenticated
using (
  exists (
    select 1
    from public.boards
    where boards.id = columns.board_id
      and boards.user_id = auth.uid()
  )
);

create policy "Users can create own columns"
on public.columns
for insert
to authenticated
with check (
  exists (
    select 1
    from public.boards
    where boards.id = columns.board_id
      and boards.user_id = auth.uid()
  )
);

create policy "Users can update own columns"
on public.columns
for update
to authenticated
using (
  exists (
    select 1
    from public.boards
    where boards.id = columns.board_id
      and boards.user_id = auth.uid()
  )
)
with check (
  exists (
    select 1
    from public.boards
    where boards.id = columns.board_id
      and boards.user_id = auth.uid()
  )
);

create policy "Users can delete own columns"
on public.columns
for delete
to authenticated
using (
  exists (
    select 1
    from public.boards
    where boards.id = columns.board_id
      and boards.user_id = auth.uid()
  )
);

create policy "Users can read own cards"
on public.cards
for select
to authenticated
using (
  exists (
    select 1
    from public.columns
    join public.boards on boards.id = columns.board_id
    where columns.id = cards.column_id
      and boards.user_id = auth.uid()
  )
);

create policy "Users can create own cards"
on public.cards
for insert
to authenticated
with check (
  exists (
    select 1
    from public.columns
    join public.boards on boards.id = columns.board_id
    where columns.id = cards.column_id
      and boards.user_id = auth.uid()
  )
);

create policy "Users can update own cards"
on public.cards
for update
to authenticated
using (
  exists (
    select 1
    from public.columns
    join public.boards on boards.id = columns.board_id
    where columns.id = cards.column_id
      and boards.user_id = auth.uid()
  )
)
with check (
  exists (
    select 1
    from public.columns
    join public.boards on boards.id = columns.board_id
    where columns.id = cards.column_id
      and boards.user_id = auth.uid()
  )
);

create policy "Users can delete own cards"
on public.cards
for delete
to authenticated
using (
  exists (
    select 1
    from public.columns
    join public.boards on boards.id = columns.board_id
    where columns.id = cards.column_id
      and boards.user_id = auth.uid()
  )
);
