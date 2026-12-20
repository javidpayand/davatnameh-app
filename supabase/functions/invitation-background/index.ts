import { createClient } from "npm:@supabase/supabase-js@2.95.0";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const secretMap = Deno.env.get("SUPABASE_SECRET_KEYS");
const secretKey = (secretMap ? JSON.parse(secretMap).default : undefined) || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
if (!SUPABASE_URL || !secretKey) throw new Error("Supabase server credentials are not configured.");
const db = createClient(SUPABASE_URL, secretKey, { auth: { persistSession: false, autoRefreshToken: false } });
const APP_ORIGIN = "https://davatnameh-app.jpayand.workers.dev";
const corsHeaders = (req: Request) => {
  const headers = new Headers({
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Max-Age": "86400",
    "Content-Type": "application/json; charset=utf-8",
    "Vary": "Origin",
  });
  if (req.headers.get("origin") === APP_ORIGIN) headers.set("Access-Control-Allow-Origin", APP_ORIGIN);
  return headers;
};
const json = (req: Request, body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: corsHeaders(req) });
const allowedTypes: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
class BodyTooLargeError extends Error {}
async function readBodyLimited(req: Request, maxBytes: number): Promise<string> {
  const declared = Number(req.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > maxBytes) throw new BodyTooLargeError();
  if (!req.body) return "";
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
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return new TextDecoder().decode(bytes);
}
function isSafeObjectPath(path: string, invitationId: string): boolean {
  if (path.length > 512 || path.includes("\\") || path.includes("%") || path.includes("\0")) return false;
  const parts = path.split("/");
  return parts.length === 3 &&
    parts[0] === invitationId &&
    UUID_RE.test(parts[1]) &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(?:jpg|png|webp)$/i.test(parts[2]);
}

async function authorizeInvitation(req: Request, invitationId: string) {
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!token) return { error: "برای این عملیات باید وارد حساب شوید.", status: 401 as const };
  const { data: auth, error: authError } = await db.auth.getUser(token);
  if (authError || !auth?.user) return { error: "نشست کاربری معتبر نیست؛ دوباره وارد شوید.", status: 401 as const };
  const { data: invitation, error } = await db.from("invitations")
    .select("id,owner_id,organization_id")
    .eq("id", invitationId).maybeSingle();
  if (error || !invitation) return { error: "دعوت‌نامه پیدا نشد.", status: 404 as const };
  const { data: roleRow } = await db.from("user_roles").select("role").eq("user_id", auth.user.id).maybeSingle();
  let allowed = roleRow?.role === "super_admin" || invitation.owner_id === auth.user.id;
  if (!allowed && invitation.organization_id) {
    const { data: membership } = await db.from("organization_members").select("id")
      .eq("organization_id", invitation.organization_id).eq("user_id", auth.user.id)
      .eq("status", "active").in("member_role", ["owner", "manager", "editor"]).maybeSingle();
    allowed = !!membership;
  }
  if (!allowed) return { error: "شما اجازه ویرایش این دعوت‌نامه را ندارید.", status: 403 as const };
  return { user: auth.user, invitation };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    const origin = req.headers.get("origin");
    if (origin && origin !== APP_ORIGIN) return new Response(null, { status: 403, headers: { "Vary": "Origin" } });
    return new Response(null, { status: 204, headers: corsHeaders(req) });
  }
  if (req.method !== "POST") return json(req, { error: "روش درخواست پشتیبانی نمی‌شود." }, 405);
  try {
    const raw = await readBodyLimited(req, 16 * 1024);
    const body = JSON.parse(raw || "{}");
    const action = String(body?.action || "");
    const invitationId = String(body?.invitation_id || "");
    if (!UUID_RE.test(invitationId)) return json(req, { error: "شناسه دعوت‌نامه نامعتبر است." }, 400);
    const access = await authorizeInvitation(req, invitationId);
    if ("error" in access) return json(req, { error: access.error }, access.status);
    if (action === "create-upload") {
      const contentType = String(body?.content_type || "").toLowerCase();
      const extension = allowedTypes[contentType];
      if (!extension) return json(req, { error: "فقط تصاویر JPG، PNG و WebP پذیرفته می‌شوند." }, 415);
      const path = `${invitationId}/${access.user.id}/${crypto.randomUUID()}.${extension}`;
      const { data, error } = await db.storage.from("invitation-backgrounds").createSignedUploadUrl(path, { upsert: false });
      if (error || !data) throw error || new Error("ساخت لینک بارگذاری ممکن نشد.");
      return json(req, { path, token: data.token, signedUrl: data.signedUrl });
    }
    if (action === "signed-view") {
      const path = String(body?.path || "");
      if (!isSafeObjectPath(path, invitationId)) return json(req, { error: "مسیر تصویر نامعتبر است." }, 400);
      const { data, error } = await db.storage.from("invitation-backgrounds").createSignedUrl(path, 86400);
      if (error || !data) throw error || new Error("ساخت لینک نمایش تصویر ممکن نشد.");
      return json(req, { signedUrl: data.signedUrl });
    }
    if (action === "delete-file") {
      const path = String(body?.path || "");
      if (!isSafeObjectPath(path, invitationId)) return json(req, { error: "مسیر تصویر نامعتبر است." }, 400);
      const { error } = await db.storage.from("invitation-backgrounds").remove([path]);
      if (error) throw error;
      return json(req, { deleted: true });
    }
    return json(req, { error: "عملیات درخواستی معتبر نیست." }, 400);
  } catch (error) {
    if (error instanceof BodyTooLargeError) return json(req, { error: "درخواست بیش از اندازه بزرگ است." }, 413);
    console.error("invitation-background error", error);
    return json(req, { error: "عملیات تصویر ناموفق بود. لطفاً دوباره تلاش کنید." }, 500);
  }
});