-- ResearchLens: Complete Idempotent Schema, Indexes, Profile Trigger, and Row Level Security
-- Safe to run on an existing or fresh Supabase PostgreSQL project.
-- Does not drop tables or delete existing user data.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Profiles
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT,
    full_name TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Auto-create profile row when a new Supabase user signs up
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    INSERT INTO public.profiles (id, email, full_name)
    VALUES (
        NEW.id,
        NEW.email,
        COALESCE(NEW.raw_user_meta_data ->> 'full_name', '')
    )
    ON CONFLICT (id) DO UPDATE
    SET email = EXCLUDED.email,
        full_name = COALESCE(NULLIF(EXCLUDED.full_name, ''), public.profiles.full_name),
        updated_at = NOW();
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 2. Shared Research Papers Catalogue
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

ALTER TABLE public.papers
    ADD COLUMN IF NOT EXISTS abstract TEXT,
    ADD COLUMN IF NOT EXISTS authors JSONB DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS doi TEXT,
    ADD COLUMN IF NOT EXISTS publication_year INTEGER,
    ADD COLUMN IF NOT EXISTS journal TEXT,
    ADD COLUMN IF NOT EXISTS paper_url TEXT,
    ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();

-- 3. User-Owned Saved Papers (Library & Bookmarks)
CREATE TABLE IF NOT EXISTS public.saved_papers (
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    paper_id UUID NOT NULL REFERENCES public.papers(id) ON DELETE CASCADE,
    saved_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, paper_id)
);

-- 4. AI Analyses
CREATE TABLE IF NOT EXISTS public.analyses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    paper_id UUID REFERENCES public.papers(id) ON DELETE SET NULL,
    research_title TEXT,
    authors JSONB NOT NULL DEFAULT '[]'::jsonb,
    abstract TEXT,
    research_problem TEXT,
    research_objectives TEXT,
    objectives TEXT,
    methodology TEXT,
    algorithms_models TEXT,
    algorithms TEXT,
    dataset TEXT,
    datasets TEXT,
    experimental_setup TEXT,
    evaluation_metrics TEXT,
    results_findings TEXT,
    results TEXT,
    limitations TEXT,
    future_scope TEXT,
    future_work TEXT,
    paper_summary TEXT,
    reproducibility_checklist JSONB NOT NULL DEFAULT '[]'::jsonb,
    reporting_completeness JSONB NOT NULL DEFAULT '{}'::jsonb,
    processing_coverage JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.analyses
    ADD COLUMN IF NOT EXISTS research_title TEXT,
    ADD COLUMN IF NOT EXISTS authors JSONB DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS abstract TEXT,
    ADD COLUMN IF NOT EXISTS research_problem TEXT,
    ADD COLUMN IF NOT EXISTS research_objectives TEXT,
    ADD COLUMN IF NOT EXISTS objectives TEXT,
    ADD COLUMN IF NOT EXISTS methodology TEXT,
    ADD COLUMN IF NOT EXISTS algorithms_models TEXT,
    ADD COLUMN IF NOT EXISTS algorithms TEXT,
    ADD COLUMN IF NOT EXISTS dataset TEXT,
    ADD COLUMN IF NOT EXISTS datasets TEXT,
    ADD COLUMN IF NOT EXISTS experimental_setup TEXT,
    ADD COLUMN IF NOT EXISTS evaluation_metrics TEXT,
    ADD COLUMN IF NOT EXISTS results_findings TEXT,
    ADD COLUMN IF NOT EXISTS results TEXT,
    ADD COLUMN IF NOT EXISTS limitations TEXT,
    ADD COLUMN IF NOT EXISTS future_scope TEXT,
    ADD COLUMN IF NOT EXISTS future_work TEXT,
    ADD COLUMN IF NOT EXISTS paper_summary TEXT,
    ADD COLUMN IF NOT EXISTS reproducibility_checklist JSONB DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS reporting_completeness JSONB DEFAULT '{}'::jsonb,
    ADD COLUMN IF NOT EXISTS processing_coverage JSONB DEFAULT '{}'::jsonb,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

-- 5. Collections & Collection Papers
CREATE TABLE IF NOT EXISTS public.collections (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    collection_name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.collections
    ADD COLUMN IF NOT EXISTS description TEXT DEFAULT '',
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

CREATE TABLE IF NOT EXISTS public.collection_papers (
    collection_id UUID NOT NULL REFERENCES public.collections(id) ON DELETE CASCADE,
    paper_id UUID NOT NULL REFERENCES public.papers(id) ON DELETE CASCADE,
    added_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (collection_id, paper_id)
);

-- 6. Research Notes
CREATE TABLE IF NOT EXISTS public.notes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    paper_id UUID NOT NULL REFERENCES public.papers(id) ON DELETE CASCADE,
    note_title TEXT NOT NULL,
    note_content TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.notes
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

-- 7. Paper Comparisons
CREATE TABLE IF NOT EXISTS public.comparisons (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    paper1_id UUID NOT NULL REFERENCES public.papers(id) ON DELETE CASCADE,
    paper2_id UUID NOT NULL REFERENCES public.papers(id) ON DELETE CASCADE,
    comparison_result JSONB NOT NULL DEFAULT '{}'::jsonb,
    similarities TEXT NOT NULL DEFAULT '',
    differences TEXT NOT NULL DEFAULT '',
    missing_information TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Paper Relationships (Knowledge Graph)
CREATE TABLE IF NOT EXISTS public.paper_relationships (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    source_paper_id UUID NOT NULL REFERENCES public.papers(id) ON DELETE CASCADE,
    target_paper_id UUID NOT NULL REFERENCES public.papers(id) ON DELETE CASCADE,
    relationship_type TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.paper_relationships
    ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;

-- Performance Indexes
CREATE INDEX IF NOT EXISTS idx_saved_papers_user_saved_at ON public.saved_papers (user_id, saved_at DESC);
CREATE INDEX IF NOT EXISTS idx_saved_papers_paper_id ON public.saved_papers (paper_id);
CREATE INDEX IF NOT EXISTS idx_analyses_user_created ON public.analyses (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_analyses_user_paper ON public.analyses (user_id, paper_id);
CREATE INDEX IF NOT EXISTS idx_collections_user ON public.collections (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_collection_papers_paper_id ON public.collection_papers (paper_id);
CREATE INDEX IF NOT EXISTS idx_notes_user_paper ON public.notes (user_id, paper_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_comparisons_user ON public.comparisons (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_relationships_source_target ON public.paper_relationships (source_paper_id, target_paper_id);
CREATE INDEX IF NOT EXISTS idx_papers_doi ON public.papers (doi) WHERE doi IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_papers_created ON public.papers (created_at DESC);

-- Clean up any legacy duplicate policy names safely
DROP POLICY IF EXISTS researchlens_authenticated_insert_papers ON public.papers;
DROP POLICY IF EXISTS researchlens_users_insert_own_saved_papers ON public.saved_papers;
DROP POLICY IF EXISTS researchlens_users_select_own_saved_papers ON public.saved_papers;

-- Enable Row Level Security on all user-facing tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.papers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saved_papers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.analyses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.collections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.collection_papers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.comparisons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.paper_relationships ENABLE ROW LEVEL SECURITY;

-- Idempotent RLS Policies
DO $$
BEGIN
    -- profiles
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'profiles' AND policyname = 'rl_profiles_select_own') THEN
        CREATE POLICY rl_profiles_select_own ON public.profiles FOR SELECT TO authenticated USING (id = auth.uid());
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'profiles' AND policyname = 'rl_profiles_update_own') THEN
        CREATE POLICY rl_profiles_update_own ON public.profiles FOR UPDATE TO authenticated USING (id = auth.uid()) WITH CHECK (id = auth.uid());
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'profiles' AND policyname = 'rl_profiles_insert_own') THEN
        CREATE POLICY rl_profiles_insert_own ON public.profiles FOR INSERT TO authenticated WITH CHECK (id = auth.uid());
    END IF;

    -- papers (shared catalogue; authenticated read/insert only; no user-level DELETE)
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'papers' AND policyname = 'rl_papers_select_authenticated') THEN
        CREATE POLICY rl_papers_select_authenticated ON public.papers FOR SELECT TO authenticated USING (true);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'papers' AND policyname = 'rl_papers_insert_authenticated') THEN
        CREATE POLICY rl_papers_insert_authenticated ON public.papers FOR INSERT TO authenticated WITH CHECK (true);
    END IF;

    -- saved_papers
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'saved_papers' AND policyname = 'rl_saved_papers_select_own') THEN
        CREATE POLICY rl_saved_papers_select_own ON public.saved_papers FOR SELECT TO authenticated USING (user_id = auth.uid());
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'saved_papers' AND policyname = 'rl_saved_papers_insert_own') THEN
        CREATE POLICY rl_saved_papers_insert_own ON public.saved_papers FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'saved_papers' AND policyname = 'rl_saved_papers_delete_own') THEN
        CREATE POLICY rl_saved_papers_delete_own ON public.saved_papers FOR DELETE TO authenticated USING (user_id = auth.uid());
    END IF;

    -- analyses
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'analyses' AND policyname = 'rl_analyses_all_own') THEN
        CREATE POLICY rl_analyses_all_own ON public.analyses FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
    END IF;

    -- collections
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'collections' AND policyname = 'rl_collections_all_own') THEN
        CREATE POLICY rl_collections_all_own ON public.collections FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
    END IF;

    -- collection_papers (owned via parent collection)
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'collection_papers' AND policyname = 'rl_collection_papers_all_own') THEN
        CREATE POLICY rl_collection_papers_all_own ON public.collection_papers FOR ALL TO authenticated
        USING (EXISTS (SELECT 1 FROM public.collections c WHERE c.id = collection_papers.collection_id AND c.user_id = auth.uid()))
        WITH CHECK (EXISTS (SELECT 1 FROM public.collections c WHERE c.id = collection_papers.collection_id AND c.user_id = auth.uid()));
    END IF;

    -- notes
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'notes' AND policyname = 'rl_notes_all_own') THEN
        CREATE POLICY rl_notes_all_own ON public.notes FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
    END IF;

    -- comparisons
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'comparisons' AND policyname = 'rl_comparisons_all_own') THEN
        CREATE POLICY rl_comparisons_all_own ON public.comparisons FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
    END IF;

    -- paper_relationships (owned via saved_papers for source and target)
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'paper_relationships' AND policyname = 'rl_relationships_select_own') THEN
        CREATE POLICY rl_relationships_select_own ON public.paper_relationships FOR SELECT TO authenticated
        USING (
            (user_id = auth.uid() OR user_id IS NULL)
            AND EXISTS (SELECT 1 FROM public.saved_papers sp WHERE sp.user_id = auth.uid() AND sp.paper_id = source_paper_id)
            AND EXISTS (SELECT 1 FROM public.saved_papers sp WHERE sp.user_id = auth.uid() AND sp.paper_id = target_paper_id)
        );
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'paper_relationships' AND policyname = 'rl_relationships_insert_own') THEN
        CREATE POLICY rl_relationships_insert_own ON public.paper_relationships FOR INSERT TO authenticated
        WITH CHECK (
            (user_id = auth.uid() OR user_id IS NULL)
            AND EXISTS (SELECT 1 FROM public.saved_papers sp WHERE sp.user_id = auth.uid() AND sp.paper_id = source_paper_id)
            AND EXISTS (SELECT 1 FROM public.saved_papers sp WHERE sp.user_id = auth.uid() AND sp.paper_id = target_paper_id)
        );
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'paper_relationships' AND policyname = 'rl_relationships_delete_own') THEN
        CREATE POLICY rl_relationships_delete_own ON public.paper_relationships FOR DELETE TO authenticated
        USING (
            user_id = auth.uid()
            OR (
                user_id IS NULL
                AND EXISTS (SELECT 1 FROM public.saved_papers sp WHERE sp.user_id = auth.uid() AND sp.paper_id = source_paper_id)
            )
        );
    END IF;
END $$;
