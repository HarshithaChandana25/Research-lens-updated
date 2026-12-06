-- Migration: Align existing public.analyses table with full Gemini analysis schema
-- Run this in your Supabase SQL Editor if your existing `analyses` table only has
-- the legacy columns from analysis_manager.py.

ALTER TABLE public.analyses
    ADD COLUMN IF NOT EXISTS research_title TEXT,
    ADD COLUMN IF NOT EXISTS authors JSONB DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS abstract TEXT,
    ADD COLUMN IF NOT EXISTS research_problem TEXT,
    ADD COLUMN IF NOT EXISTS research_objectives TEXT,
    ADD COLUMN IF NOT EXISTS algorithms_models TEXT,
    ADD COLUMN IF NOT EXISTS dataset TEXT,
    ADD COLUMN IF NOT EXISTS results_findings TEXT,
    ADD COLUMN IF NOT EXISTS future_scope TEXT,
    ADD COLUMN IF NOT EXISTS paper_summary TEXT,
    ADD COLUMN IF NOT EXISTS reproducibility_checklist JSONB DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS reporting_completeness JSONB DEFAULT '{}'::jsonb,
    ADD COLUMN IF NOT EXISTS processing_coverage JSONB DEFAULT '{}'::jsonb,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();
