-- Migration 001: Ensure base papers/analyses tables exist and align public.analyses
-- with the full Gemini analysis schema. Safe on both fresh and existing Supabase projects.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS public.papers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title TEXT NOT NULL,
    abstract TEXT,
    authors JSONB NOT NULL DEFAULT '[]'::jsonb,
    doi TEXT,
    publication_year INTEGER,
    journal TEXT,
    paper_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.analyses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    paper_id UUID REFERENCES public.papers(id) ON DELETE SET NULL,
    objectives TEXT,
    methodology TEXT,
    algorithms TEXT,
    datasets TEXT,
    experimental_setup TEXT,
    evaluation_metrics TEXT,
    results TEXT,
    limitations TEXT,
    future_work TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.analyses
    ADD COLUMN IF NOT EXISTS research_title TEXT,
    ADD COLUMN IF NOT EXISTS authors JSONB DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS abstract TEXT,
    ADD COLUMN IF NOT EXISTS research_problem TEXT,
    ADD COLUMN IF NOT EXISTS research_objectives TEXT,
    ADD COLUMN IF NOT EXISTS objectives TEXT,
    ADD COLUMN IF NOT EXISTS algorithms_models TEXT,
    ADD COLUMN IF NOT EXISTS algorithms TEXT,
    ADD COLUMN IF NOT EXISTS dataset TEXT,
    ADD COLUMN IF NOT EXISTS datasets TEXT,
    ADD COLUMN IF NOT EXISTS results_findings TEXT,
    ADD COLUMN IF NOT EXISTS results TEXT,
    ADD COLUMN IF NOT EXISTS future_scope TEXT,
    ADD COLUMN IF NOT EXISTS future_work TEXT,
    ADD COLUMN IF NOT EXISTS paper_summary TEXT,
    ADD COLUMN IF NOT EXISTS reproducibility_checklist JSONB DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS reporting_completeness JSONB DEFAULT '{}'::jsonb,
    ADD COLUMN IF NOT EXISTS processing_coverage JSONB DEFAULT '{}'::jsonb,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();
