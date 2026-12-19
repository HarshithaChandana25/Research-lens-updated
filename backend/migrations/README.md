# Supabase Migrations Execution Order

Run these four idempotent SQL files in exact order inside **Supabase Dashboard → SQL Editor**:

1. `001_align_analyses_schema.sql` — Ensures `public.papers` and `public.analyses` exist and aligns all Gemini analysis columns.
2. `002_papers_insert_policies.sql` — Ensures `public.papers` and `public.saved_papers` exist, enables RLS, removes legacy duplicate `researchlens_*` policy names if present, and applies canonical `rl_*` policies for library inserts/selects.
3. `003_complete_schema_and_rls.sql` — Ensures all 9 tables (`profiles`, `papers`, `saved_papers`, `analyses`, `collections`, `collection_papers`, `notes`, `comparisons`, `paper_relationships`), foreign keys, performance indexes, `handle_new_user()` trigger, and complete non-duplicate `rl_*` Row Level Security policies exist (with no user-level `DELETE` policy on shared `public.papers`).
4. `004_harden_rls_and_paper_deletion.sql` — Safely drops any pre-existing overly permissive (`true`/`anon`/`public`) legacy policies on private tables, removes any user-level `DELETE` policy on shared `public.papers` (including `rl_papers_delete_unreferenced` if previously applied), tightens `paper_relationships` ownership, and adds non-self-referential check constraints.

All four migrations preserve existing user data and never drop tables.
