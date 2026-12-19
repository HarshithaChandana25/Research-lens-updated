-- Migration 004: Harden Row Level Security & Remove User-Level Shared Catalogue Deletion
-- Purpose:
--   1. Remove any pre-existing overly permissive policies (USING (true), WITH CHECK (true),
--      or anon/public access) on private user tables so they cannot bypass rl_* per-user isolation.
--   2. Remove all user-level DELETE policies on public.papers (including rl_papers_delete_unreferenced
--      from earlier versions). Because RLS on saved_papers hides other users' rows, a user-JWT
--      DELETE policy on public.papers cannot safely prove a paper is unreferenced across all users.
--      Shared catalogue records are preserved when users remove papers from saved_papers.
--   3. Tighten paper_relationships policies so authenticated users only see/insert/delete their
--      own relationships (and legacy NULL user_id rows only when owning both linked papers).
--   4. Add non-self-referential CHECK constraints on comparisons and paper_relationships idempotently.
-- Safe to run on existing Supabase projects; does NOT drop tables or delete existing user data.

DO $$
DECLARE
    pol RECORD;
BEGIN
    -- 1. Drop only overly permissive legacy policies on private user tables (never drops rl_* policies).
    FOR pol IN
        SELECT schemaname, tablename, policyname
        FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename IN (
              'profiles',
              'saved_papers',
              'analyses',
              'collections',
              'collection_papers',
              'notes',
              'comparisons',
              'paper_relationships'
          )
          AND policyname NOT LIKE 'rl\_%' ESCAPE '\'
          AND permissive = 'PERMISSIVE'
          AND (
              COALESCE(qual, '') IN ('true', '(true)')
              OR COALESCE(with_check, '') IN ('true', '(true)')
              OR 'anon' = ANY(roles)
              OR 'public' = ANY(roles)
          )
    LOOP
        EXECUTE format(
            'DROP POLICY IF EXISTS %I ON %I.%I;',
            pol.policyname,
            pol.schemaname,
            pol.tablename
        );
    END LOOP;

    -- Remove anonymous/public policies and any user-level DELETE policies on public.papers
    FOR pol IN
        SELECT schemaname, tablename, policyname
        FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'papers'
          AND (
              cmd = 'DELETE'
              OR (
                  policyname NOT LIKE 'rl\_%' ESCAPE '\'
                  AND permissive = 'PERMISSIVE'
                  AND ('anon' = ANY(roles) OR 'public' = ANY(roles))
              )
          )
    LOOP
        EXECUTE format(
            'DROP POLICY IF EXISTS %I ON %I.%I;',
            pol.policyname,
            pol.schemaname,
            pol.tablename
        );
    END LOOP;
END $$;

-- Explicitly ensure rl_papers_delete_unreferenced is removed
DROP POLICY IF EXISTS rl_papers_delete_unreferenced ON public.papers;

-- 2. Tighten paper_relationships policies so authenticated users only see/insert/delete their own links
DROP POLICY IF EXISTS rl_relationships_select_own ON public.paper_relationships;
CREATE POLICY rl_relationships_select_own
    ON public.paper_relationships FOR SELECT TO authenticated
    USING (
        user_id = auth.uid()
        OR (
            user_id IS NULL
            AND EXISTS (SELECT 1 FROM public.saved_papers sp WHERE sp.user_id = auth.uid() AND sp.paper_id = source_paper_id)
            AND EXISTS (SELECT 1 FROM public.saved_papers sp WHERE sp.user_id = auth.uid() AND sp.paper_id = target_paper_id)
        )
    );

DROP POLICY IF EXISTS rl_relationships_insert_own ON public.paper_relationships;
CREATE POLICY rl_relationships_insert_own
    ON public.paper_relationships FOR INSERT TO authenticated
    WITH CHECK (
        user_id = auth.uid()
        AND EXISTS (SELECT 1 FROM public.saved_papers sp WHERE sp.user_id = auth.uid() AND sp.paper_id = source_paper_id)
        AND EXISTS (SELECT 1 FROM public.saved_papers sp WHERE sp.user_id = auth.uid() AND sp.paper_id = target_paper_id)
    );

DROP POLICY IF EXISTS rl_relationships_delete_own ON public.paper_relationships;
CREATE POLICY rl_relationships_delete_own
    ON public.paper_relationships FOR DELETE TO authenticated
    USING (
        user_id = auth.uid()
        OR (
            user_id IS NULL
            AND EXISTS (SELECT 1 FROM public.saved_papers sp WHERE sp.user_id = auth.uid() AND sp.paper_id = source_paper_id)
            AND EXISTS (SELECT 1 FROM public.saved_papers sp WHERE sp.user_id = auth.uid() AND sp.paper_id = target_paper_id)
        )
    );

-- 3. Add non-self-referential integrity checks idempotently
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'chk_comparisons_distinct_papers'
          AND conrelid = 'public.comparisons'::regclass
    ) THEN
        ALTER TABLE public.comparisons
            ADD CONSTRAINT chk_comparisons_distinct_papers CHECK (paper1_id <> paper2_id) NOT VALID;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'chk_relationships_distinct_papers'
          AND conrelid = 'public.paper_relationships'::regclass
    ) THEN
        ALTER TABLE public.paper_relationships
            ADD CONSTRAINT chk_relationships_distinct_papers CHECK (source_paper_id <> target_paper_id) NOT VALID;
    END IF;
END $$;
