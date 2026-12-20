import { createClient } from "npm:@supabase/supabase-js@2.95.0";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const secretMap = Deno.env.get("SUPABASE_SECRET_KEYS");
const secretKey = (secretMap ? JSON.parse(secretMap).default : undefined) || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
if (!SUPABASE_URL || !secretKey) throw new Error("Supabase server credentials are not configured.");
const db = createClient(SUPABASE_URL, secretKey, { auth: { persistSession: false, autoRefreshToken: false } });
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Max-Age": "86400",
  "Content-Type": "application/json; charset=utf-8",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: cors });
const allowedTypes: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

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
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "روش درخواست پشتیبانی نمی‌شود." }, 405);
  try {
    const body = await req.json();
    const action = String(body?.action || "");
    const invitationId = String(body?.invitation_id || "");
    if (!/^[0-9a-f-]{36}$/i.test(invitationId)) return json({ error: "شناسه دعوت‌نامه نامعتبر است." }, 400);
    const access = await authorizeInvitation(req, invitationId);
    if ("error" in access) return json({ error: access.error }, access.status);
    if (action === "create-upload") {
      const contentType = String(body?.content_type || "").toLowerCase();
      const extension = allowedTypes[contentType];
      if (!extension) return json({ error: "فقط تصاویر JPG، PNG و WebP پذیرفته می‌شوند." }, 415);
      const path = `${invitationId}/${access.user.id}/${crypto.randomUUID()}.${extension}`;
      const { data, error } = await db.storage.from("invitation-backgrounds").createSignedUploadUrl(path, { upsert: false });
      if (error || !data) throw error || new Error("ساخت لینک بارگذاری ممکن نشد.");
      return json({ path, token: data.token, signedUrl: data.signedUrl });
    }
    if (action === "signed-view") {
      const path = String(body?.path || "");
      if (!path.startsWith(`${invitationId}/`) || path.includes("..")) return json({ error: "مسیر تصویر نامعتبر است." }, 400);
      const { data, error } = await db.storage.from("invitation-backgrounds").createSignedUrl(path, 86400);
      if (error || !data) throw error || new Error("ساخت لینک نمایش تصویر ممکن نشد.");
      return json({ signedUrl: data.signedUrl });
    }
    if (action === "delete-file") {
      const path = String(body?.path || "");
      if (!path.startsWith(`${invitationId}/`) || path.includes("..")) return json({ error: "مسیر تصویر نامعتبر است." }, 400);
      const { error } = await db.storage.from("invitation-backgrounds").remove([path]);
      if (error) throw error;
      return json({ deleted: true });
    }
    return json({ error: "عملیات درخواستی معتبر نیست." }, 400);
  } catch (error) {
    console.error("invitation-background error", error);
    return json({ error: error instanceof Error ? error.message : "عملیات تصویر ناموفق بود." }, 500);
  }
});