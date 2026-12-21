-- Add the fields used by the existing admin review form. Keep legacy readings,
-- approval decisions and every currently published name intact.
set local lock_timeout = '4s';

alter table public.auspicious_names
    add column if not exists publication_status text not null default 'published'
        check (publication_status in ('published', 'hidden')),
    add column if not exists publication_reason text,
    add column if not exists publication_evidence jsonb not null default '{}'::jsonb,
    add column if not exists publication_reviewed_at timestamptz,
    add column if not exists pronunciation_draft text,
    add column if not exists pronunciation_status text not null default 'pending'
        check (pronunciation_status in ('pending', 'draft', 'approved', 'rejected')),
    add column if not exists pronunciation_source text,
    add column if not exists pronunciation_variants text[] not null default '{}',
    add column if not exists pronunciation_evidence jsonb not null default '{}'::jsonb,
    add column if not exists pronunciation_review_notes text,
    add column if not exists pronunciation_reviewed_at timestamptz,
    add column if not exists pronunciation_reviewed_by uuid references auth.users(id) on delete set null,
    add column if not exists meaning_evidence jsonb not null default '{}'::jsonb;

create index if not exists auspicious_names_publication_status_idx
    on public.auspicious_names (publication_status, name);
create index if not exists auspicious_names_pronunciation_status_idx
    on public.auspicious_names (pronunciation_status, name);
