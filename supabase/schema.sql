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


-- Confirmation tokens are bearer credentials, scoped to one assignment.
create table if not exists public.confirmation_links (
 token_hash text primary key check(token_hash ~ '^[0-9a-f]{64}$'),
 workspace_id uuid not null,
 cult_date date not null,
 assignment_key text not null,
 role_id text not null,
 turn text not null check(turn in ('m','n')),
 signature text not null,
 expires_at timestamptz not null,
 created_at timestamptz not null default now(),
 foreign key(workspace_id,cult_date) references public.cultos(workspace_id,date) on delete cascade,
 unique(workspace_id,cult_date,role_id,turn)
);
alter table public.confirmation_links enable row level security;
revoke all on public.confirmation_links from public,anon,authenticated;
grant select,insert,update,delete on public.confirmation_links to service_role;

create or replace function public.confirmation_slot(p_doc jsonb,p_role text,p_turn text)
returns jsonb language sql immutable set search_path=public as $$
 select case when p_role like 'extra-%' then (
   select jsonb_build_array(e->>p_turn,e->>'nome',
     case when p_turn='m' then e->>'telM' else e->>'telN' end)
   from jsonb_array_elements(case when jsonb_typeof(p_doc->'funcoesExtras')='array'
     then p_doc->'funcoesExtras' else '[]'::jsonb end) as e
   where e->>'id'=p_role limit 1
 ) else jsonb_build_array(
   p_doc->'escala'->p_role->>p_turn,p_doc->'telefones'->p_role->>p_turn,
   case when p_role='kidsr' then p_doc->>'kids'
        when p_role='danca' then p_doc->>'danca' else 'sim' end
 ) end;
$$;
revoke all on function public.confirmation_slot(jsonb,text,text) from public,anon,authenticated;
grant execute on function public.confirmation_slot(jsonb,text,text) to service_role;

-- Invalidates old links if a slot is edited, including remove-and-add.
create or replace function public.invalidate_confirmation_slots()
returns trigger language plpgsql set search_path=public as $$
begin
 if old.document->'escala' is distinct from new.document->'escala'
    or old.document->'telefones' is distinct from new.document->'telefones'
    or old.document->'funcoesExtras' is distinct from new.document->'funcoesExtras'
    or old.document->'kids' is distinct from new.document->'kids'
    or old.document->'danca' is distinct from new.document->'danca' then
   delete from public.confirmation_links l
    where l.workspace_id=new.workspace_id and l.cult_date=new.date
      and public.confirmation_slot(old.document,l.role_id,l.turn)
          is distinct from public.confirmation_slot(new.document,l.role_id,l.turn);
 end if;
 return new;
end;
$$;
revoke all on function public.invalidate_confirmation_slots() from public,anon,authenticated;
drop trigger if exists invalidate_confirmation_slots_trigger on public.cultos;
create trigger invalidate_confirmation_slots_trigger after update of document on public.cultos
 for each row execute function public.invalidate_confirmation_slots();

-- A changed contact may change the fallback number. Invalidate workspace links
-- on contact changes; no old forwarded link remains valid after that change.
create or replace function public.invalidate_contact_confirmation_links()
returns trigger language plpgsql set search_path=public as $$
begin
 if old.document->'contatos' is distinct from new.document->'contatos' then
   delete from public.confirmation_links where workspace_id=new.workspace_id;
 end if;
 return new;
end;
$$;
revoke all on function public.invalidate_contact_confirmation_links() from public,anon,authenticated;
drop trigger if exists invalidate_contact_confirmation_links_trigger on public.configs;
create trigger invalidate_contact_confirmation_links_trigger after update of document on public.configs
 for each row execute function public.invalidate_contact_confirmation_links();

-- Only service role can invoke. Lock rows, check expected revision, update in one transaction.
create or replace function public.record_volunteer_confirmation(
 p_hash text,p_expected_revision integer,p_response text
) returns jsonb language plpgsql set search_path=public as $$
declare
 l public.confirmation_links%rowtype;
 c public.cultos%rowtype;
 v_old jsonb;
 v_at timestamptz:=clock_timestamp();
 v_status jsonb;
begin
 if p_response is null or p_response not in ('sim','nao') then
  return jsonb_build_object('error','invalid'); end if;
 select * into l from public.confirmation_links where token_hash=p_hash;
 if not found or l.expires_at<=v_at then return jsonb_build_object('error','expired'); end if;
 select * into c from public.cultos where workspace_id=l.workspace_id and date=l.cult_date for update;
 if not found then return jsonb_build_object('error','expired'); end if;
 select * into l from public.confirmation_links where token_hash=p_hash for update;
 if not found or l.expires_at<=clock_timestamp() then return jsonb_build_object('error','expired'); end if;
 if c.revision<>p_expected_revision then return jsonb_build_object('error','conflict'); end if;
 v_old:=coalesce(c.document->'avisos'->l.assignment_key,'{}'::jsonb);
 if v_old->>'status'=p_response and v_old->>'origem'='voluntario' then
   return jsonb_build_object('ok',true,'at',v_old->>'respondidoEm'); end if;
 v_status:=v_old||jsonb_build_object('status',p_response,'avisado',true,'origem','voluntario','respondidoEm',v_at);
 update public.cultos
  set revision=c.revision+1,
      document=jsonb_set(
       jsonb_set(
        jsonb_set(c.document,'{avisos}',case when jsonb_typeof(c.document->'avisos')='object'
                    then c.document->'avisos' else '{}'::jsonb end,true),
        array['avisos',l.assignment_key],v_status,true),
       '{rev}',to_jsonb(c.revision+1),true
      )||jsonb_build_object('atualizado',v_at)
  where workspace_id=l.workspace_id and date=l.cult_date;
 return jsonb_build_object('ok',true,'at',v_at);
end;
$$;
revoke all on function public.record_volunteer_confirmation(text,integer,text) from public,anon,authenticated;
grant execute on function public.record_volunteer_confirmation(text,integer,text) to service_role;
