-- Return the signed-in member's inbox in one RLS-respecting query.
-- SECURITY INVOKER is intentional: underlying table grants and RLS remain in force.

CREATE OR REPLACE FUNCTION public.get_school_forum_inbox()
RETURNS TABLE (
  id uuid,
  participant_a uuid,
  participant_b uuid,
  participant_a_name text,
  participant_b_name text,
  last_message_at timestamptz,
  last_message_body text
)
LANGUAGE sql
STABLE
SET search_path TO ''
AS $function$
  SELECT
    c.id,
    c.participant_a,
    c.participant_b,
    c.participant_a_name,
    c.participant_b_name,
    c.last_message_at,
    latest.body AS last_message_body
  FROM public.school_forum_conversations c
  LEFT JOIN LATERAL (
    SELECT dm.body
    FROM public.school_forum_direct_messages dm
    WHERE dm.conversation_id = c.id
    ORDER BY dm.created_at DESC
    LIMIT 1
  ) latest ON true
  WHERE (SELECT auth.uid()) IN (c.participant_a, c.participant_b)
  ORDER BY c.last_message_at DESC NULLS LAST
  LIMIT 80;
$function$;

REVOKE ALL ON FUNCTION public.get_school_forum_inbox() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_school_forum_inbox() FROM anon;
GRANT EXECUTE ON FUNCTION public.get_school_forum_inbox() TO authenticated;
