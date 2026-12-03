create table if not exists public.newsletter_settings (
  owner_id uuid primary key references auth.users (id) on delete cascade,
  settings jsonb not null default '{}'::jsonb check (jsonb_typeof(settings) = 'object'),
  updated_at timestamptz not null default now()
);
alter table public.newsletter_settings enable row level security;
create policy "Users manage their newsletter settings" on public.newsletter_settings for all to authenticated using (auth.uid() = owner_id) with check (auth.uid() = owner_id);
grant select, insert, update, delete on public.newsletter_settings to authenticated;
create trigger newsletter_settings_set_updated_at before update on public.newsletter_settings for each row execute function public.set_updated_at();
