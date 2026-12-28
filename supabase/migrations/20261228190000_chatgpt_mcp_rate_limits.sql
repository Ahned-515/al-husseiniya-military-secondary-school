create table if not exists public.chatgpt_mcp_rate_limits (
  user_id uuid not null,
  action text not null check (action in ('classes', 'attendance_report')),
  window_started_at timestamptz not null,
  request_count integer not null check (request_count > 0),
  primary key (user_id, action)
);

alter table public.chatgpt_mcp_rate_limits enable row level security;
revoke all on table public.chatgpt_mcp_rate_limits from public, anon, authenticated;
grant all on table public.chatgpt_mcp_rate_limits to service_role;

create or replace function public.consume_chatgpt_mcp_rate_limit(
  p_user_id uuid,
  p_action text,
  p_limit integer default 30,
  p_window_seconds integer default 60
)
returns table (allowed boolean, retry_after_seconds integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := clock_timestamp();
  v_started timestamptz;
  v_count integer;
  v_retry integer;
begin
  if p_user_id is null
    or p_action is null
    or p_action not in ('classes', 'attendance_report')
    or p_limit < 1 or p_limit > 120
    or p_window_seconds < 1 or p_window_seconds > 3600 then
    raise exception 'Invalid rate limit parameters';
  end if;

  insert into public.chatgpt_mcp_rate_limits as limits
    (user_id, action, window_started_at, request_count)
  values (p_user_id, p_action, v_now, 1)
  on conflict (user_id, action) do update
    set window_started_at = case
          when limits.window_started_at + make_interval(secs => p_window_seconds) <= v_now
            then v_now
          else limits.window_started_at
        end,
        request_count = case
          when limits.window_started_at + make_interval(secs => p_window_seconds) <= v_now
            then 1
          else limits.request_count + 1
        end
  returning chatgpt_mcp_rate_limits.window_started_at,
            chatgpt_mcp_rate_limits.request_count
  into v_started, v_count;

  v_retry := greatest(
    1,
    ceil(extract(epoch from (v_started + make_interval(secs => p_window_seconds) - v_now)))::integer
  );

  return query select (v_count <= p_limit), v_retry;
end;
$$;

revoke all on function public.consume_chatgpt_mcp_rate_limit(uuid, text, integer, integer)
  from public, anon, authenticated;
grant execute on function public.consume_chatgpt_mcp_rate_limit(uuid, text, integer, integer)
  to service_role;
