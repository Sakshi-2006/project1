/*
# Lock down internal functions and add post_tags access rules

1. Security fixes
- REVOKE EXECUTE on the internal trigger/helper functions (apply_vote, undo_vote,
  bump_comment_count, create_profile_on_signup, is_moderator)
  from PUBLIC, anon, and authenticated. They are only invoked by triggers or
  policies internally; direct RPC calls from clients are not intended.

2. post_tags table
- RLS was enabled but no policies existed, and INSERT/DELETE were not granted,
  which broke saving tags on new posts.
- Added: public SELECT, owner-scoped INSERT/DELETE (via posts.author_id), grant
  INSERT/DELETE to authenticated.

3. Notes
- Trigger functions fire regardless of EXECUTE privilege, so revoking does not
  affect the triggers.
*/

-- internal trigger functions: no direct RPC access
REVOKE EXECUTE ON FUNCTION apply_vote() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION undo_vote() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION bump_comment_count() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION create_profile_on_signup() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION is_moderator() FROM PUBLIC, anon, authenticated;

-- post_tags policies (RLS already enabled)
DROP POLICY IF EXISTS "post_tags_select" ON post_tags;
CREATE POLICY "post_tags_select" ON post_tags FOR SELECT
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "post_tags_insert_own" ON post_tags;
CREATE POLICY "post_tags_insert_own" ON post_tags FOR INSERT
TO authenticated WITH CHECK (
  EXISTS (SELECT 1 FROM posts WHERE posts.id = post_tags.post_id AND posts.author_id = auth.uid())
);

DROP POLICY IF EXISTS "post_tags_delete_own" ON post_tags;
CREATE POLICY "post_tags_delete_own" ON post_tags FOR DELETE
TO authenticated USING (
  EXISTS (SELECT 1 FROM posts WHERE posts.id = post_tags.post_id AND posts.author_id = auth.uid())
);

GRANT INSERT, DELETE ON post_tags TO authenticated;