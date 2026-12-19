import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = "https://dhnnaycfkkpixenklscj.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_oBzgo4u_QIWJB0KPgCMUZQ_xQ4Bt-U1";
const CALLBACK_URL = `${location.origin}${location.pathname}`;
const $ = (id) => document.getElementById(id);
const ui = {
  welcome: $("welcome"), auth: $("auth"), dashboard: $("dashboard"),
  title: $("form-title"), subtitle: $("form-subtitle"), notice: $("notice"),
  switch: $("switch-auth"), connection: $("connection")
};
let supabase = null;
let currentUser = null;
let templates = [];

function message(text, error=false, target=ui.notice) {
  target.textContent = text;
  target.classList.toggle("hidden", !text);
  target.classList.toggle("error", error);
}
function showMode(mode) {
  ui.welcome.classList.add("hidden"); ui.dashboard.classList.add("hidden"); ui.auth.classList.remove("hidden");
  ["login","register","recovery","new-password"].forEach(name => $(`${name}-form`).classList.toggle("hidden", name !== mode));
  const labels = {
    login:["ورود به حساب","برای ادامه، اطلاعات حساب خود را وارد کنید."],
    register:["ایجاد حساب کاربری","ثبت‌نام در سامانه دعوت‌نامه."],
    recovery:["بازیابی رمز عبور","لینک بازیابی برای ایمیل شما ارسال می‌شود."],
    "new-password":["تعیین رمز جدید","رمز عبور تازه‌ای برای حساب خود انتخاب کنید."]
  };
  ui.title.textContent = labels[mode][0]; ui.subtitle.textContent = labels[mode][1];
  ui.switch.classList.toggle("hidden", mode === "recovery" || mode === "new-password");
  if(mode === "login") ui.switch.innerHTML = 'حساب ندارید؟ <button class="text-btn" type="button" data-show="register">ثبت‌نام کنید</button>';
  if(mode === "register") ui.switch.innerHTML = 'قبلاً ثبت‌نام کرده‌اید؟ <button class="text-btn" type="button" data-show="login">وارد شوید</button>';
  message("");
}
function showHome() {
  currentUser = null; ui.auth.classList.add("hidden"); ui.dashboard.classList.add("hidden"); ui.welcome.classList.remove("hidden");
}
function showDashboard() {
  ui.welcome.classList.add("hidden"); ui.auth.classList.add("hidden"); ui.dashboard.classList.remove("hidden");
}
function getClient() {
  if (!SUPABASE_PUBLISHABLE_KEY) return null;
  return createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });
}
async function loadProfile(user) {
  currentUser = user;
  $("user-email").textContent = user.email || "—";
  $("user-name").textContent = user.user_metadata?.full_name || "کاربر";
  $("user-role").textContent = "کاربر عادی";
  const [{data:profile},{data:roleRow}] = await Promise.all([
    supabase.from("profiles").select("full_name,phone").eq("user_id",user.id).maybeSingle(),
    supabase.from("user_roles").select("role").eq("user_id",user.id).maybeSingle()
  ]);
  if (profile?.full_name) $("user-name").textContent = profile.full_name;
  if (roleRow?.role) $("user-role").textContent = roleRow.role === "user" ? "کاربر عادی" : roleRow.role;
  showDashboard();
  await loadWorkspace();
}
function addOption(select, value, label) {
  const option=document.createElement("option"); option.value=value; option.textContent=label; select.append(option);
}
async function loadWorkspace() {
  if (!currentUser || !supabase) return;
  const list=$("invitation-list"), select=$("template-select");
  list.replaceChildren();
  const loading=document.createElement("p"); loading.className="empty-state"; loading.textContent="در حال دریافت اطلاعات…"; list.append(loading);
  const [{data:rows,error:rowsError},{data:templateRows,error:templateError}] = await Promise.all([
    supabase.from("invitations").select("id,title,status,created_at").eq("owner_id",currentUser.id).is("organization_id",null).order("created_at",{ascending:false}),
    supabase.from("invitation_templates").select("id,title").eq("is_active",true).order("created_at",{ascending:false})
  ]);
  if (rowsError) { message("دریافت دعوت‌نامه‌ها ناموفق بود: "+rowsError.message,true,$("workspace-notice")); list.replaceChildren(); return; }
  templates=templateRows||[];
  select.replaceChildren(); addOption(select,"","بدون قالب (شروع ساده)");
  if (templateError) message("قالب‌ها فعلاً بارگذاری نشدند؛ می‌توانید بدون قالب شروع کنید.",true,$("workspace-notice"));
  else templates.forEach(t=>addOption(select,t.id,t.title));
  if (!rows?.length) {
    const empty=document.createElement("p"); empty.className="empty-state"; empty.textContent="هنوز دعوت‌نامه‌ای نساخته‌اید. اولین پیش‌نویس خود را ایجاد کنید."; list.replaceChildren(empty); return;
  }
  list.replaceChildren();
  rows.forEach(row=>{
    const card=document.createElement("article"); card.className="invitation-item";
    const info=document.createElement("div");
    const title=document.createElement("strong"); title.textContent=row.title;
    const meta=document.createElement("small"); meta.textContent=`${row.status==="draft"?"پیش‌نویس":row.status==="published"?"منتشرشده":"بایگانی‌شده"} · ${new Date(row.created_at).toLocaleDateString("fa-IR")}`;
    info.append(title,meta); card.append(info); list.append(card);
  });
}
async function start() {
  supabase=getClient();
  if (!supabase) { ui.connection.textContent="کلید عمومی تنظیم نشده"; showMode("login"); message("کلید عمومی پروژه Supabase در دسترس نیست.",true); return; }
  ui.connection.textContent="اتصال به سامانه آماده است";
  const {data:{session},error}=await supabase.auth.getSession();
  if (error) { message("بررسی نشست کاربری ناموفق بود: "+error.message,true); showMode("login"); }
  else if (session?.user) await loadProfile(session.user);
  supabase.auth.onAuthStateChange((event,session)=>{
    if (event==="PASSWORD_RECOVERY") showMode("new-password");
    else if (event==="SIGNED_OUT") showHome();
    else if (session?.user && event==="SIGNED_IN") loadProfile(session.user).catch(e=>message("بارگذاری حساب ناموفق بود: "+e.message,true));
  });
}
document.addEventListener("click",e=>{const target=e.target.closest("[data-show]"); if(target) showMode(target.dataset.show);});
$("back-home").addEventListener("click",showHome);
$("refresh-invitations").addEventListener("click",()=>loadWorkspace().catch(e=>message(e.message,true,$("workspace-notice"))));
$("login-form").addEventListener("submit",async e=>{
  e.preventDefault(); const f=new FormData(e.currentTarget);
  const {error}=await supabase.auth.signInWithPassword({email:f.get("email"),password:f.get("password")});
  if(error) message(error.message,true);
});
$("register-form").addEventListener("submit",async e=>{
  e.preventDefault(); const f=new FormData(e.currentTarget);
  const {data,error}=await supabase.auth.signUp({email:f.get("email"),password:f.get("password"),options:{emailRedirectTo:CALLBACK_URL,data:{full_name:f.get("full_name"),phone:f.get("phone")||null}}});
  if(error) return message(error.message,true);
  if(data.session?.user) await loadProfile(data.session.user);
  else {showMode("login");message("ثبت‌نام انجام شد. برای فعال‌سازی حساب، ایمیل خود را بررسی و لینک تأیید را باز کنید.");}
});
$("recovery-form").addEventListener("submit",async e=>{
  e.preventDefault(); const email=new FormData(e.currentTarget).get("email");
  const {error}=await supabase.auth.resetPasswordForEmail(email,{redirectTo:CALLBACK_URL});
  message(error?"ارسال لینک ناموفق بود: "+error.message:"اگر این ایمیل در سامانه ثبت شده باشد، لینک بازیابی ارسال می‌شود.",!!error);
});
$("new-password-form").addEventListener("submit",async e=>{
  e.preventDefault(); const password=new FormData(e.currentTarget).get("password");
  const {error}=await supabase.auth.updateUser({password});
  if(error) message(error.message,true); else {showMode("login");message("رمز عبور با موفقیت تغییر کرد.");}
});
$("new-invitation-form").addEventListener("submit",async e=>{
  e.preventDefault(); if(!currentUser) return;
  const form=e.currentTarget, submit=form.querySelector('button[type="submit"]'), f=new FormData(form);
  const title=String(f.get("title")||"").trim(), templateId=String(f.get("template_id")||"")||null;
  if(!title) return;
  submit.disabled=true; submit.textContent="در حال ایجاد…";
  try {
    const {data:invitation,error}=await supabase.from("invitations").insert({owner_id:currentUser.id,title,status:"draft",template_id:templateId}).select("id").single();
    if(error) throw error;
    const chosen=templates.find(t=>t.id===templateId);
    const {error:designError}=await supabase.from("invitation_designs").insert({invitation_id:invitation.id,design_json:chosen?{template_id:chosen.id,version:1}:{version:1}});
    if(designError) {
      await supabase.from("invitations").delete().eq("id",invitation.id).eq("owner_id",currentUser.id);
      throw designError;
    }
    form.reset(); message("پیش‌نویس دعوت‌نامه با موفقیت ساخته شد.",false,$("workspace-notice"));
    await loadWorkspace();
  } catch(error) { message("ایجاد دعوت‌نامه ناموفق بود: "+error.message,true,$("workspace-notice")); }
  finally {submit.disabled=false; submit.textContent="ایجاد پیش‌نویس";}
});
$("logout").addEventListener("click",async()=>{const {error}=await supabase.auth.signOut(); if(error) message(error.message,true);});
window.addEventListener("online",()=>ui.connection.textContent="آنلاین");
window.addEventListener("offline",()=>ui.connection.textContent="آفلاین — امکانات حساب نیازمند اینترنت است");
if("serviceWorker" in navigator) window.addEventListener("load",()=>navigator.serviceWorker.register("./service-worker.js").catch(()=>{}));
start();
