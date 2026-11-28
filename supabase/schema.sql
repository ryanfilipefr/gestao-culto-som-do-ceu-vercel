-- Execute no SQL Editor do Supabase. Todas as consultas aos dados passam pelo backend.
create extension if not exists pgcrypto;
create table if not exists public.workspaces (
 id uuid primary key, owner_id uuid not null, name text not null,
 created_at timestamptz not null default now());
create table if not exists public.memberships (
 workspace_id uuid not null references public.workspaces(id) on delete cascade,
 user_id uuid not null, role text not null check(role in ('owner','admin','staff')),
 email text not null, name text, joined_at timestamptz not null default now(),
 primary key(workspace_id,user_id));
create index if not exists memberships_user_idx on public.memberships(user_id,joined_at desc);
create table if not exists public.cultos (
 workspace_id uuid not null references public.workspaces(id) on delete cascade,
 date date not null, revision integer not null default 1, document jsonb not null,
 primary key(workspace_id,date));
create table if not exists public.configs (
 workspace_id uuid primary key references public.workspaces(id) on delete cascade,
 revision integer not null default 1, document jsonb not null);
create table if not exists public.invitations (
 token text primary key, workspace_id uuid not null references public.workspaces(id) on delete cascade,
 email text not null, role text not null check(role in ('admin','staff')),
 created_by uuid not null, expires_at timestamptz not null);
create index if not exists invitations_workspace_idx on public.invitations(workspace_id);
alter table public.workspaces enable row level security;
alter table public.memberships enable row level security;
alter table public.cultos enable row level security;
alter table public.configs enable row level security;
alter table public.invitations enable row level security;
revoke all on public.workspaces,public.memberships,public.cultos,public.configs,public.invitations from anon,authenticated;
