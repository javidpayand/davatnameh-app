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

class BodyTooLargeError extends Error {}

async function readJsonBody(req: Request, maxBytes: number) {
  const declaredLength = Number(req.headers.get("content-length") || "0");
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
    throw new BodyTooLargeError();
  }
  if (!req.body) throw new SyntaxError("Request body is empty.");
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new BodyTooLargeError();
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return JSON.parse(new TextDecoder().decode(bytes));
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "روش درخواست پشتیبانی نمی‌شود." }, 405);
  if (rateLimited(req, 8)) return json({ error: "تعداد ثبت پاسخ‌ها بیش از حد مجاز است. کمی بعد دوباره تلاش کنید." }, 429);
  try {
    const body = await readJsonBody(req, 8000);
    const slug = typeof body.slug === "string" ? body.slug.trim() : "";
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const phoneRaw = typeof body.phone === "string" ? body.phone.trim() : "";
    const phoneDigits = phoneRaw.replace(/[۰-۹]/g, d => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[٠-٩]/g, d => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[^0-9]/g, "");
    const phone = phoneDigits.startsWith("0098") ? "0" + phoneDigits.slice(4) : phoneDigits.startsWith("98") && phoneDigits.length >= 11 ? "0" + phoneDigits.slice(2) : phoneDigits;
    const response = body.response;
    const guestsCount = Number(body.guests_count ?? 1);
    const note = typeof body.note === "string" ? body.note.trim() : "";
    if (!/^[A-Za-z0-9_-]{16,100}$/.test(slug)) return json({ error: "شناسه لینک نامعتبر است." }, 400);
    if (name.length < 2 || name.length > 100) return json({ error: "نام باید بین ۲ تا ۱۰۰ نویسه باشد." }, 400);
    if (phone.length < 7 || phone.length > 30) return json({ error: "شماره همراه معتبر الزامی است." }, 400);
    if (!["accepted", "declined", "maybe"].includes(response)) return json({ error: "پاسخ حضور نامعتبر است." }, 400);
    if (!Number.isInteger(guestsCount) || guestsCount < 0 || guestsCount > 50) return json({ error: "تعداد همراهان باید بین صفر تا ۵۰ باشد." }, 400);
    if (note.length > 500) return json({ error: "توضیحات نباید بیش از ۵۰۰ نویسه باشد." }, 400);

    const resolved = await resolvePublishedLink(slug);
    if (resolved.error) return json({ error: resolved.error }, 404);
    const invitationId = resolved.invitation!.id;
    const { data: recipient, error: recipientError } = await db.from("invitation_recipients")
      .select("id").eq("invitation_id", invitationId).eq("phone", phone).maybeSingle();
    if (recipientError) throw recipientError;
    const { data: guest, error: guestError } = await db.from("invitation_guests")
      .insert({ invitation_id: invitationId, name, phone, recipient_id: recipient?.id ?? null })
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
    if (error instanceof BodyTooLargeError) {
      return json({ error: "حجم اطلاعات ارسالی بیش از حد مجاز است." }, 413);
    }
    if (error instanceof SyntaxError) {
      return json({ error: "ساختار اطلاعات ارسالی معتبر نیست." }, 400);
    }
    console.error("submit-invitation-rsvp error", error);
    return json({ error: "ثبت پاسخ با خطا مواجه شد. لطفاً دوباره تلاش کنید." }, 500);
  }
});
