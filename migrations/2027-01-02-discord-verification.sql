alter table public.executive_applications
  add column if not exists discord_verification_status text not null default 'pending'
    check (discord_verification_status in ('pending','verified','not_verified')),
  add column if not exists discord_verified_at timestamptz,
  add column if not exists discord_verification_reason text,
  add column if not exists discord_verified_user_id text;

create index if not exists executive_applications_discord_verification_idx
  on public.executive_applications(discord_verification_status);
