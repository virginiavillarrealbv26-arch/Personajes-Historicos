-- Ejecutar una sola vez en Supabase > SQL Editor.
create table if not exists public.bv_shared_state (
  id text primary key check (id = 'global'),
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.bv_shared_submissions (
  id text primary key,
  event_id text not null,
  kind text not null check (kind in ('interaccion', 'ranking')),
  payload jsonb not null,
  created_at timestamptz not null default now()
);

alter table public.bv_shared_state enable row level security;
alter table public.bv_shared_submissions enable row level security;
revoke all on public.bv_shared_state from anon, authenticated;
revoke all on public.bv_shared_submissions from anon, authenticated;
grant usage on schema public to service_role;
grant all on public.bv_shared_state to service_role;
grant all on public.bv_shared_submissions to service_role;

insert into public.bv_shared_state (id, payload)
values ('global', '{"participacionActiva": false, "eventoActivo": null, "historialEventos": []}'::jsonb)
on conflict (id) do nothing;
