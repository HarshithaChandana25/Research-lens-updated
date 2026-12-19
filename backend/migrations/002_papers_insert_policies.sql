-- Migration 002: Ensure papers & saved_papers exist, enable RLS, and apply canonical
-- non-duplicate policies for authenticated paper catalogue inserts and per-user saved_papers.
-- Safe on both fresh and existing Supabase projects; never deletes user data.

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

CREATE TABLE IF NOT EXISTS public.saved_papers (
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    paper_id UUID NOT NULL REFERENCES public.papers(id) ON DELETE CASCADE,
    saved_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, paper_id)
);

ALTER TABLE public.papers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saved_papers ENABLE ROW LEVEL SECURITY;

-- Remove legacy duplicate policy names if an earlier version of 002 was applied
DROP POLICY IF EXISTS researchlens_authenticated_insert_papers ON public.papers;
DROP POLICY IF EXISTS researchlens_users_insert_own_saved_papers ON public.saved_papers;
DROP POLICY IF EXISTS researchlens_users_select_own_saved_papers ON public.saved_papers;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'papers'
          AND policyname = 'rl_papers_insert_authenticated'
    ) THEN
        CREATE POLICY rl_papers_insert_authenticated
            ON public.papers FOR INSERT TO authenticated
            WITH CHECK (true);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'saved_papers'
          AND policyname = 'rl_saved_papers_insert_own'
    ) THEN
        CREATE POLICY rl_saved_papers_insert_own
            ON public.saved_papers FOR INSERT TO authenticated
            WITH CHECK (user_id = auth.uid());
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'saved_papers'
          AND policyname = 'rl_saved_papers_select_own'
    ) THEN
        CREATE POLICY rl_saved_papers_select_own
            ON public.saved_papers FOR SELECT TO authenticated
            USING (user_id = auth.uid());
    END IF;
END $$;
