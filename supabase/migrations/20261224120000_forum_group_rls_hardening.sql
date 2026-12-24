-- Enforce class-group visibility and ownership even when permissive policies overlap.
-- This migration only changes RLS policies; it does not alter or delete school data.

DROP POLICY IF EXISTS "Forum message visibility must match class scope" ON public.school_forum_messages;
CREATE POLICY "Forum message visibility must match class scope"
ON public.school_forum_messages
AS RESTRICTIVE
FOR SELECT
TO authenticated
USING (
  private.can_access_forum_message_scope(class_group_id, parent_id)
  OR (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
);

DROP POLICY IF EXISTS "Forum message inserts must match class scope" ON public.school_forum_messages;
CREATE POLICY "Forum message inserts must match class scope"
ON public.school_forum_messages
AS RESTRICTIVE
FOR INSERT
TO authenticated
WITH CHECK (
  private.can_access_forum_message_scope(class_group_id, parent_id)
  OR (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
);

DROP POLICY IF EXISTS "Only authors and admins may delete forum messages" ON public.school_forum_messages;
CREATE POLICY "Only authors and admins may delete forum messages"
ON public.school_forum_messages
AS RESTRICTIVE
FOR DELETE
TO authenticated
USING (
  user_id = (SELECT auth.uid())
  OR (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
);
