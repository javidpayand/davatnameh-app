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
  "Cache-Control": "no-store",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: cors });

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

async function hashClientIdentifier(req: Request) {
  const forwarded = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const clientIp =
    req.headers.get("cf-connecting-ip")?.trim() ||
    req.headers.get("x-real-ip")?.trim() ||
    forwarded ||
    "unknown";
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secretKey),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(clientIp),
  );
  return Array.from(new Uint8Array(signature))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "روش درخواست پشتیبانی نمی‌شود." }, 405);

  try {
    const ipHash = await hashClientIdentifier(req);
    const { data: rateAllowed, error: rateError } = await db.rpc(
      "consume_rsvp_rate_limit",
      { p_ip_hash: ipHash },
    );
    if (rateError) {
      console.error("RSVP rate limit check failed", rateError);
      return json({ error: "سرویس ثبت پاسخ موقتاً در دسترس نیست. کمی بعد دوباره تلاش کنید." }, 503);
    }
    if (rateAllowed !== true) {
      return json({ error: "تعداد ثبت پاسخ‌ها بیش از حد مجاز است. کمی بعد دوباره تلاش کنید." }, 429);
    }

    const body = await readJsonBody(req, 8000);
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return json({ error: "ساختار اطلاعات ارسالی معتبر نیست." }, 400);
    }

    const slug = typeof body.slug === "string" ? body.slug.trim() : "";
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const phoneRaw = typeof body.phone === "string" ? body.phone.trim() : "";
    const phoneDigits = phoneRaw
      .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
      .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
      .replace(/[^0-9]/g, "");
    const phone = phoneDigits.startsWith("0098")
      ? "0" + phoneDigits.slice(4)
      : phoneDigits.startsWith("98") && phoneDigits.length >= 11
      ? "0" + phoneDigits.slice(2)
      : phoneDigits;
    const response = body.response;
    const guestsCount = Number(body.guests_count ?? 1);
    const note = typeof body.note === "string" ? body.note.trim() : "";

    if (!/^[A-Za-z0-9_-]{16,100}$/.test(slug)) {
      return json({ error: "شناسه لینک نامعتبر است." }, 400);
    }
    if (name.length < 2 || name.length > 100) {
      return json({ error: "نام باید بین ۲ تا ۱۰۰ نویسه باشد." }, 400);
    }
    if (phone.length < 7 || phone.length > 30) {
      return json({ error: "شماره همراه معتبر الزامی است." }, 400);
    }
    if (!["accepted", "declined", "maybe"].includes(response)) {
      return json({ error: "پاسخ حضور نامعتبر است." }, 400);
    }
    if (!Number.isInteger(guestsCount) || guestsCount < 0 || guestsCount > 50) {
      return json({ error: "تعداد همراهان باید بین صفر تا ۵۰ باشد." }, 400);
    }
    if (note.length > 500) {
      return json({ error: "توضیحات نباید بیش از ۵۰۰ نویسه باشد." }, 400);
    }

    const { data, error } = await db.rpc("submit_invitation_rsvp", {
      p_slug: slug,
      p_name: name,
      p_phone: phone,
      p_response: response,
      p_guests_count: guestsCount,
      p_note: note || null,
    });
    if (error) throw error;

    const result = data as {
      status?: number;
      success?: boolean;
      message?: string;
      error?: string;
    } | null;
    if (!result || !Number.isInteger(result.status)) {
      throw new Error("Unexpected RSVP database response.");
    }
    if (result.status !== 201 || result.success !== true) {
      const status = [400, 404].includes(result.status!) ? result.status! : 500;
      return json({ error: result.error || "ثبت پاسخ ناموفق بود." }, status);
    }
    return json({
      success: true,
      message: result.message || "پاسخ شما با موفقیت ثبت شد.",
    }, 201);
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
