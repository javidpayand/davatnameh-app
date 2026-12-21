CREATE SCHEMA IF NOT EXISTS private;

CREATE TABLE IF NOT EXISTS private.rsvp_rate_limits (
  ip_hash text PRIMARY KEY
    CHECK (ip_hash ~ '^[0-9a-f]{64}$'),
  window_started_at timestamptz NOT NULL,
  request_count integer NOT NULL CHECK (request_count > 0),
  updated_at timestamptz NOT NULL
);

CREATE INDEX IF NOT EXISTS rsvp_rate_limits_updated_at_idx
  ON private.rsvp_rate_limits (updated_at);

REVOKE ALL ON TABLE private.rsvp_rate_limits FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA private TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE private.rsvp_rate_limits TO service_role;

CREATE OR REPLACE FUNCTION public.consume_rsvp_rate_limit(p_ip_hash text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
  v_count integer;
  v_now timestamptz := pg_catalog.clock_timestamp();
BEGIN
  IF p_ip_hash IS NULL OR p_ip_hash !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'Invalid RSVP rate limit key' USING ERRCODE = '22023';
  END IF;

  INSERT INTO private.rsvp_rate_limits (ip_hash, window_started_at, request_count, updated_at)
  VALUES (p_ip_hash, v_now, 1, v_now)
  ON CONFLICT (ip_hash) DO UPDATE
  SET
    window_started_at = CASE
      WHEN private.rsvp_rate_limits.window_started_at <= v_now - interval '60 seconds'
        THEN v_now
      ELSE private.rsvp_rate_limits.window_started_at
    END,
    request_count = CASE
      WHEN private.rsvp_rate_limits.window_started_at <= v_now - interval '60 seconds'
        THEN 1
      ELSE private.rsvp_rate_limits.request_count + 1
    END,
    updated_at = v_now
  RETURNING request_count INTO v_count;

  IF pg_catalog.random() < 0.01 THEN
    DELETE FROM private.rsvp_rate_limits
    WHERE updated_at < v_now - interval '7 days';
  END IF;

  RETURN v_count <= 8;
END;
$function$;

REVOKE ALL ON FUNCTION public.consume_rsvp_rate_limit(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_rsvp_rate_limit(text) TO service_role;

CREATE OR REPLACE FUNCTION public.submit_invitation_rsvp(
  p_slug text,
  p_name text,
  p_phone text,
  p_response text,
  p_guests_count integer,
  p_note text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
  v_invitation_id uuid;
  v_recipient_id uuid;
  v_guest_id uuid;
BEGIN
  IF p_slug IS NULL OR p_slug !~ '^[A-Za-z0-9_-]{16,100}$' THEN
    RETURN pg_catalog.jsonb_build_object('status', 400, 'error', 'شناسه لینک نامعتبر است.');
  END IF;
  IF p_name IS NULL OR pg_catalog.char_length(pg_catalog.btrim(p_name)) < 2
     OR pg_catalog.char_length(pg_catalog.btrim(p_name)) > 100 THEN
    RETURN pg_catalog.jsonb_build_object('status', 400, 'error', 'نام باید بین ۲ تا ۱۰۰ نویسه باشد.');
  END IF;
  IF p_phone IS NULL OR pg_catalog.char_length(pg_catalog.btrim(p_phone)) < 7
     OR pg_catalog.char_length(pg_catalog.btrim(p_phone)) > 30 THEN
    RETURN pg_catalog.jsonb_build_object('status', 400, 'error', 'شماره همراه معتبر الزامی است.');
  END IF;
  IF p_response IS NULL OR p_response NOT IN ('accepted', 'declined', 'maybe') THEN
    RETURN pg_catalog.jsonb_build_object('status', 400, 'error', 'پاسخ حضور نامعتبر است.');
  END IF;
  IF p_guests_count IS NULL OR p_guests_count < 0 OR p_guests_count > 50 THEN
    RETURN pg_catalog.jsonb_build_object('status', 400, 'error', 'تعداد همراهان باید بین صفر تا ۵۰ باشد.');
  END IF;
  IF p_note IS NOT NULL AND pg_catalog.char_length(p_note) > 500 THEN
    RETURN pg_catalog.jsonb_build_object('status', 400, 'error', 'توضیحات نباید بیش از ۵۰۰ نویسه باشد.');
  END IF;

  SELECT l.invitation_id
    INTO v_invitation_id
  FROM public.invitation_links AS l
  JOIN public.invitations AS i ON i.id = l.invitation_id
  WHERE l.slug = p_slug
    AND l.is_active = true
    AND (l.expires_at IS NULL OR l.expires_at > pg_catalog.now())
    AND i.status = 'published'
  LIMIT 1;

  IF v_invitation_id IS NULL THEN
    RETURN pg_catalog.jsonb_build_object('status', 404, 'error', 'لینک دعوت‌نامه معتبر یا فعال نیست، یا دعوت‌نامه منتشر نشده است.');
  END IF;

  SELECT r.id
    INTO v_recipient_id
  FROM public.invitation_recipients AS r
  WHERE r.invitation_id = v_invitation_id
    AND r.phone = p_phone
  LIMIT 1;

  INSERT INTO public.invitation_guests (invitation_id, name, phone, recipient_id)
  VALUES (v_invitation_id, pg_catalog.btrim(p_name), p_phone, v_recipient_id)
  RETURNING id INTO v_guest_id;

  INSERT INTO public.invitation_rsvps (
    invitation_id, guest_id, response, guests_count, note
  )
  VALUES (
    v_invitation_id, v_guest_id, p_response, p_guests_count,
    NULLIF(pg_catalog.btrim(COALESCE(p_note, '')), '')
  );

  RETURN pg_catalog.jsonb_build_object(
    'status', 201,
    'success', true,
    'message', 'پاسخ شما با موفقیت ثبت شد.'
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.submit_invitation_rsvp(text, text, text, text, integer, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_invitation_rsvp(text, text, text, text, integer, text)
  TO service_role;

COMMENT ON TABLE private.rsvp_rate_limits IS
  'Stores hashed client identifiers for shared, time-windowed public RSVP rate limiting. Raw IP addresses are not stored.';
