import { createClient } from "npm:@supabase/supabase-js@2.95.0";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const secretMap = Deno.env.get("SUPABASE_SECRET_KEYS");
const secretKey = (secretMap ? JSON.parse(secretMap).default : undefined) || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
if (!SUPABASE_URL || !secretKey) throw new Error("Supabase server credentials are not configured.");

const db = createClient(SUPABASE_URL, secretKey, {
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
  if (req.method !== "GET") return json({ error: "روش درخواست پشتیبانی نمی‌شود." }, 405);
  if (rateLimited(req, 40)) return json({ error: "تعداد درخواست‌ها بیش از حد مجاز است. کمی بعد دوباره تلاش کنید." }, 429);
  const slug = new URL(req.url).searchParams.get("slug")?.trim() || "";
  if (!/^[A-Za-z0-9_-]{16,100}$/.test(slug)) return json({ error: "شناسه لینک نامعتبر است." }, 400);
  try {
    const resolved = await resolvePublishedLink(slug);
    if (resolved.error) return json({ error: resolved.error }, 404);
    const invitation = resolved.invitation!;
    const [{ data: design, error: designError }, templateResult] = await Promise.all([
      db.from("invitation_designs").select("design_json, version, updated_at").eq("invitation_id", invitation.id).maybeSingle(),
      invitation.template_id
        ? db.from("invitation_templates").select("title, thumbnail, design_schema").eq("id", invitation.template_id).eq("is_active", true).maybeSingle()
        : Promise.resolve({ data: null, error: null }),
    ]);
    if (designError) throw designError;
    const publicDesign = design?.design_json && typeof design.design_json === "object" ? { ...design.design_json } : {};
    const imagePath = typeof publicDesign.background_image_path === "string" ? publicDesign.background_image_path : "";
    if (imagePath.startsWith(`${invitation.id}/`) && !imagePath.includes("..")) {
      const { data: signedImage } = await db.storage.from("invitation-backgrounds").createSignedUrl(imagePath, 86400);
      if (signedImage?.signedUrl) publicDesign.background_image_signed_url = signedImage.signedUrl;
    }
    return json({
      invitation: { title: invitation.title, published_at: invitation.published_at },
      design: publicDesign,
      design_version: design?.version ?? 1,
      template: templateResult.data ? {
        title: templateResult.data.title,
        thumbnail: templateResult.data.thumbnail,
        design_schema: templateResult.data.design_schema,
      } : null,
    });
  } catch (error) {
    console.error("public-invitation error", error);
    return json({ error: "دریافت دعوت‌نامه با خطا مواجه شد." }, 500);
  }
});