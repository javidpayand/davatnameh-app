import { createClient } from "npm:@supabase/supabase-js@2.95.0";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const secretMap = Deno.env.get("SUPABASE_SECRET_KEYS");
const serviceKey = (secretMap ? JSON.parse(secretMap).default : undefined) || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
if (!SUPABASE_URL || !serviceKey) throw new Error("Supabase server credentials are not configured.");
const adminDb = createClient(SUPABASE_URL, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
const APP_URL = "https://davatnameh-app.jpayand.workers.dev";
const PERMISSIONS = new Set(["dashboard","workspace","card","rsvp"]);
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Max-Age": "86400", "Content-Type": "application/json; charset=utf-8" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: cors });
async function requireSuperAdmin(req: Request) {
 const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
 if (!token) return { error: "برای مدیریت کاربران وارد حساب سوپر مدیر شوید.", status: 401 as const };
 const { data: auth, error: authError } = await adminDb.auth.getUser(token);
 if (authError || !auth?.user) return { error: "نشست کاربری معتبر نیست.", status: 401 as const };
 const { data: role, error } = await adminDb.from("user_roles").select("role").eq("user_id", auth.user.id).maybeSingle();
 if (error || role?.role !== "super_admin") return { error: "این عملیات فقط برای سوپر مدیر مجاز است.", status: 403 as const };
 return { user: auth.user };
}
Deno.serve(async (req: Request) => {
 if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
 if (req.method !== "POST") return json({ error: "روش درخواست پشتیبانی نمی‌شود." }, 405);
 try {
  const access = await requireSuperAdmin(req); if ("error" in access) return json({ error: access.error }, access.status);
  const raw = await req.text(); if (raw.length > 12000) return json({ error: "درخواست بیش از اندازه بزرگ است." }, 413);
  const body = JSON.parse(raw || "{}"); const action = String(body.action || "");
  if (action === "list") {
   const page = Math.max(1, Math.min(20, Number(body.page) || 1));
   const { data, error } = await adminDb.auth.admin.listUsers({ page, perPage: 200 }); if (error) throw error;
   const users = data.users || [], ids = users.map(u => u.id);
   const [pr, rr, pp] = await Promise.all([
    ids.length ? adminDb.from("profiles").select("user_id,full_name,phone").in("user_id", ids) : Promise.resolve({ data: [], error: null }),
    ids.length ? adminDb.from("user_roles").select("user_id,role").in("user_id", ids) : Promise.resolve({ data: [], error: null }),
    ids.length ? adminDb.from("user_permissions").select("user_id,permission_code,is_allowed").in("user_id", ids) : Promise.resolve({ data: [], error: null })
   ]);
   if (pr.error) throw pr.error; if (rr.error) throw rr.error; if (pp.error) throw pp.error;
   const pm = new Map((pr.data || []).map(p => [p.user_id, p]));
   const rm = new Map((rr.data || []).map(r => [r.user_id, r.role]));
   const permissions = new Map<string, Record<string, boolean>>();
   for (const p of pp.data || []) { const m = permissions.get(p.user_id) || {}; m[p.permission_code] = p.is_allowed; permissions.set(p.user_id, m); }
   return json({ users: users.map(u => ({ id:u.id,email:u.email||"",full_name:pm.get(u.id)?.full_name||u.user_metadata?.full_name||"",phone:pm.get(u.id)?.phone||"",role:rm.get(u.id)||"user",permissions:permissions.get(u.id)||{},created_at:u.created_at,last_sign_in_at:u.last_sign_in_at||null,banned_until:u.banned_until||null,email_confirmed_at:u.email_confirmed_at||null })), page, has_more: users.length === 200 });
  }
  const userId = String(body.user_id || "");
  if (!/^[0-9a-f-]{36}$/i.test(userId)) return json({ error: "شناسه کاربر معتبر نیست." }, 400);
  if (userId === access.user.id) return json({ error: "برای جلوگیری از قفل‌شدن حساب، امکان تغییر یا حذف حساب سوپر مدیر واردشده وجود ندارد." }, 400);
  const { data: targetRole, error: targetRoleError } = await adminDb.from("user_roles").select("role").eq("user_id", userId).maybeSingle();
  if (targetRoleError) throw targetRoleError;
  if (targetRole?.role === "super_admin") return json({ error: "حساب‌های سوپر مدیر از این پنل قابل تغییر، تعلیق یا حذف نیستند." }, 403);
  if (action === "set-role") {
   const role = String(body.role || "");
   if (!["user","admin"].includes(role)) return json({ error: "فقط نقش کاربر عادی یا مدیر برنامه قابل انتساب است." }, 400);
   const { error } = await adminDb.from("user_roles").upsert({ user_id:userId, role }, { onConflict:"user_id" }); if (error) throw error;
   return json({ success:true,user_id:userId,role });
  }
  if (action === "set-permission") {
   const permission = String(body.permission_code || ""), allowed = body.is_allowed === true;
   if (!PERMISSIONS.has(permission)) return json({ error: "کد دسترسی معتبر نیست." }, 400);
   const { error } = await adminDb.from("user_permissions").upsert({ user_id:userId,permission_code:permission,is_allowed:allowed,updated_at:new Date().toISOString(),updated_by:access.user.id }, { onConflict:"user_id,permission_code" });
   if (error) throw error;
   return json({ success:true,user_id:userId,permission_code:permission,is_allowed:allowed });
  }
  if (action === "set-status") {
   const suspended = body.suspended === true;
   const { data, error } = await adminDb.auth.admin.updateUserById(userId, { ban_duration:suspended ? "876000h" : "none" });
   if (error) throw error;
   return json({ success:true,user_id:userId,suspended:!!data.user?.banned_until });
  }
  if (action === "send-password-recovery") {
   const { data, error } = await adminDb.auth.admin.getUserById(userId); if (error || !data?.user?.email) throw error || new Error("برای این حساب ایمیل ثبت نشده است.");
   const { error: mailError } = await adminDb.auth.resetPasswordForEmail(data.user.email, { redirectTo: APP_URL });
   if (mailError) throw mailError;
   return json({ success:true,user_id:userId,message:"Password recovery email requested." });
  }
  if (action === "delete") {
   const { data: ownedInvitations, error: invitationsError } = await adminDb.from("invitations").select("id").eq("owner_id", userId);
   if (invitationsError) throw invitationsError;
   for (const invitation of ownedInvitations || []) {
    let offset = 0;
    while (true) {
     const { data: objects, error: objectsError } = await adminDb.from("storage.objects")
      .select("name").eq("bucket_id", "invitation-backgrounds")
      .like("name", invitation.id + "/%").range(offset, offset + 499);
     if (objectsError) throw objectsError;
     const paths = (objects || []).map((item: {name:string}) => item.name);
     if (paths.length) {
      const { error: removeError } = await adminDb.storage.from("invitation-backgrounds").remove(paths);
      if (removeError) throw removeError;
     }
     if (!objects || objects.length < 500) break;
     offset += 500;
    }
   }
   const { error } = await adminDb.auth.admin.deleteUser(userId);
   if (error) throw error;
   return json({ success:true,user_id:userId,deleted:true,deleted_owned_invitations:(ownedInvitations||[]).length });
  }
  return json({ error: "عملیات درخواستی معتبر نیست." }, 400);
 } catch (error) {
  console.error("admin-users error", error);
  return json({ error:error instanceof Error ? error.message : "مدیریت کاربران ناموفق بود." }, 500);
 }
});