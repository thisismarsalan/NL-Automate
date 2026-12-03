create table if not exists public.banner_templates (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  base_theme_id text not null,
  theme_overrides jsonb not null default '{}'::jsonb check (jsonb_typeof(theme_overrides) = 'object'),
  design_image_data_url text not null check (char_length(design_image_data_url) <= 1200000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists banner_templates_owner_updated_idx on public.banner_templates (owner_id, updated_at desc);
alter table public.banner_templates enable row level security;
create policy "Users manage their banner templates" on public.banner_templates for all to authenticated using (auth.uid() = owner_id) with check (auth.uid() = owner_id);
grant select, insert, update, delete on public.banner_templates to authenticated;

create table if not exists public.newsletter_history (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  newsletter_date date,
  theme text,
  threshold_usd numeric(12,2),
  export_format text not null default 'xlsx' check (export_format in ('xlsx', 'pdf', 'docx')),
  export_name text,
  high_products jsonb not null default '[]'::jsonb check (jsonb_typeof(high_products) = 'array'),
  low_products jsonb not null default '[]'::jsonb check (jsonb_typeof(low_products) = 'array'),
  created_at timestamptz not null default now()
);
create index if not exists newsletter_history_owner_created_idx on public.newsletter_history (owner_id, created_at desc);
alter table public.newsletter_history enable row level security;
create policy "Users manage their newsletter history" on public.newsletter_history for all to authenticated using (auth.uid() = owner_id) with check (auth.uid() = owner_id);
grant select, insert, update, delete on public.newsletter_history to authenticated;

create table if not exists public.newsletter_seen_products (
  owner_id uuid not null references auth.users (id) on delete cascade,
  product_key text not null,
  first_seen_at timestamptz not null default now(),
  primary key (owner_id, product_key)
);
alter table public.newsletter_seen_products enable row level security;
create policy "Users manage their no-repeat product records" on public.newsletter_seen_products for all to authenticated using (auth.uid() = owner_id) with check (auth.uid() = owner_id);
grant select, insert, update, delete on public.newsletter_seen_products to authenticated;

create table if not exists public.editor_drafts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  name text not null default 'Untitled draft',
  document jsonb not null default '{}'::jsonb check (jsonb_typeof(document) = 'object'),
  updated_at timestamptz not null default now()
);
create index if not exists editor_drafts_owner_updated_idx on public.editor_drafts (owner_id, updated_at desc);
alter table public.editor_drafts enable row level security;
create policy "Users manage their editor drafts" on public.editor_drafts for all to authenticated using (auth.uid() = owner_id) with check (auth.uid() = owner_id);
grant select, insert, update, delete on public.editor_drafts to authenticated;

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;
create trigger banner_templates_set_updated_at before update on public.banner_templates for each row execute function public.set_updated_at();
create trigger editor_drafts_set_updated_at before update on public.editor_drafts for each row execute function public.set_updated_at();
