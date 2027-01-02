-- Repair older databases where the review-vote table exists without its vote column.
alter table public.executive_application_votes
  add column if not exists vote text not null default 'approve';

alter table public.executive_application_votes
  drop constraint if exists executive_application_votes_vote_check;

alter table public.executive_application_votes
  add constraint executive_application_votes_vote_check
  check (vote in ('approve','reject'));

alter table public.executive_application_votes
  add column if not exists comment text not null default '';

create index if not exists executive_application_votes_app_vote_idx
  on public.executive_application_votes(application_id,vote);
