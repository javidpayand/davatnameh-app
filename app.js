import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = "https://dhnnaycfkkpixenklscj.supabase.co";
// فقط کلید عمومی (publishable/anon) پروژه را اینجا قرار دهید؛ هرگز service_role یا secret را وارد نکنید.
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_oBzgo4u_QIWJB0KPgCMUZQ_xQ4Bt-U1";
const CALLBACK_URL = `${location.origin}${location.pathname}`;

const $ = (id) => document.getElementById(id);
const ui = {
  welcome: $("welcome"), auth: $("auth"), dashboard: $("dashboard"),
  title: $("form-title"), subtitle: $("form-subtitle"), notice: $("notice"),
  switch: $("switch-auth"), connection: $("connection")
};
let supabase = null;
let currentMode = "login";

function message(text, error=false) {
  ui.notice.textContent = text;
  ui.notice.classList.toggle("hidden", !text);
  ui.notice.classList.toggle("error", error);
}
function showMode(mode) {
  currentMode = mode;
  ui.welcome.classList.add("hidden");
  ui.dashboard.classList.add("hidden");
  ui.auth.classList.remove("hidden");
  ["login","register","recovery","new-password"].forEach(name => $(`${name}-form`).classList.toggle("hidden", name !== mode));
  const labels = {
    login:["ورود به حساب","برای ادامه، اطلاعات حساب خود را وارد کنید."],
    register:["ایجاد حساب کاربری","ثبت‌نام در سامانه دعوت‌نامه."],
    recovery:["بازیابی رمز عبور","لینک بازیابی برای ایمیل شما ارسال می‌شود."],
    "new-password":["تعیین رمز جدید","رمز عبور تازه‌ای برای حساب خود انتخاب کنید."]
  };
  ui.title.textContent = labels[mode][0];
  ui.subtitle.textContent = labels[mode][1];
  ui.switch.classList.toggle("hidden", mode === "recovery" || mode === "new-password");
  if(mode === "login") ui.switch.innerHTML = 'حساب ندارید؟ <button class="text-btn" type="button" data-show="register">ثبت‌نام کنید</button>';
  if(mode === "register") ui.switch.innerHTML = 'قبلاً ثبت‌نام کرده‌اید؟ <button class="text-btn" type="button" data-show="login">وارد شوید</button>';
  message("");
}
function showHome() {
  ui.auth.classList.add("hidden"); ui.dashboard.classList.add("hidden"); ui.welcome.classList.remove("hidden");
}
function showDashboard() {
  ui.welcome.classList.add("hidden"); ui.auth.classList.add("hidden"); ui.dashboard.classList.remove("hidden");
}
function getClient() {
  if (!SUPABASE_PUBLISHABLE_KEY || SUPABASE_PUBLISHABLE_KEY.includes("PASTE_")) return null;
  return createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });
}
async function loadProfile(user) {
  $("user-email").textContent = user.email || "—";
  $("user-name").textContent = user.user_metadata?.full_name || "کاربر";
  $("user-role").textContent = "کاربر عادی";
  const {data: profile} = await supabase.from("profiles").select("full_name,phone").eq("user_id", user.id).maybeSingle();
  if (profile?.full_name) $("user-name").textContent = profile.full_name;
  const {data: roleRow} = await supabase.from("user_roles").select("role").eq("user_id", user.id).maybeSingle();
  if (roleRow?.role) $("user-role").textContent = roleRow.role === "user" ? "کاربر عادی" : roleRow.role;
  showDashboard();
}
async function start() {
  supabase = getClient();
  if (!supabase) {
    ui.connection.textContent = "کلید عمومی تنظیم نشده";
    showMode("login");
    message("برای فعال‌شدن اتصال، کلید عمومی پروژه Supabase را در app.js قرار دهید.", true);
    return;
  }
  ui.connection.textContent = "اتصال به سامانه آماده است";
  const {data:{session}} = await supabase.auth.getSession();
  if (session?.user) await loadProfile(session.user);
  supabase.auth.onAuthStateChange(async (event, session) => {
    if (event === "PASSWORD_RECOVERY") showMode("new-password");
    else if (session?.user) await loadProfile(session.user);
    else if (event === "SIGNED_OUT") showHome();
  });
}
document.addEventListener("click", e => {
  const target = e.target.closest("[data-show]");
  if (target) showMode(target.dataset.show);
});
$("back-home").addEventListener("click", showHome);

$("login-form").addEventListener("submit", async e => {
  e.preventDefault(); if (!supabase) return;
  const f = new FormData(e.currentTarget);
  const {error} = await supabase.auth.signInWithPassword({email:f.get("email"),password:f.get("password")});
  if (error) message(error.message, true);
});
$("register-form").addEventListener("submit", async e => {
  e.preventDefault(); if (!supabase) return;
  const f = new FormData(e.currentTarget);
  const {data,error} = await supabase.auth.signUp({
    email:f.get("email"), password:f.get("password"),
    options:{emailRedirectTo:CALLBACK_URL, data:{full_name:f.get("full_name"),phone:f.get("phone") || null}}
  });
  if (error) return message(error.message,true);
  if (data.session?.user) await loadProfile(data.session.user);
  else {
    showMode("login");
    message("ثبت‌نام انجام شد. برای فعال‌سازی حساب، ایمیل خود را بررسی و لینک تأیید را باز کنید.");
  }
});
$("recovery-form").addEventListener("submit", async e => {
  e.preventDefault(); if (!supabase) return;
  const email = new FormData(e.currentTarget).get("email");
  const {error} = await supabase.auth.resetPasswordForEmail(email,{redirectTo:CALLBACK_URL});
  message(error ? error.message : "اگر این ایمیل در سامانه ثبت شده باشد، لینک بازیابی ارسال می‌شود.", !!error);
});
$("new-password-form").addEventListener("submit", async e => {
  e.preventDefault(); if (!supabase) return;
  const password = new FormData(e.currentTarget).get("password");
  const {error} = await supabase.auth.updateUser({password});
  if (error) message(error.message,true);
  else { showMode("login"); message("رمز عبور با موفقیت تغییر کرد."); }
});
$("logout").addEventListener("click", async () => {
  if (!supabase) return;
  const {error} = await supabase.auth.signOut();
  if (error) message(error.message,true);
});
window.addEventListener("online",()=>ui.connection.textContent="آنلاین");
window.addEventListener("offline",()=>ui.connection.textContent="آفلاین — امکانات حساب نیازمند اینترنت است");
if ("serviceWorker" in navigator) window.addEventListener("load",()=>navigator.serviceWorker.register("./service-worker.js").catch(()=>{}));
start();