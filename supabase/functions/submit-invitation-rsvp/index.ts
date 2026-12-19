import { createClient } from "npm:@supabase/supabase-js@2.95.0";

const URL = Deno.env.get("SUPABASE_URL")!;
const secretMap = Deno.env.get("SUPABASE_SECRET_KEYS");
const secretKey = secretMap ? JSON.parse(secretMap).default : Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
if (!URL || !secretKey) throw new Error("Supabase server credentials are not configured.");

const db = createClient(URL, secretKey, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Max-Age": "86400",
  "Content-Type": "application/json; charset=utf-8",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: cors });
const limits = new Map<string, { count: number; start: number }>();
function rateLimited(req: Request, max = 20) {
  const ip = (req.headers.get("x-forwarded-for") || "unknown").split(",")[0].trim();
  const now = Date.now();
  const old = limits.get(ip);
  if (!old || now - old.start > 60_000) {
    limits.set(ip, { count: 1, start: now });
    return false;
  }
  old.count += 1;
  return old.count > max;
}
async function resolvePublishedLink(slug: string) {
  const { data: link, error: linkError } = await db
    .from("invitation_links")
    .select("id, invitation_id, is_active, expires_at")
    .eq("slug", slug)
    .maybeSingle();
  if (linkError || !link || !link.is_active) return { error: "لینک دعوت‌نامه معتبر یا فعال نیست." };
  if (link.expires_at && new Date(link.expires_at).getTime() <= Date.now())
    return { error: "مهلت اعتبار این لینک به پایان رسیده است." };
  const { data: invitation, error: invitationError } = await db
    .from("invitations")
    .select("id, title, status, published_at, template_id")
    .eq("id", link.invitation_id)
    .eq("status", "published")
    .maybeSingle();
  if (invitationError || !invitation) return { error: "این دعوت‌نامه منتشر نشده یا در دسترس نیست." };
  return { link, invitation };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "روش درخواست پشتیبانی نمی‌شود." }, 405);
  if (rateLimited(req, 8)) return json({ error: "تعداد ثبت پاسخ‌ها بیش از حد مجاز است. کمی بعد دوباره تلاش کنید." }, 429);
  const length = Number(req.headers.get("content-length") || "0");
  if (length > 8000) return json({ error: "حجم اطلاعات ارسالی بیش از حد مجاز است." }, 413);
  try {
    const body = await req.json();
    const slug = typeof body.slug === "string" ? body.slug.trim() : "";
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const phone = typeof body.phone === "string" ? body.phone.trim() : "";
    const response = body.response;
    const guestsCount = Number(body.guests_count ?? 1);
    const note = typeof body.note === "string" ? body.note.trim() : "";
    if (!/^[A-Za-z0-9_-]{16,100}$/.test(slug)) return json({ error: "شناسه لینک نامعتبر است." }, 400);
    if (name.length < 2 || name.length > 100) return json({ error: "نام باید بین ۲ تا ۱۰۰ نویسه باشد." }, 400);
    if (phone.length > 30) return json({ error: "شماره همراه نامعتبر است." }, 400);
    if (!["accepted", "declined", "maybe"].includes(response)) return json({ error: "پاسخ حضور نامعتبر است." }, 400);
    if (!Number.isInteger(guestsCount) || guestsCount < 0 || guestsCount > 50) return json({ error: "تعداد همراهان باید بین صفر تا ۵۰ باشد." }, 400);
    if (note.length > 500) return json({ error: "توضیحات نباید بیش از ۵۰۰ نویسه باشد." }, 400);

    const resolved = await resolvePublishedLink(slug);
    if (resolved.error) return json({ error: resolved.error }, 404);
    const invitationId = resolved.invitation!.id;
    const { data: guest, error: guestError } = await db.from("invitation_guests")
      .insert({ invitation_id: invitationId, name, phone: phone || null })
      .select("id").single();
    if (guestError || !guest) throw guestError || new Error("Guest record was not created.");

    const { error: rsvpError } = await db.from("invitation_rsvps").insert({
      invitation_id: invitationId,
      guest_id: guest.id,
      response,
      guests_count: guestsCount,
      note: note || null,
    });
    if (rsvpError) {
      await db.from("invitation_guests").delete().eq("id", guest.id).eq("invitation_id", invitationId);
      throw rsvpError;
    }
    return json({ success: true, message: "پاسخ شما با موفقیت ثبت شد." }, 201);
  } catch (error) {
    console.error("submit-invitation-rsvp error", error);
    return json({ error: "ثبت پاسخ با خطا مواجه شد. لطفاً دوباره تلاش کنید." }, 500);
  }
});
