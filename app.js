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
let currentRole = "user";
let currentPermissions = {};
let editingInvitation = null;
let templates = [];
let publicSlug = null;
let ownerCardView = false;
let activeCardInvitation = null;
const workspacePage = () => $("workspace-page");
function setActiveTab(tab){$("app-tabs")?.querySelectorAll(".app-tab").forEach(b=>b.classList.toggle("active",b.dataset.tab===tab));}
function hasPermission(code){return currentRole==="super_admin"||currentPermissions[code]!==false;}
function showWorkspace(){if(!hasPermission("workspace")){showDashboard();message("دسترسی به صفحه کاری برای این حساب فعال نیست.",true,$("notice"));return;}document.body.classList.remove("guest-mode");ui.welcome.classList.add("hidden");ui.auth.classList.add("hidden");ui.dashboard.classList.add("hidden");$("card-view-page").classList.add("hidden");$("public-invitation").classList.add("hidden");workspacePage().classList.remove("hidden");$("app-tabs").classList.remove("hidden");setActiveTab("workspace");window.scrollTo({top:0,behavior:"smooth"});}
function showCardView(){if(!hasPermission("card")){showDashboard();message("دسترسی به مشاهده کارت برای این حساب فعال نیست.",true,$("notice"));return;}document.body.classList.remove("guest-mode");ui.welcome.classList.add("hidden");ui.auth.classList.add("hidden");ui.dashboard.classList.add("hidden");workspacePage().classList.add("hidden");$("public-invitation").classList.add("hidden");$("card-view-page").classList.remove("hidden");$("app-tabs").classList.remove("hidden");setActiveTab("card");}


function message(text, error=false, target=ui.notice) {
  target.textContent = text;
  target.classList.toggle("hidden", !text);
  target.classList.toggle("error", error);
}
function showMode(mode) {
  ui.welcome.classList.add("hidden"); ui.dashboard.classList.add("hidden"); workspacePage().classList.add("hidden"); $("card-view-page").classList.add("hidden"); $("app-tabs").classList.add("hidden"); $("rsvp-page").classList.add("hidden"); ui.auth.classList.remove("hidden");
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
  currentUser = null; ui.auth.classList.add("hidden"); ui.dashboard.classList.add("hidden"); workspacePage().classList.add("hidden"); $("card-view-page").classList.add("hidden"); $("app-tabs").classList.add("hidden"); $("rsvp-page").classList.add("hidden"); $("public-invitation").classList.add("hidden"); ui.welcome.classList.remove("hidden");
}
function showDashboard() {
  if(currentRole!=="super_admin"&&!hasPermission("dashboard")){
    if(hasPermission("workspace")){showWorkspace();return;}
    if(hasPermission("card")){showCardView();return;}
    message("برای این حساب دسترسی فعالی به بخش‌های مدیریتی برنامه تعریف نشده است.",true,$("notice"));
    return;
  }
  document.body.classList.remove("guest-mode");
  ui.welcome.classList.add("hidden"); ui.auth.classList.add("hidden"); workspacePage().classList.add("hidden"); $("card-view-page").classList.add("hidden"); $("public-invitation").classList.add("hidden"); $("rsvp-page").classList.add("hidden"); ui.dashboard.classList.remove("hidden"); $("app-tabs").classList.remove("hidden"); setActiveTab("management");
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
  currentRole = "user";
  const [{data:profile},{data:roleRow},{data:permissionRows}] = await Promise.all([
    supabase.from("profiles").select("full_name,phone").eq("user_id",user.id).maybeSingle(),
    supabase.from("user_roles").select("role").eq("user_id",user.id).maybeSingle(),
    supabase.from("user_permissions").select("permission_code,is_allowed").eq("user_id",user.id)
  ]);
  if (profile?.full_name) $("user-name").textContent = profile.full_name;
  currentRole = ["admin","super_admin"].includes(roleRow?.role) ? roleRow.role : "user";
  currentPermissions = Object.fromEntries((permissionRows||[]).map(p=>[p.permission_code,p.is_allowed]));
  $("user-role").textContent = currentRole === "super_admin" ? "سوپر مدیر" : currentRole === "admin" ? "مدیر برنامه" : "کاربر عادی";
  $("admin-users-section").classList.toggle("hidden", currentRole !== "super_admin");
  showDashboard();
  await loadWorkspace();
  if(currentRole === "super_admin") await loadAdminUsers().catch(e=>adminUsersMessage(e.message,true));
}
$("app-tabs").addEventListener("click",async e=>{
 const b=e.target.closest("[data-tab]");if(!b)return;
 if(b.dataset.tab==="management"){if(!hasPermission("dashboard")){message("دسترسی به داشبورد برای این حساب فعال نیست.",true,$("notice"));return;}showDashboard();return;}
 if(b.dataset.tab==="workspace"){showWorkspace();return;}
 if(b.dataset.tab==="card"){
  if(activeCardInvitation){await openOwnerCardPreview(activeCardInvitation,publicSlug||"");return;}
  if(!currentUser)return;
  const {data,error}=await supabase.from("invitations").select("id,title,status,created_at").eq("owner_id",currentUser.id).is("organization_id",null).order("created_at",{ascending:false}).limit(1);
  if(error){showCardView();message("دریافت کارت ناموفق بود: "+error.message,true,$("card-view-notice"));return;}
  if(!data?.length){showCardView();message("هنوز دعوت‌نامه‌ای ساخته نشده است. ابتدا در صفحه کاری یک دعوت‌نامه ایجاد کنید.",false,$("card-view-notice"));$("card-view-card").classList.add("hidden");$("publish-card-view").disabled=true;$("share-card-view").disabled=true;return;}
  const row=data[0],{data:links}=await supabase.from("invitation_links").select("slug").eq("invitation_id",row.id).eq("is_active",true).order("created_at",{ascending:false}).limit(1);
  await openOwnerCardPreview(row,links?.[0]?.slug||"");
 }
});
document.querySelectorAll("[data-open-workspace]").forEach(b=>b.addEventListener("click",showWorkspace));
$("publish-card-view").addEventListener("click",async event=>{
  // Capture currentTarget before the first await; Event.currentTarget becomes null afterwards.
  const button=event.currentTarget;
  const invitation=activeCardInvitation;
  if(!invitation){message("ابتدا یک دعوت‌نامه را برای انتشار باز کنید.",true,$("card-view-notice"));return;}
  if(!supabase||!currentUser){message("نشست کاربری معتبر نیست؛ دوباره وارد حساب شوید.",true,$("card-view-notice"));return;}
  const oldText=button.textContent;
  button.disabled=true;
  button.textContent="در حال آماده‌سازی…";
  try{
    const {data:links,error}=await supabase.from("invitation_links").select("slug").eq("invitation_id",invitation.id).eq("is_active",true).order("created_at",{ascending:false}).limit(1);
    if(error)throw error;
    const existingSlug=links?.[0]?.slug||"";
    const publishedSlug=await handlePublish(invitation.id,existingSlug,button);
    if(!publishedSlug){button.disabled=false;return;}
    invitation.status="published";
    publicSlug=publishedSlug;
    $("share-card-view").disabled=false;
    $("share-card-view").textContent="ارسال لینک دعوت";
    button.disabled=false;
    button.textContent="کپی لینک دعوت";
  }catch(error){
    button.disabled=false;
    button.textContent=oldText;
    message("انتشار دعوت‌نامه ناموفق بود: "+(error?.message||"خطای نامشخص"),true,$("card-view-notice"));
  }
});
$("share-card-view").addEventListener("click",()=>{if(activeCardInvitation&&publicSlug)shareInvitation(activeCardInvitation.title,publicSlug,$("share-card-view"));});
function renderTemplateGallery(){
  const gallery=$("template-gallery"),select=$("template-select");
  gallery.replaceChildren();
  templates.forEach(template=>{
    const design=template.design_schema&&typeof template.design_schema==="object"?template.design_schema:{};
    const button=document.createElement("button");button.type="button";button.className="template-tile";button.dataset.theme=["classic","rose","midnight"].includes(design.theme)?design.theme:"classic";
    button.classList.toggle("selected",select.value===template.id);
    const category=document.createElement("small");category.textContent=design.category||"عمومی";
    const title=document.createElement("strong");title.textContent=template.title;
    const sample=document.createElement("span");sample.className="template-sample";
    const artwork={"عروسی":"wedding.svg","نامزدی":"engagement.svg","تولد":"birthday.svg","افتتاحیه":"opening.svg","فارغ‌التحصیلی":"graduation.svg","رسمی":"formal.svg","ترحیم":"memorial.svg","نوروز":"nowruz.svg","شب یلدا":"yalda.svg","چهارشنبه‌سوری":"chaharshanbe.svg","سیزده‌بدر":"sizdahbedar.svg","مهرگان":"mehrgan.svg","سپندارمذگان":"sepandarmazgan.svg","سده":"sdeh.svg","تیرگان":"tirgan.svg"}[design.category]||"formal.svg";
    const art=document.createElement("img");art.src="./assets/templates/"+artwork;art.alt="پیش‌نمایش هنری "+template.title;art.loading="lazy";sample.append(art);
    button.append(category,title,sample);
    button.addEventListener("click",()=>{select.value=template.id;renderTemplateGallery();renderDraftBackgroundGallery();});
    gallery.append(button);
  });
}
$("template-select").addEventListener("change",()=>{renderTemplateGallery();renderDraftBackgroundGallery();});
$("design-form").elements.heading_preset?.addEventListener("change",e=>{const opt=e.target.selectedOptions[0];if(opt?.dataset.text){$("design-form").elements.heading_text.value=opt.dataset.text;renderDesignPreview(false);}});
const BACKGROUND_ASSET_CATEGORIES={"عروسی":"wedding","نامزدی":"engagement","تولد":"birthday","افتتاحیه":"opening","فارغ‌التحصیلی":"graduation","رسمی":"formal","ترحیم":"memorial","نوروز":"nowruz","شب یلدا":"yalda","چهارشنبه‌سوری":"chaharshanbe","سیزده‌بدر":"sizdahbedar","مهرگان":"mehrgan","سپندارمذگان":"sepandarmazgan","سده":"sdeh","تیرگان":"tirgan"};
const BACKGROUND_LABELS={
  "عروسی":["شکوفه‌های سپید","تالار زرین","گل‌آرایی عاشقانه","قاب گل‌دار"],
  "نامزدی":["رزهای عاشقانه","حلقه‌های مهر","قاب صورتی","مخمل سرخ"],
  "تولد":["جشن رنگارنگ","بادکنک‌های شادی","کیک و شمع","جشن درخشان"],
  "افتتاحیه":["افتتاحیه فاخر","روبان و قیچی","نمای معماری","قاب رسمی"],
  "فارغ‌التحصیلی":["تاج افتخار","کتاب و دانش","قاب دانش‌آموختگی","جشن موفقیت"],
  "رسمی":["سرمه‌ای رسمی","مرمر روشن","طلایی مینیمال","قاب تشریفاتی"],
  "ترحیم":["گل‌های سفید","شمع یادبود","قاب آرامش","سپیدی و سکوت"],
  "نوروز":["شکوفه بهاری","هفت‌سین ایرانی","بهار فیروزه‌ای","سبزه و شکوفه"],
  "شب یلدا":["انار و هندوانه","شب پرستاره","چراغ یلدایی","قصه انار"],
  "چهارشنبه‌سوری":["شعله‌های آتش","جرقه‌های شادی","سرخی آتش","شب آتشین"],
  "سیزده‌بدر":["طبیعت سرسبز","دشت شکوفه","جشن در طبیعت","بهار و رود"],
  "مهرگان":["انار مهرگان","شکوه زرین","پاییز باستانی","برداشت مهر"],
  "سپندارمذگان":["گل سرخ","نقش مهر","شکوفه‌های صورتی","عشق و لطافت"],
  "سده":["آتش سده","شب جشن سده","فروغ زرین","شکوه آتش"],
  "تیرگان":["آب و باران","رنگین‌کمان","آبی فیروزه‌ای","جشن آب"]
};
const BACKGROUND_PRESETS=Object.fromEntries(Object.entries(BACKGROUND_ASSET_CATEGORIES).map(([category,prefix])=>[category,["landscape-1","landscape-2","portrait-1","portrait-2"].map((suffix,index)=>[prefix+"-"+suffix,BACKGROUND_LABELS[category][index]])]));
BACKGROUND_PRESETS["عمومی"]=[["formal-landscape-1","زمینه رسمی افقی"],["formal-landscape-2","زمینه کلاسیک افقی"],["formal-portrait-1","زمینه رسمی عمودی"],["formal-portrait-2","زمینه کلاسیک عمودی"]];
const HEADING_OPTIONS={
"عروسی":["به نام عشق، آغاز یک همراهی","پیوند دو دل، آغاز یک زندگی","جشن آغاز فصل تازه‌ای از عشق","با مهر، به جشن وصال دعوتید"],
"نامزدی":["آغاز قصه‌ای از مهر و محبت","به شوق آغاز یک پیوند","جشن پیمان دو دل","در آستانه یک همراهی زیبا"],
"تولد":["امروز، بهانه‌ای برای شادی","جشن یک سال خاطره و امید","به جشن لبخندها دعوتید","یک روز خاص، کنار عزیزان"],
"افتتاحیه":["به نام خداوند جان و خرد","آغاز فصلی تازه از پیشرفت","افتتاح و بهره‌برداری","به آیین گشایش دعوتید"],
"فارغ‌التحصیلی":["ثمره تلاش، آغاز افقی تازه","جشن دانش و پشتکار","پایان یک مسیر، آغاز راهی نو","به جشن موفقیت دعوتید"],
"رسمی":["با احترام، حضور شما مایه افتخار است","به آیین نکوداشت دعوتید","با افتخار میزبان حضور شما هستیم","دعوت به مراسم رسمی"],
"ترحیم":["بازگشت همه به سوی اوست","یاد و خاطره‌اش گرامی باد","در سوگ فقدان عزیزی مهربان","دعوت به مراسم یادبود"],
"نوروز":["نوروز، نویدبخش تازگی و شکوفایی","بهار از راه می‌رسد","جشن نو شدن و مهرورزی","به دیدار بهار دعوتید"],
"شب یلدا":["به بلندای مهر، به شیرینی باهم‌بودن","یلدا، شب مهر و خاطره‌ها","بلندترین شب، بهانه دیدار","به جشن یلدایی ما دعوتید"],
"چهارشنبه‌سوری":["به شادی و روشنایی، در کنار هم","جشن آتش و روشنایی","به استقبال بهار","شبی برای شادی و همدلی"],
"سیزده‌بدر":["بهار طبیعت، بهانه دیدار","روز طبیعت، روز باهم‌بودن","به جشن سبزه و شکوفه دعوتید","طبیعت، مهر و دوستی"],
"مهرگان":["جشن مهر و روشنایی","به آیین مهرگان دعوتید","پاسداشت مهر و دوستی","جشن شکوه و سپاس"],
"سپندارمذگان":["به نام مهر و مهربانی","جشن عشق و دوستی","روز مهرورزی و سپاس","به جشن مهربانی دعوتید"],
"سده":["فروغ روشنایی و گرمای مهر","جشن آتش و روشنایی","به آیین کهن سده دعوتید","شب شکوه و فروغ"],
"تیرگان":["به شادی آب و باران","جشن آب، زندگی و باران","به آیین تیرگان دعوتید","جشن مهر و باران"],
"عمومی":["با مهر و شادی","دعوت به یک روز به‌یادماندنی","با افتخار میزبان شما هستیم","به جمع ما بپیوندید"]
};
function renderHeadingOptions(design={}){
 const form=$("design-form");if(!form)return;
 const select=form.elements.heading_preset,input=form.elements.heading_text;
 const category=getPresetCategory(design),items=HEADING_OPTIONS[category]||HEADING_OPTIONS["عمومی"];
 const current=String(design.heading_text||"").trim();
 select.replaceChildren();
 items.forEach((value,index)=>{const option=document.createElement("option");option.value="h"+(index+1);option.textContent=value;option.dataset.text=value;select.append(option);});
 const custom=document.createElement("option");custom.value="custom";custom.textContent="متن دلخواه";select.append(custom);
 const match=items.indexOf(current);select.value=match>=0?"h"+(match+1):(current?"custom":"h1");
 input.value=current||items[0];
 if(!current)input.value=items[0];
}
function renderDraftBackgroundGallery(){
 const gallery=$("draft-background-gallery"),select=$("template-select"),hidden=$("draft-background-preset"),hint=$("draft-background-hint");
 if(!gallery||!select||!hidden)return;
 const chosen=templates.find(t=>t.id===select.value),design=chosen?.design_schema&&typeof chosen.design_schema==="object"?chosen.design_schema:{};
 const category=getPresetCategory(design),items=BACKGROUND_PRESETS[category]||BACKGROUND_PRESETS["عمومی"],previous=hidden.value;
 const selected=items.some(item=>item[0]===previous)?previous:(items.find(item=>item[0].includes("-portrait-1"))?.[0]||items[0][0]);
 hidden.value=selected;gallery.dataset.category=category;gallery.replaceChildren();
 if(hint)hint.textContent="چهار زمینه اختصاصی این مناسبت آماده است: دو افقی و دو عمودی.";
 items.forEach(([id,label])=>{
  const button=document.createElement("button");button.type="button";button.className="background-preset-tile";button.dataset.preset=id;button.dataset.orientation=id.includes("-landscape-")?"landscape":"portrait";button.setAttribute("aria-pressed",String(id===selected));
  const sample=document.createElement("span");sample.className="background-preset-sample";const art=document.createElement("img");art.src=getBackgroundArtPath(id);art.alt="زمینه "+label;art.loading="lazy";sample.append(art);
  const caption=document.createElement("strong");caption.textContent=label+" · "+(button.dataset.orientation==="landscape"?"افقی":"عمودی");button.append(sample,caption);
  button.addEventListener("click",()=>{hidden.value=id;gallery.querySelectorAll(".background-preset-tile").forEach(tile=>tile.setAttribute("aria-pressed",String(tile.dataset.preset===id)));});
  gallery.append(button);
 });
}
function getPresetCategory(design={}){
  const category=String(design.category||design.event_category||"").trim();
  return Object.prototype.hasOwnProperty.call(BACKGROUND_PRESETS,category)?category:"عمومی";
}
function getDefaultBackgroundPreset(design={}){
  const group=BACKGROUND_PRESETS[getPresetCategory(design)];
  const orientation=design.orientation==="landscape"?"landscape":"portrait";
  return group.find(item=>item[0].includes("-"+orientation+"-"))?.[0]||group[0][0];
}
function getBackgroundArtPath(preset){
  const prefix=String(preset||"").split("-")[0];
  const art={wedding:"wedding",engagement:"engagement",birthday:"birthday",opening:"opening",graduation:"graduation",formal:"formal",memorial:"memorial",nowruz:"nowruz",yalda:"yalda",chaharshanbe:"chaharshanbe",sizdahbedar:"sizdahbedar",mehrgan:"mehrgan",sepandar:"sepandarmazgan",sdeh:"sdeh",tirgan:"tirgan",general:"general"}[prefix]||"general";
  return "./assets/invitation-backgrounds/generated/"+String(preset||"formal-landscape-1")+".webp";
}
function getPresetTint(preset){
  const key=String(preset||"").split("-").slice(1).join("-");
  const tints={
    petals:"rgba(246,175,190,.18)",gold:"rgba(229,190,103,.25)",lace:"rgba(255,255,255,.12)",
    rose:"rgba(244,160,183,.22)",hearts:"rgba(235,92,139,.18)",blush:"rgba(255,213,218,.22)",
    confetti:"rgba(255,190,63,.20)",balloons:"rgba(75,197,196,.18)",cake:"rgba(245,126,166,.18)",
    grand:"rgba(29,66,74,.12)",ribbon:"rgba(215,166,77,.20)",lights:"rgba(246,205,98,.18)",
    laurel:"rgba(133,167,119,.18)",midnight:"rgba(31,53,85,.18)",marble:"rgba(220,225,230,.16)",
    elegant:"rgba(255,255,255,.08)",floral:"rgba(225,151,170,.18)",celebration:"rgba(242,178,65,.18)",lily:"rgba(255,255,255,.18)",candle:"rgba(224,207,160,.18)",blackgold:"rgba(195,164,103,.18)",hyacinth:"rgba(169,119,185,.18)",haftsin:"rgba(91,158,117,.18)",spring:"rgba(143,190,132,.18)",pomegranate:"rgba(181,42,63,.20)",night:"rgba(36,42,83,.18)",poetry:"rgba(160,68,91,.18)",fire:"rgba(237,95,43,.22)",sparks:"rgba(245,171,65,.18)",redgold:"rgba(190,72,54,.18)",green:"rgba(108,163,105,.18)",blossom:"rgba(240,170,178,.18)",sky:"rgba(110,176,212,.18)",autumn:"rgba(190,111,57,.18)",heart:"rgba(218,100,126,.18)",rose:"rgba(210,119,137,.18)",water:"rgba(76,166,193,.18)",rainbow:"rgba(135,156,201,.18)",blue:"rgba(69,150,185,.18)"
  };
  return tints[key]||"rgba(255,255,255,.12)";
}
function renderBackgroundPresetGallery(design={}){
  const gallery=$("background-preset-gallery"),form=$("design-form");
  if(!gallery||!form)return;
  let presetInput=form.querySelector('[name="background_preset"]');
  if(!presetInput){
    presetInput=document.createElement("input");
    presetInput.type="hidden";
    presetInput.name="background_preset";
    form.append(presetInput);
  }
  const category=getPresetCategory(design);
  const items=BACKGROUND_PRESETS[category]||BACKGROUND_PRESETS["عمومی"];
  const saved=String(presetInput.value||"");
  const current=items.some(item=>item[0]===saved)?saved:getDefaultBackgroundPreset({...design,category});
  presetInput.value=current;
  gallery.dataset.category=category;
  gallery.replaceChildren();
  items.forEach(([id,label])=>{
    const button=document.createElement("button");
    button.type="button";
    button.className="background-preset-tile";
    button.dataset.orientation=id.includes("-landscape-")?"landscape":"portrait";
    button.dataset.preset=id;
    button.dataset.variant=id.split("-").slice(1).join("-");
    button.setAttribute("aria-pressed",String(id===current));
    const sample=document.createElement("span");
    sample.className="background-preset-sample";
    sample.dataset.preset=id;
    const art=document.createElement("img");
    art.src=getBackgroundArtPath(id);
    art.alt="تصویر زمینه "+label;
    art.loading="lazy";
    sample.append(art);
    const caption=document.createElement("strong");
    caption.textContent=label+" · "+(button.dataset.orientation==="landscape"?"افقی":"عمودی");
    button.append(sample,caption);
    button.addEventListener("click",()=>{
      presetInput.value=id;
      gallery.querySelectorAll(".background-preset-tile").forEach(tile=>tile.setAttribute("aria-pressed",String(tile.dataset.preset===id)));
      renderDesignPreview(false);
    });
    gallery.append(button);
  });
}
function getDesignText(design,key){
  const direct=design&&design[key];
  const nested=design?.details&&design.details[key];
  const value=typeof direct==="string"&&direct.trim()?direct:nested;
  return typeof value==="string"?value.trim():"";
}
const INVITATION_COPY_DEFAULTS={
  "ترحیم":{intro_text:"با اندوه فراوان، درگذشت عزیز از دست‌رفته را به آگاهی می‌رسانیم.",description:"مراسم تشییع و یادبود زنده‌یاد برگزار می‌شود. از شما دعوت می‌شود با حضور خود، موجب تسلی خاطر بازماندگان باشید.",location:"مسجد یا آرامستان محل برگزاری",address:"نشانی محل برگزاری مراسم",custom_text:"حضور شما و قرائت فاتحه، موجب شادی روح آن عزیز و آرامش بازماندگان خواهد بود."},
  "عروسی":{intro_text:"با افتخار و شادی، شما را به جشن پیوند خود دعوت می‌کنیم.",description:"در کنار خانواده و دوستان، آغاز زندگی مشترکمان را جشن می‌گیریم. حضور گرم شما مایه افتخار ماست.",location:"تالار پذیرایی",address:"نشانی تالار را وارد کنید",custom_text:"با مهر و سپاس، چشم‌انتظار دیدار شما هستیم."},
  "نامزدی":{intro_text:"به شوق آغاز فصلی تازه از همراهی، میزبان شما هستیم.",description:"از شما دعوت می‌کنیم در جشن نامزدی و آغاز پیوند دو خانواده در کنار ما باشید.",location:"تالار یا محل برگزاری جشن",address:"نشانی محل برگزاری را وارد کنید",custom_text:"حضور صمیمانه شما شادی این روز را دوچندان می‌کند."},
  "تولد":{intro_text:"یک روز خاص را در کنار عزیزان جشن می‌گیریم.",description:"با شادی و لبخند، شما را به جشن تولد دعوت می‌کنیم. بیایید خاطره‌ای شیرین بسازیم.",location:"محل برگزاری جشن",address:"نشانی محل برگزاری را وارد کنید",custom_text:"منتظر حضور پرمهر شما هستیم."},
  "افتتاحیه":{intro_text:"با افتخار، آغاز فعالیت مجموعه را جشن می‌گیریم.",description:"بدین‌وسیله از شما دعوت می‌شود در آیین افتتاح و آغاز به کار این مجموعه حضور به‌هم رسانید.",location:"محل افتتاحیه",address:"نشانی محل برگزاری را وارد کنید",custom_text:"حضور ارزشمند شما موجب افتخار و دلگرمی ماست."},
  "فارغ‌التحصیلی":{intro_text:"ثمره تلاش و پشتکار را در کنار شما جشن می‌گیریم.",description:"از شما دعوت می‌کنیم در جشن دانش‌آموختگی و ثبت این خاطره ارزشمند همراه ما باشید.",location:"محل برگزاری جشن",address:"نشانی محل برگزاری را وارد کنید",custom_text:"از همراهی و دلگرمی شما سپاسگزاریم."},
  "رسمی":{intro_text:"با احترام، حضور شما مایه افتخار برگزارکنندگان است.",description:"بدین‌وسیله از جناب‌عالی دعوت می‌شود در مراسم پیش‌رو حضور به‌هم رسانید.",location:"محل برگزاری مراسم",address:"نشانی دقیق محل برگزاری را وارد کنید",custom_text:"پیشاپیش از حضور ارزشمند شما سپاسگزاریم."},
  "نوروز":{intro_text:"به استقبال بهار و نو شدن روزگار می‌رویم.",description:"در آغاز سال نو، دورهم جمع می‌شویم تا شادی بهار را در کنار یکدیگر جشن بگیریم.",location:"محل دیدار نوروزی",address:"نشانی محل برگزاری را وارد کنید",custom_text:"نوروزتان پیروز و روزگارتان سرشار از مهر."},
  "شب یلدا":{intro_text:"بلندترین شب سال را بهانه دیدار و مهرورزی می‌کنیم.",description:"به دورهمی صمیمانه شب یلدا دعوتید؛ شبی با قصه، انار و خاطره‌های شیرین.",location:"محل دورهمی یلدا",address:"نشانی محل برگزاری را وارد کنید",custom_text:"با حضور گرم شما، یلدای ما روشن‌تر خواهد بود."},
  "چهارشنبه‌سوری":{intro_text:"به شادی و روشنایی، در کنار هم به استقبال بهار می‌رویم.",description:"از شما دعوت می‌کنیم در جشن چهارشنبه‌سوری و آیین استقبال از نوروز همراه ما باشید.",location:"محل برگزاری جشن",address:"نشانی محل برگزاری را وارد کنید",custom_text:"شبی سرشار از شادی و تندرستی برایتان آرزو داریم."},
  "سیزده‌بدر":{intro_text:"روز طبیعت را بهانه‌ای برای باهم‌بودن می‌کنیم.",description:"به دورهمی دوستانه سیزده‌بدر در دل طبیعت دعوتید.",location:"محل قرار در طبیعت",address:"نشانی یا مسیر دسترسی را وارد کنید",custom_text:"با آرزوی روزی سبز و خاطره‌انگیز در کنار شما."},
  "مهرگان":{intro_text:"جشن مهر و دوستی را در کنار شما گرامی می‌داریم.",description:"از شما دعوت می‌شود در آیین مهرگان و پاسداشت دوستی و سپاسگزاری همراه ما باشید.",location:"محل برگزاری آیین",address:"نشانی محل برگزاری را وارد کنید",custom_text:"مهر و روشنایی همراه روزگارتان باد."},
  "سپندارمذگان":{intro_text:"به نام مهر و مهربانی، میزبان حضور شما هستیم.",description:"از شما دعوت می‌کنیم در جشن مهرورزی و پاسداشت دوستی در کنار ما باشید.",location:"محل برگزاری جشن",address:"نشانی محل برگزاری را وارد کنید",custom_text:"با مهر، چشم‌انتظار دیدار شما هستیم."},
  "سده":{intro_text:"فروغ روشنایی و گرمای مهر را جشن می‌گیریم.",description:"به آیین کهن سده و جشن روشنایی دعوتید.",location:"محل برگزاری آیین سده",address:"نشانی محل برگزاری را وارد کنید",custom_text:"روشنایی و شادی در خانه و دل شما پایدار باد."},
  "تیرگان":{intro_text:"جشن آب، زندگی و باران را در کنار هم برگزار می‌کنیم.",description:"از شما دعوت می‌شود در آیین تیرگان و جشن آب و باران همراه ما باشید.",location:"محل برگزاری جشن",address:"نشانی محل برگزاری را وارد کنید",custom_text:"روزگارتان چون باران، پربرکت و روشن."},
  "عمومی":{intro_text:"با مهر و شادی، میزبان حضور شما هستیم.",description:"از شما دعوت می‌کنیم در این مراسم ویژه در کنار ما باشید.",location:"محل برگزاری مراسم",address:"نشانی محل برگزاری را وارد کنید",custom_text:"حضور ارزشمند شما موجب افتخار ماست."}
};
function withInvitationCopyDefaults(design={}){
  const category=getPresetCategory(design),defaults=INVITATION_COPY_DEFAULTS[category]||INVITATION_COPY_DEFAULTS["عمومی"],copy={...design};
  const shouldSeed=copy.copy_fields_initialized!==true;
  const empty=value=>typeof value!=="string"||!value.trim();
  if(shouldSeed&&empty(copy.heading_text))copy.heading_text=(HEADING_OPTIONS[category]||HEADING_OPTIONS["عمومی"])[0];
  if(shouldSeed&&empty(copy.intro_text))copy.intro_text=String(copy.host||defaults.intro_text);
  for(const key of ["description","location","address","custom_text"])if(shouldSeed&&empty(copy[key]))copy[key]=defaults[key];
  copy.copy_fields_initialized=true;
  return copy;
}
function escapeRichText(value){
  return String(value??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;");
}
function sanitizeRichTextHtml(input){
  const parser=new DOMParser(),doc=parser.parseFromString(String(input||""),"text/html");
  const allowedTags=new Set(["P","DIV","BR","SPAN","STRONG","B","EM","I","U","UL","OL","LI"]);
  const safeStyle=(style)=>{
    const out=[];
    for(const prop of ["color","font-size","font-family","font-weight","font-style","text-decoration","text-align","line-height"]){
      const value=style.getPropertyValue(prop).trim();
      if(!value)continue;
      if(prop==="color"&&(/^(#[0-9a-f]{3,8}|rgba?\([\d\s.,%]+\)|black|white|red|blue|green|gray|grey)$/i.test(value)))out.push("color:"+value);
      if(prop==="font-size"){const m=value.match(/^(\d+(?:\.\d+)?)(px|pt)$/i);if(m){const px=m[2].toLowerCase()==="pt"?Number(m[1])*1.333:Number(m[1]);out.push("font-size:"+Math.min(72,Math.max(10,px))+"px");}}
      if(prop==="font-family"&&/^(Vazirmatn|Tahoma|Georgia|Arial|Times New Roman)(\s*,.*)?$/i.test(value))out.push("font-family:"+value);
      if(prop==="font-weight"&&/^(normal|bold|[1-9]00)$/i.test(value))out.push("font-weight:"+value);
      if(prop==="font-style"&&/^(normal|italic|oblique)$/i.test(value))out.push("font-style:"+value);
      if(prop==="text-decoration"&&/^(none|underline|line-through)$/i.test(value))out.push("text-decoration:"+value);
      if(prop==="text-align"&&/^(left|right|center|justify)$/i.test(value))out.push("text-align:"+value);
      if(prop==="line-height"&&/^(\d+(?:\.\d+)?|\d+(?:\.\d+)?px)$/i.test(value))out.push("line-height:"+value);
    }
    return out.join(";");
  };
  const cleanNode=(node)=>{
    if(node.nodeType===Node.TEXT_NODE)return document.createTextNode(node.nodeValue||"");
    if(node.nodeType!==Node.ELEMENT_NODE)return document.createDocumentFragment();
    const tag=node.tagName;
    if(!allowedTags.has(tag)){const fragment=document.createDocumentFragment();node.childNodes.forEach(child=>fragment.append(cleanNode(child)));return fragment;}
    const clean=document.createElement(tag.toLowerCase());
    const style=safeStyle(node.style);
    if(style)clean.setAttribute("style",style);
    node.childNodes.forEach(child=>clean.append(cleanNode(child)));
    return clean;
  };
  const output=document.createElement("div");
  doc.body.childNodes.forEach(node=>output.append(cleanNode(node)));
  return output.innerHTML;
}
function legacyDesignToRichTextHtml(design={},title="دعوت‌نامه"){
  const copy=withInvitationCopyDefaults(design),fonts={vazirmatn:"Vazirmatn,Tahoma,sans-serif",serif:"Georgia,serif",tahoma:"Tahoma,sans-serif"},blocks=[];
  const add=(value,color,size,font,weight="400")=>{
    const text=String(value||"").trim();if(!text)return;
    const safeColor=/^#[0-9a-f]{6}$/i.test(color||"")?color:"#344054";
    const px=Math.min(72,Math.max(10,Number(size)||16));
    const family=fonts[font]||fonts.vazirmatn;
    const html=escapeRichText(text).replace(/\r?\n/g,"<br>");
    blocks.push('<p style="color:'+safeColor+';font-size:'+px+'px;font-family:'+family+';font-weight:'+weight+';text-align:center;line-height:1.9;margin:0 0 12px">'+html+"</p>");
  };
  add(copy.heading_text,copy.heading_color||copy.accent_color,copy.heading_size||20,copy.heading_font,"600");
  add(title,copy.title_color||copy.accent_color,copy.title_size||30,copy.title_font,String(copy.title_weight||700));
  add(copy.intro_text,copy.intro_color||copy.body_color,copy.intro_size||17,copy.intro_font,"500");
  add(copy.description,copy.body_color,copy.body_size||15,copy.body_font);
  add([copy.date,copy.time].filter(Boolean).join(" · "),copy.body_color,copy.body_size||15,copy.body_font);
  add([copy.location,copy.address].filter(Boolean).join("، "),copy.address_color||copy.body_color,copy.address_size||15,copy.address_font);
  add(copy.custom_text,copy.custom_color||copy.body_color,copy.custom_size||15,copy.custom_font);
  return sanitizeRichTextHtml(blocks.join(""));
}

function renderInvitationText(card,title,design={},detailsElement){
  if(!card||!detailsElement)throw new Error("ساختار کارت کامل نیست.");
  detailsElement.replaceChildren();
  const richHtml=String(design.rich_text_html||"").trim();
  if(richHtml){
    const content=document.createElement("div");
    content.className="rich-text-content";
    content.innerHTML=sanitizeRichTextHtml(richHtml);
    const wrapper=makePositionedElement("rich_text",content);
    wrapper.style.display="block";
    wrapper.style.visibility="visible";
    detailsElement.append(wrapper);
    const decoration=makePositionedElement("decoration",document.createTextNode("✦"));
    decoration.classList.add("invitation-decoration");
    card.replaceChildren(detailsElement,decoration);
    const positions=design.element_positions&&typeof design.element_positions==="object"&&!Array.isArray(design.element_positions)?design.element_positions:{};
    applyElementPositions(card,positions);
    return;
  }
  const copy=withInvitationCopyDefaults(design);
  const headingText=String(copy.heading_text||"").trim();
  let eyebrow=card.querySelector(".eyebrow");
  if(!eyebrow)eyebrow=document.createElement("span");
  eyebrow.className="eyebrow card-heading";
  eyebrow.textContent=headingText;
  let titleNode=card.querySelector("h1");
  if(!titleNode)titleNode=document.createElement("h1");
  titleNode.textContent=String(title||"دعوت‌نامه");
  const titleWrapper=makePositionedElement("title",titleNode);
  const appendText=(key,value,className="")=>{
    if(!String(value||"").trim())return;
    const p=document.createElement("p");
    if(className)p.className=className;
    p.textContent=String(value);
    p.style.whiteSpace="pre-line";
    const wrapper=makePositionedElement(key,p);
    wrapper.style.display="block";
    wrapper.style.visibility="visible";
    detailsElement.append(wrapper);
  };
  appendText("intro_text",copy.intro_text,"public-intro");
  const bodyParts=[copy.description,[copy.date,copy.time].filter(Boolean).join(" · ")].filter(Boolean);
  appendText("description",bodyParts.join("\n"),"public-description");
  const place=[copy.location,copy.address].filter(Boolean).join("، ");
  appendText("location",place,"public-location");
  appendText("custom_text",copy.custom_text,"public-custom-text");
  const decoration=makePositionedElement("decoration",document.createTextNode("✦"));
  decoration.classList.add("invitation-decoration");
  card.replaceChildren(eyebrow,titleWrapper,detailsElement,decoration);
  const positions=design.element_positions&&typeof design.element_positions==="object"&&!Array.isArray(design.element_positions)?design.element_positions:{};
  applyElementPositions(card,positions);
}
function addOption(select, value, label) {
  const option=document.createElement("option"); option.value=value; option.textContent=label; select.append(option);
}
let activeRsvpInvitation=null,cachedRecipients=[],cachedRsvpGuests=[];
function normalizePhone(value){const d=String(value||"").replace(/[۰-۹]/g,x=>String("۰۱۲۳۴۵۶۷۸۹".indexOf(x))).replace(/[٠-٩]/g,x=>String("٠١٢٣٤٥٦٧٨٩".indexOf(x))).replace(/[^0-9]/g,"");return d.startsWith("0098")?"0"+d.slice(4):d.startsWith("98")&&d.length>=11?"0"+d.slice(2):d;}
function rsvpLabel(v){return v==="accepted"?"پذیرفته":v==="declined"?"رد کرده":v==="maybe"?"نامطمئن":"بدون پاسخ";}
function getRecipientResponse(r,guests){const gs=guests.filter(g=>g.recipient_id===r.id).sort((a,b)=>new Date(b.created_at)-new Date(a.created_at));const guest=gs[0],rsvp=Array.isArray(guest?.invitation_rsvps)?guest.invitation_rsvps[0]:guest?.invitation_rsvps;return {guest,rsvp};}
function createStatCard(label,value,tone){const el=document.createElement("article");el.className="rsvp-stat "+tone;const n=document.createElement("strong"),t=document.createElement("span");n.textContent=String(value);t.textContent=label;el.append(n,t);return el;}
async function loadRSVPRecords(ids){if(!ids.length)return {recipients:[],guests:[]};const [a,b]=await Promise.all([supabase.from("invitation_recipients").select("id,invitation_id,name,phone,created_at").in("invitation_id",ids).order("created_at"),supabase.from("invitation_guests").select("id,invitation_id,recipient_id,name,phone,created_at,invitation_rsvps!invitation_rsvps_guest_id_fkey(response,guests_count,note,created_at)").in("invitation_id",ids).order("created_at",{ascending:false})]);if(a.error)throw a.error;if(b.error)throw b.error;return {recipients:a.data||[],guests:b.data||[]};}
function invitationDateToGregorian(jy,jm,jd){
  let days=365*(jy-979)+Math.floor((jy-979)/33)*8+Math.floor(((jy-979)%33+3)/4);
  for(let m=1;m<jm;m++)days+=(m<=6?31:30);
  days+=jd-1;
  let g=days+79,gy=1600+400*Math.floor(g/146097);g%=146097;
  let leap=true;
  if(g>=36525){g--;gy+=100*Math.floor(g/36524);g%=36524;if(g>=365)g++;else leap=false;}
  gy+=4*Math.floor(g/1461);g%=1461;
  if(g>=366){leap=false;g--;gy+=Math.floor(g/365);g%=365;}
  const md=[31,leap?29:28,31,30,31,30,31,31,30,31,30,31];
  let gm=0;while(gm<12&&g>=md[gm])g-=md[gm++];
  return new Date(gy,gm,g+1);
}
function parseInvitationEventDate(value){
  if(typeof value!=="string"||!value.trim())return null;
  const s=value.replace(/[۰-۹]/g,d=>String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[٠-٩]/g,d=>String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).trim();
  const months={"فروردین":1,"اردیبهشت":2,"خرداد":3,"تیر":4,"مرداد":5,"شهریور":6,"مهر":7,"آبان":8,"آذر":9,"دی":10,"بهمن":11,"اسفند":12};
  let m=s.match(/(\d{1,2})\s+(فروردین|اردیبهشت|خرداد|تیر|مرداد|شهریور|مهر|آبان|آذر|دی|بهمن|اسفند)\s+(\d{4})/);
  if(m){const day=Number(m[1]),month=months[m[2]],year=Number(m[3]);if(day<1||day>(month<=6?31:month===12?29:30))return null;return invitationDateToGregorian(year,month,day);}
  m=s.match(/(?:^|\D)(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})(?:\D|$)/);
  if(m){const y=Number(m[1]),mo=Number(m[2]),d=Number(m[3]);if(y>=1300&&y<=1499&&mo>=1&&mo<=12&&d>=1&&d<=(mo<=6?31:mo===12?29:30))return invitationDateToGregorian(y,mo,d);if(y>=1900&&y<=2200&&mo>=1&&mo<=12&&d>=1&&d<=31){const dt=new Date(y,mo-1,d);return dt.getFullYear()===y&&dt.getMonth()===mo-1&&dt.getDate()===d?dt:null;}}
  m=s.match(/(?:^|\D)(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})(?:\D|$)/);
  if(m){const day=Number(m[1]),mo=Number(m[2]),y=Number(m[3]);if(y>=1300&&y<=1499&&mo>=1&&mo<=12&&day>=1&&day<=(mo<=6?31:mo===12?29:30))return invitationDateToGregorian(y,mo,day);if(y>=1900&&y<=2200&&mo>=1&&mo<=12&&day>=1&&day<=31){const dt=new Date(y,mo-1,day);return dt.getFullYear()===y&&dt.getMonth()===mo-1&&dt.getDate()===day?dt:null;}}
  return null;
}
function isInvitationDatePast(value){const date=parseInvitationEventDate(value);if(!date)return false;const today=new Date();today.setHours(0,0,0,0);date.setHours(0,0,0,0);return date<today;}
async function deleteExpiredInvitations(){
  const button=$("delete-expired-invitations"),notice=$("expired-invitations-notice");
  if(!currentUser||!supabase)return;
  button.disabled=true;button.textContent="در حال بررسی…";notice.classList.add("hidden");
  try{
    const {data:rows,error}=await supabase.from("invitations").select("id,title,status,created_at").eq("owner_id",currentUser.id).is("organization_id",null);
    if(error)throw error;
    if(!rows?.length){message("دعوت‌نامه‌ای برای بررسی وجود ندارد.",false,notice);return;}
    const ids=rows.map(x=>x.id);
    const {data:designRows,error:designError}=await supabase.from("invitation_designs").select("invitation_id,design_json").in("invitation_id",ids);
    if(designError)throw designError;
    const designs=new Map((designRows||[]).map(x=>[x.invitation_id,x.design_json||{}]));
    const parseable=rows.filter(x=>parseInvitationEventDate(designs.get(x.id)?.date));
    const expired=rows.filter(x=>isInvitationDatePast(designs.get(x.id)?.date));
    if(!expired.length){message("کارت تاریخ‌گذشته‌ای با تاریخ قابل تشخیص پیدا نشد."+(rows.length>parseable.length?" "+(rows.length-parseable.length)+" کارت تاریخ قابل تشخیص ندارند یا سال آن‌ها ثبت نشده است؛ برای جلوگیری از حذف اشتباه، نگه داشته شدند.":""),false,notice);return;}
    if(!confirm("تعداد "+expired.length+" کارت با تاریخ مراسمِ گذشته پیدا شد. با حذف آن‌ها، لینک‌ها، فهرست مدعوین و پاسخ‌های مرتبط نیز به‌صورت دائمی حذف می‌شوند. ادامه می‌دهید؟"))return;
    let deleted=0;const failures=[];
    for(const row of expired){
      const design=designs.get(row.id)||{};
      try{
        if(design.background_image_path)await deleteStoredBackground(design.background_image_path,row.id);
        const {data,error:deleteError}=await supabase.from("invitations").delete().eq("id",row.id).eq("owner_id",currentUser.id).select("id");
        if(deleteError)throw deleteError;
        if(data?.length)deleted++;
        else failures.push(row.title+": حذف از پایگاه داده تأیید نشد.");
      }catch(error){failures.push(row.title+": "+(error.message||"خطای نامشخص"));}
    }
    await loadWorkspace();
    message(deleted+" کارت تاریخ‌گذشته حذف شد."+(failures.length?" "+failures.length+" مورد حذف نشد: "+failures.join(" | "):""),failures.length>0||storageWarnings>0,notice);
  }catch(error){message("بررسی یا حذف کارت‌های تاریخ‌گذشته ناموفق بود: "+error.message,true,notice);}
  finally{button.disabled=false;button.textContent="حذف کارت‌های تاریخ‌گذشته";}
}

async function loadWorkspace(){
 if(!currentUser||!supabase)return;const list=$("invitation-list"),select=$("template-select");list.replaceChildren();const loading=document.createElement("p");loading.className="empty-state";loading.textContent="در حال دریافت اطلاعات…";list.append(loading);
 const [{data:rows,error:re},{data:ts,error:te}]=await Promise.all([supabase.from("invitations").select("id,title,status,created_at").eq("owner_id",currentUser.id).is("organization_id",null).order("created_at",{ascending:false}),supabase.from("invitation_templates").select("id,title,design_schema").eq("is_active",true).order("created_at",{ascending:false})]);
 if(re){message("دریافت دعوت‌نامه‌ها ناموفق بود: "+re.message,true,$("workspace-notice"));list.replaceChildren();return;}templates=ts||[];select.replaceChildren();addOption(select,"","بدون قالب (شروع ساده)");if(te)message("قالب‌ها فعلاً بارگذاری نشدند؛ می‌توانید بدون قالب شروع کنید.",true,$("workspace-notice"));else{templates.forEach(t=>addOption(select,t.id,t.title));renderTemplateGallery();}
 if(!rows?.length){const x=document.createElement("p");x.className="empty-state";x.textContent="هنوز دعوت‌نامه‌ای نساخته‌اید. اولین پیش‌نویس خود را ایجاد کنید.";list.replaceChildren(x);$("rsvp-overview")?.classList.add("hidden");return;}
 const ids=rows.map(r=>r.id),[{data:links,error:le},{data:designRows,error:de},data]=await Promise.all([supabase.from("invitation_links").select("id,invitation_id,slug,is_active").in("invitation_id",ids).order("created_at",{ascending:false}),supabase.from("invitation_designs").select("invitation_id,design_json").in("invitation_id",ids),loadRSVPRecords(ids)]);if(le)throw le;if(de)throw de;const designByInvitation=new Map((designRows||[]).map(d=>[d.invitation_id,d.design_json||{}]));
 cachedRecipients=data.recipients;cachedRsvpGuests=data.guests;
 const latest=new Map();(links||[]).forEach(l=>{if(l.is_active&&!latest.has(l.invitation_id))latest.set(l.invitation_id,l);});list.replaceChildren();
 rows.forEach(row=>{const card=document.createElement("article");card.className="invitation-item dashboard-invitation-item";const info=document.createElement("div"),title=document.createElement("strong"),meta=document.createElement("small");title.textContent=row.title;meta.textContent=(row.status==="draft"?"پیش‌نویس":row.status==="published"?"منتشرشده":"بایگانی‌شده")+" · ایجاد: "+new Date(row.created_at).toLocaleDateString("fa-IR");info.append(title,meta);card.append(info);const link=latest.get(row.id),design=designByInvitation.get(row.id)||{},guests=cachedRecipients.filter(r=>r.invitation_id===row.id),replied=guests.filter(r=>!!getRecipientResponse(r,cachedRsvpGuests).rsvp).length,details=document.createElement("small");details.className="invitation-rsvp-mini";const eventInfo=[design.date,design.time,design.location].filter(Boolean).join(" · ");details.textContent=eventInfo?"اطلاعات مراسم: "+eventInfo:"اطلاعات تاریخ و مکان هنوز تکمیل نشده است";card.append(details);const mini=document.createElement("small");mini.className="invitation-rsvp-mini";mini.textContent=guests.length?"مدعو: "+guests.length+" · پاسخ‌داده: "+replied+" · بی‌پاسخ: "+(guests.length-replied):"هنوز فهرست مدعوین ثبت نشده است";card.append(mini);const actions=document.createElement("div");actions.className="invitation-actions";
 const edit=document.createElement("button");edit.type="button";edit.className="btn secondary";edit.textContent="ویرایش طراحی";edit.addEventListener("click",()=>{activeCardInvitation=row;publicSlug=link?.slug||null;showWorkspace();openDesignEditor(row);});actions.append(edit);
 const view=document.createElement("button");view.type="button";view.className="btn secondary";view.textContent="مشاهده کارت";view.addEventListener("click",()=>openOwnerCardPreview(row,link?.slug||""));actions.append(view);
 const manage=document.createElement("button");manage.type="button";manage.className="btn secondary";manage.textContent="مدیریت مدعوین و پاسخ‌ها";manage.addEventListener("click",()=>openRsvpManager(row).catch(e=>message("بارگذاری گزارش پاسخ‌ها ناموفق بود: "+e.message,true,$("rsvp-recipient-notice"))));actions.append(manage);
 if(link){const share=document.createElement("button");share.type="button";share.className="btn secondary";share.textContent="ارسال لینک";share.addEventListener("click",()=>shareInvitation(row.title,link.slug,share));actions.append(share);}
 card.append(actions);list.append(card);});
}
async function openRsvpManager(invitation){if(!hasPermission("rsvp")||!hasPermission("dashboard")){message("دسترسی به مدیریت مدعوین برای این حساب فعال نیست.",true,$("notice"));return;}activeRsvpInvitation=invitation;showDashboard();$("rsvp-page").classList.remove("hidden");$("rsvp-manager-title").textContent="مدعوین و پاسخ‌ها: "+invitation.title;$("rsvp-manager-subtitle").textContent="گزارش اختصاصی دعوت‌نامه «"+invitation.title+"»";$("rsvp-manager").classList.remove("hidden");$("rsvp-recipient-notice").classList.add("hidden");await refreshRsvpManager();$("rsvp-page").scrollIntoView({behavior:"smooth",block:"start"});}
async function refreshRsvpManager(){if(!activeRsvpInvitation||!supabase)return;const id=activeRsvpInvitation.id,[a,b]=await Promise.all([supabase.from("invitation_recipients").select("id,invitation_id,name,phone,created_at").eq("invitation_id",id).order("created_at"),supabase.from("invitation_guests").select("id,invitation_id,recipient_id,name,phone,created_at,invitation_rsvps!invitation_rsvps_guest_id_fkey(response,guests_count,note,created_at)").eq("invitation_id",id).order("created_at",{ascending:false})]);if(a.error)throw a.error;if(b.error)throw b.error;const rs=a.data||[],gs=b.data||[];cachedRecipients=cachedRecipients.filter(r=>r.invitation_id!==id).concat(rs);cachedRsvpGuests=cachedRsvpGuests.filter(g=>g.invitation_id!==id).concat(gs);const c={accepted:0,declined:0,maybe:0,pending:0};rs.forEach(r=>{const x=getRecipientResponse(r,gs).rsvp;if(!x)c.pending++;else c[x.response]++;});$("rsvp-manager-stats").replaceChildren(createStatCard("کل مدعوین",rs.length,"neutral"),createStatCard("پذیرفته‌اند",c.accepted,"accepted"),createStatCard("بدون پاسخ",c.pending,"pending"),createStatCard("رد کرده‌اند",c.declined,"declined"),createStatCard("نامطمئن",c.maybe,"maybe"));const list=$("rsvp-recipient-list");list.replaceChildren();if(!rs.length){const empty=document.createElement("p");empty.className="empty-state";empty.textContent="هنوز مدعوی ثبت نشده است. نام و شماره همراه را اضافه کنید تا پاسخ‌ها قابل پیگیری باشند.";list.append(empty);return;}
 rs.forEach(r=>{const x=getRecipientResponse(r,gs).rsvp,item=document.createElement("article");item.className="recipient-row";const details=document.createElement("div"),name=document.createElement("strong"),phone=document.createElement("small"),status=document.createElement("span");name.textContent=r.name;phone.textContent=r.phone;status.className="recipient-status "+(x?.response||"pending");status.textContent=rsvpLabel(x?.response);details.append(name,phone);item.append(details,status);if(x){const extra=document.createElement("div");extra.className="recipient-extra";const count=document.createElement("span"),note=document.createElement("span"),date=document.createElement("small");count.textContent="تعداد همراهان: "+x.guests_count;note.textContent=x.note?"پیام: "+x.note:"بدون پیام";date.textContent=new Date(x.created_at).toLocaleString("fa-IR");extra.append(count,note,date);item.append(extra);}const del=document.createElement("button");del.type="button";del.className="btn subtle-danger";del.textContent="حذف";del.addEventListener("click",async()=>{if(!confirm("این مدعو از فهرست حذف شود؟"))return;const {error}=await supabase.from("invitation_recipients").delete().eq("id",r.id);if(error)message(error.message,true,$("rsvp-recipient-notice"));else{await refreshRsvpManager();await loadWorkspace();}});item.append(del);list.append(item);});
}

function getInvitationUrl(slug){
  const url=new URL(location.href);
  url.search="";
  url.hash="";
  url.searchParams.set("invite",slug);
  return url.toString();
}
async function shareInvitation(title,slug,button){
  const notice=$("card-view-page")&&!$("card-view-page").classList.contains("hidden")?$("card-view-notice"):$("workspace-notice");
  if(!slug){message("ابتدا دعوت‌نامه را منتشر کنید تا لینک اختصاصی ساخته شود.",true,notice);return;}
  const url=getInvitationUrl(slug);
  const shareData={title:"دعوت‌نامه: "+title,text:"شما به «"+title+"» دعوت شده‌اید. برای مشاهده دعوت‌نامه و ثبت پاسخ، لینک زیر را باز کنید:",url};
  const old=button?.textContent;
  if(button){button.disabled=true;button.textContent="در حال آماده‌سازی…";}
  try{
    if(typeof navigator.share==="function"){
      await navigator.share(shareData);
      message("منوی ارسال دعوت‌نامه باز شد.",false,notice);
      return;
    }
    if(navigator.clipboard?.writeText){
      await navigator.clipboard.writeText(url);
      message("لینک دعوت‌نامه کپی شد؛ آن را در پیام‌رسان یا پیامک برای مخاطب بفرستید.",false,notice);
      return;
    }
    message("لینک دعوت‌نامه: "+url,false,notice);
  }catch(error){
    if(error?.name==="AbortError")return;
    try{
      await navigator.clipboard.writeText(url);
      message("ارسال مستقیم انجام نشد؛ لینک دعوت‌نامه کپی شد تا آن را برای مخاطب بفرستید.",false,notice);
    }catch{
      message("ارسال خودکار در این مرورگر در دسترس نیست. لینک دعوت‌نامه: "+url,true,notice);
    }
  }finally{
    if(button){button.disabled=false;button.textContent=old||"ارسال لینک دعوت";}
  }
}
function makeSlug(){const bytes=new Uint8Array(18);crypto.getRandomValues(bytes);return Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("");}
async function handlePublish(invitationId,existingSlug,button){
  if(!currentUser||!supabase){message("نشست کاربری معتبر نیست؛ دوباره وارد حساب شوید.",true,$("card-view-notice"));return null;}
  button.disabled=true;const old=button.textContent;button.textContent="در حال انتشار…";
  let slug=existingSlug;
  try{
    if(!slug){slug=makeSlug();const {error}=await supabase.from("invitation_links").insert({invitation_id:invitationId,slug,is_active:true});if(error)throw error;}
    const {error:updateError}=await supabase.from("invitations").update({status:"published",published_at:new Date().toISOString()}).eq("id",invitationId).eq("owner_id",currentUser.id);
    if(updateError){if(!existingSlug)await supabase.from("invitation_links").delete().eq("invitation_id",invitationId).eq("slug",slug);throw updateError;}
  }catch(error){
    message("انتشار دعوت‌نامه ناموفق بود: "+(error?.message||"خطای نامشخص"),true,$("card-view-notice"));
    button.disabled=false;button.textContent=old;return null;
  }
  const url=getInvitationUrl(slug);
  try{await navigator.clipboard.writeText(url.toString());}catch{}
  message("دعوت‌نامه منتشر شد. لینک اختصاصی آماده است: "+url.toString(),false,$("card-view-notice"));
  // A refresh failure must never turn a completed database publication into a failed result.
  try{await loadWorkspace();}catch(refreshError){
    message("دعوت‌نامه منتشر شد و لینک آن آماده است؛ فقط تازه‌سازی فهرست با خطا روبه‌رو شد: "+(refreshError?.message||"خطای نامشخص"),false,$("card-view-notice"));
  }
  return slug;
}
function adminUsersMessage(text,error=false){const el=$("admin-users-notice");if(!el)return;el.textContent=text;el.classList.toggle("hidden",!text);el.classList.toggle("error",error);}
async function adminUsersAction(payload){const {data,error}=await supabase.functions.invoke("admin-users",{body:payload});if(error)throw error;if(data?.error)throw new Error(data.error);return data;}
async function loadAdminUsers(){
 if(currentRole!=="super_admin"||!currentUser)return;
 const list=$("admin-users-list");list.replaceChildren();const loading=document.createElement("p");loading.className="empty-state";loading.textContent="در حال دریافت کاربران…";list.append(loading);
 const data=await adminUsersAction({action:"list",page:1});list.replaceChildren();
 if(!data.users?.length){const empty=document.createElement("p");empty.className="empty-state";empty.textContent="کاربری ثبت نشده است.";list.append(empty);return;}
 const permissionLabels=[["dashboard","داشبورد مدیریتی"],["workspace","صفحه کاری و طراحی دعوت‌نامه"],["card","مشاهده و انتشار کارت"],["rsvp","مدیریت مدعوین و پاسخ‌ها"]];
 data.users.forEach(user=>{
  const row=document.createElement("article");row.className="admin-user-row";
  const info=document.createElement("div");info.className="admin-user-info";
  const name=document.createElement("strong");name.textContent=user.full_name||"بدون نام";
  const email=document.createElement("span");email.textContent="نام کاربری: "+(user.email||"بدون ایمیل");
  const meta=document.createElement("small");meta.textContent="نقش: "+(user.role==="super_admin"?"سوپر مدیر":user.role==="admin"?"مدیر برنامه":"کاربر عادی")+(user.phone?" · همراه: "+user.phone:"")+" · ثبت‌نام: "+new Date(user.created_at).toLocaleDateString("fa-IR")+(user.last_sign_in_at?" · آخرین ورود: "+new Date(user.last_sign_in_at).toLocaleDateString("fa-IR"):" · هنوز وارد نشده");
  info.append(name,email,meta);row.append(info);
  const controls=document.createElement("div");controls.className="admin-user-controls";
  const protectedUser=user.role==="super_admin";
  const role=document.createElement("select");role.setAttribute("aria-label","نقش کاربر");[["user","کاربر عادی"],["admin","مدیر برنامه"]].forEach(([v,l])=>{const o=document.createElement("option");o.value=v;o.textContent=l;role.append(o);});role.value=user.role==="super_admin"?"user":user.role;role.disabled=protectedUser;
  role.addEventListener("change",async()=>{role.disabled=true;try{await adminUsersAction({action:"set-role",user_id:user.id,role:role.value});adminUsersMessage("نقش کاربر به‌روزرسانی شد.");await loadAdminUsers();}catch(e){adminUsersMessage(e.message,true);role.value=user.role==="super_admin"?"user":user.role;role.disabled=protectedUser;}});
  controls.append(role);
  const suspended=!!(user.banned_until&&new Date(user.banned_until)>new Date());
  const status=document.createElement("button");status.type="button";status.className="btn secondary";status.textContent=suspended?"فعال‌سازی":"غیرفعال‌سازی";status.disabled=protectedUser;
  status.addEventListener("click",async()=>{status.disabled=true;try{await adminUsersAction({action:"set-status",user_id:user.id,suspended:!suspended});adminUsersMessage(suspended?"حساب کاربر فعال شد.":"حساب کاربر غیرفعال شد.");await loadAdminUsers();}catch(e){adminUsersMessage(e.message,true);status.disabled=protectedUser;}});
  controls.append(status);
  const recovery=document.createElement("button");recovery.type="button";recovery.className="btn secondary";recovery.textContent="ارسال لینک بازیابی رمز";recovery.disabled=protectedUser||!user.email;
  recovery.addEventListener("click",async()=>{if(!confirm("لینک بازیابی رمز عبور برای "+user.email+" ارسال شود؟"))return;recovery.disabled=true;try{await adminUsersAction({action:"send-password-recovery",user_id:user.id});adminUsersMessage("درخواست ارسال لینک بازیابی ثبت شد.");}catch(e){adminUsersMessage(e.message,true);}finally{recovery.disabled=protectedUser||!user.email;}});
  controls.append(recovery);
  const del=document.createElement("button");del.type="button";del.className="btn subtle-danger";del.textContent="حذف دائمی";del.disabled=protectedUser;
  del.addEventListener("click",async()=>{if(!confirm("حساب «"+(user.full_name||user.email)+"» برای همیشه حذف شود؟ تمام دعوت‌نامه‌های متعلق به او به‌همراه لینک‌ها، فهرست مدعوین، پاسخ‌ها و تصاویرشان نیز دائماً حذف می‌شوند. سازمان‌های متعلق به او حذف می‌شوند؛ دعوت‌نامه‌های متعلق به سایر کاربران باقی می‌مانند. این عملیات برگشت‌پذیر نیست."))return;del.disabled=true;try{await adminUsersAction({action:"delete",user_id:user.id});adminUsersMessage("حساب کاربر حذف شد.");await loadAdminUsers();}catch(e){adminUsersMessage(e.message,true);del.disabled=protectedUser;}});
  controls.append(del);row.append(controls);
  if(!protectedUser){
   const perms=document.createElement("div");perms.className="admin-user-permissions";const heading=document.createElement("strong");heading.textContent="دسترسی به بخش‌های برنامه";perms.append(heading);
   const grid=document.createElement("div");grid.className="admin-permission-grid";
   permissionLabels.forEach(([code,label])=>{const lab=document.createElement("label");const cb=document.createElement("input");cb.type="checkbox";cb.checked=user.permissions?.[code]!==false;cb.addEventListener("change",async()=>{cb.disabled=true;try{await adminUsersAction({action:"set-permission",user_id:user.id,permission_code:code,is_allowed:cb.checked});adminUsersMessage("دسترسی «"+label+"» به‌روزرسانی شد.");}catch(e){cb.checked=!cb.checked;adminUsersMessage(e.message,true);}finally{cb.disabled=false;}});lab.append(cb,document.createTextNode(label));grid.append(lab);});
   perms.append(grid);row.append(perms);
  }
  list.append(row);
 });
 if(data.has_more){const note=document.createElement("p");note.className="admin-users-help";note.textContent="فهرست فعلی ۲۰۰ کاربر اول را نشان می‌دهد.";list.append(note);}
}
$("refresh-admin-users").addEventListener("click",()=>loadAdminUsers().catch(e=>adminUsersMessage(e.message,true)));

function showPublicPage(){document.body.classList.add("guest-mode");ui.welcome.classList.add("hidden");ui.auth.classList.add("hidden");ui.dashboard.classList.add("hidden");workspacePage().classList.add("hidden");$("card-view-page").classList.add("hidden");$("app-tabs").classList.add("hidden");$("rsvp-page").classList.add("hidden");$("public-invitation").classList.remove("hidden");}
function renderCardSurface(card,details,title,design={}){
  card.dataset.theme=["classic","rose","midnight"].includes(design.theme)?design.theme:"classic";
  renderInvitationText(card,design.card_title||title||"دعوت‌نامه",design,details);
  applyDesignStyles(card,design);
  applyElementPositions(card,design.element_positions||{});
}
const backgroundSignedUrlCache=new Map();
let cardPreviewLoadSequence=0;
async function getSignedBackgroundUrl(invitationId,path){
  const key=invitationId+":"+path,now=Date.now(),cached=backgroundSignedUrlCache.get(key);
  if(cached&&cached.expiresAt>now)return cached.url;
  const signed=await invokeBackgroundAction("signed-view",invitationId,{path});
  backgroundSignedUrlCache.set(key,{url:signed.signedUrl,expiresAt:now+23*60*60*1000});
  return signed.signedUrl;
}
function preloadBackgroundImage(url){
  if(!url)return Promise.resolve(false);
  return new Promise(resolve=>{
    const image=new Image();
    image.onload=()=>resolve(true);
    image.onerror=()=>resolve(false);
    image.src=url;
    if(typeof image.decode==="function")image.decode().then(()=>resolve(true)).catch(()=>{});
  });
}
async function openOwnerCardPreview(invitation,slug=""){
  const loadSequence=++cardPreviewLoadSequence;
  activeCardInvitation=invitation;publicSlug=slug||null;showCardView();
  const publishButton=$("publish-card-view"),shareButton=$("share-card-view");
  publishButton.disabled=false;publishButton.textContent=invitation.status==="published"?"کپی لینک دعوت":"انتشار دعوت‌نامه";
  shareButton.disabled=!slug;shareButton.textContent="ارسال لینک دعوت";
  message("در حال آماده‌سازی کارت…",false,$("card-view-notice"));
  try{
    const {data,error}=await supabase.from("invitation_designs").select("design_json").eq("invitation_id",invitation.id).maybeSingle();
    if(error)throw error;
    if(loadSequence!==cardPreviewLoadSequence)return;
    const design=data?.design_json&&typeof data.design_json==="object"?{...data.design_json}:{};
    const path=design.background_image_path;
    const cached=path?backgroundSignedUrlCache.get(invitation.id+":"+path):null;
    if(cached&&cached.expiresAt>Date.now())design.background_image_signed_url=cached.url;
    renderCardSurface($("card-view-card"),$("card-view-details"),invitation.title,design);
    if(path&&!design.background_image_signed_url){
      message("متن کارت آماده است؛ تصویر زمینه در حال بارگذاری است…",false,$("card-view-notice"));
      const url=await getSignedBackgroundUrl(invitation.id,path);
      if(loadSequence!==cardPreviewLoadSequence)return;
      await preloadBackgroundImage(url);
      if(loadSequence!==cardPreviewLoadSequence)return;
      design.background_image_signed_url=url;
      applyDesignStyles($("card-view-card"),design);
    }
    if(loadSequence===cardPreviewLoadSequence)message("",false,$("card-view-notice"));
  }catch(error){if(loadSequence===cardPreviewLoadSequence)message("بارگذاری کارت ناموفق بود: "+error.message,true,$("card-view-notice"));}
}
async function openPublicInvitation(slug,asOwner=false,invitation=null){
  publicSlug=slug;ownerCardView=asOwner;if(asOwner){activeCardInvitation=invitation||activeCardInvitation;const publishButton=$("publish-card-view"),shareButton=$("share-card-view");if(activeCardInvitation){publishButton.disabled=false;publishButton.textContent=activeCardInvitation.status==="published"?"کپی لینک دعوت":"انتشار دعوت‌نامه";shareButton.disabled=activeCardInvitation.status!=="published";}else{publishButton.disabled=true;shareButton.disabled=true;}}if(asOwner){showCardView();$("rsvp-form").classList.add("hidden");message("در حال بارگذاری کارت…",false,$("card-view-notice"));}else{showPublicPage();$("rsvp-form").classList.add("hidden");message("در حال بارگذاری دعوت‌نامه…",false,$("public-notice"));}
  try{
    const response=await fetch(`${SUPABASE_URL}/functions/v1/public-invitation?slug=${encodeURIComponent(slug)}`);
    const data=await response.json();if(!response.ok)throw new Error(data.error||"دعوت‌نامه پیدا نشد.");
    const design=data.design&&typeof data.design==="object"?data.design:{};
    const publicCard=$(asOwner?"card-view-card":"public-card"),details=$(asOwner?"card-view-details":"public-details");
    renderCardSurface(publicCard,details,data.invitation?.title,design);
    message("",false,$(asOwner?"card-view-notice":"public-notice"));if(!asOwner)$("rsvp-form").classList.remove("hidden");
  }catch(error){message(error.message,true,$(asOwner?"card-view-notice":"public-notice"));$(asOwner?"card-view-title":"public-title").textContent="دعوت‌نامه در دسترس نیست";}
}

let editingInvitationId = null;
let editingDesign = {};
let editorLoadSequence = 0;
let selectedBackgroundFile = null;
let backgroundPreviewObjectUrl = null;
let resetDefaultBackgroundOnSave = false;
function setBackgroundImagePreview(url){const wrap=$("background-image-preview-wrap"),img=$("background-image-preview");if(!wrap||!img)return;if(url){img.src=url;wrap.classList.remove("hidden");}else{img.removeAttribute("src");wrap.classList.add("hidden");}}
async function invokeBackgroundAction(action,invitationId,extra={}){const {data,error}=await supabase.functions.invoke("invitation-background",{body:{action,invitation_id:invitationId,...extra}});if(error)throw error;if(data?.error)throw new Error(data.error);return data;}
async function uploadSelectedBackground(file,invitationId){if(!file)return null;const allowed={"image/jpeg":true,"image/png":true,"image/webp":true};if(!allowed[file.type])throw new Error("فقط تصاویر JPG، PNG و WebP پذیرفته می‌شوند.");if(file.size>5*1024*1024)throw new Error("حجم تصویر نباید بیشتر از ۵ مگابایت باشد.");const signed=await invokeBackgroundAction("create-upload",invitationId,{content_type:file.type});const {error}=await supabase.storage.from("invitation-backgrounds").uploadToSignedUrl(signed.path,signed.token,file,{contentType:file.type,upsert:false});if(error)throw error;return signed.path;}
async function deleteStoredBackground(path,invitationId){if(!path)return;await invokeBackgroundAction("delete-file",invitationId,{path});backgroundSignedUrlCache.delete(invitationId+":"+path);}
async function openDesignEditor(invitation) {
  // Finish all pending writes for the current invitation before switching editor context.
  const hadPendingAutosave=designSaveTimer!==null;
  clearTimeout(designSaveTimer);designSaveTimer=null;
  if(designSaveInProgress)await new Promise(resolve=>designSaveWaiters.push(resolve));
  if(hadPendingAutosave||designSavePending||designSaveLastError){designSavePending=false;await persistDesign({silent:true});}
  if(designSaveLastError){message("به‌دلیل ذخیره‌نشدن تغییرات، تعویض دعوت‌نامه متوقف شد. ابتدا اتصال را بررسی و دوباره ذخیره کنید.",true,$("editor-notice"));return;}
  const panel=$("design-editor"), form=$("design-form"), notice=$("editor-notice");
  const loadSequence=++editorLoadSequence;
  editingInvitationId=invitation.id;
  editingInvitation=invitation;
  editingDesign={};
  resetDefaultBackgroundOnSave=false;
  selectedBackgroundFile=null;
  if(backgroundPreviewObjectUrl){URL.revokeObjectURL(backgroundPreviewObjectUrl);backgroundPreviewObjectUrl=null;}
  $("background-image-file").value="";
  $("background-image-notice").textContent="تصویر پس از ذخیره طراحی، به‌صورت خصوصی بارگذاری می‌شود.";
  setBackgroundImagePreview("");
  $("editor-heading").textContent="طراحی کارت: "+(invitation.title||"دعوت‌نامه");
  form.elements.card_title.value=invitation.title||"";
  setPositionMode(false);
  notice.classList.add("hidden");
  panel.dataset.designLoading="true";
  panel.classList.remove("hidden");
  panel.scrollIntoView({behavior:"smooth",block:"start"});

  const applyFormValues=(design={})=>{
    editingDesign=withInvitationCopyDefaults(design&&typeof design==="object"?design:{});
    for(const key of ["intro_text","description","date","time","location","address","custom_text"]) form.elements[key].value=getDesignText(editingDesign,key);
    if(form.elements.host)form.elements.host.value=getDesignText(editingDesign,"host");
    updatePrimaryTitleLabel(editingDesign);
    form.elements.background_preset.value=typeof editingDesign.background_preset==="string"?editingDesign.background_preset:getDefaultBackgroundPreset(editingDesign);
    renderHeadingOptions(editingDesign);
    form.elements.heading_text.value=String(editingDesign.heading_text||"").trim()||form.elements.heading_text.value;
    renderBackgroundPresetGallery(editingDesign);
    const theme=["classic","rose","midnight"].includes(editingDesign.theme)?editingDesign.theme:"classic";
    form.querySelectorAll('input[name="theme"]').forEach(input=>input.checked=input.value===theme);
    form.elements.font_family.value=["vazirmatn","serif","tahoma"].includes(editingDesign.font_family)?editingDesign.font_family:"vazirmatn";
    form.elements.text_align.value=["center","right","left"].includes(editingDesign.text_align)?editingDesign.text_align:"center";
    const palette={classic:{accent:"#a27a3c",background:"#fffdf5"},rose:{accent:"#a75f70",background:"#fff5f5"},midnight:{accent:"#e7cc91",background:"#17283f"}};
    const defaults=palette[theme];
    form.elements.accent_color.value=/^#[0-9a-f]{6}$/i.test(editingDesign.accent_color||"")?editingDesign.accent_color:defaults.accent;
    form.elements.title_color.value=/^#[0-9a-f]{6}$/i.test(editingDesign.title_color||"")?editingDesign.title_color:defaults.accent;
    form.elements.body_color.value=/^#[0-9a-f]{6}$/i.test(editingDesign.body_color||"")?editingDesign.body_color:"#344054";
    form.elements.heading_color.value=/^#[0-9a-f]{6}$/i.test(editingDesign.heading_color||"")?editingDesign.heading_color:defaults.accent;
    form.elements.intro_color.value=/^#[0-9a-f]{6}$/i.test(editingDesign.intro_color||"")?editingDesign.intro_color:(editingDesign.body_color||"#344054");
    form.elements.address_color.value=/^#[0-9a-f]{6}$/i.test(editingDesign.address_color||"")?editingDesign.address_color:(editingDesign.body_color||"#344054");
    form.elements.custom_color.value=/^#[0-9a-f]{6}$/i.test(editingDesign.custom_color||"")?editingDesign.custom_color:(editingDesign.body_color||"#344054");
    form.elements.background_color.value=/^#[0-9a-f]{6}$/i.test(editingDesign.background_color||"")?editingDesign.background_color:defaults.background;
    form.elements.background_image.value=typeof editingDesign.background_image==="string"?editingDesign.background_image:"";
    if(editingDesign.background_image_signed_url)setBackgroundImagePreview(editingDesign.background_image_signed_url);
    else if(editingDesign.background_image)setBackgroundImagePreview(editingDesign.background_image);
    else setBackgroundImagePreview("");
    form.elements.card_layout.value=["classic","compact","poster"].includes(editingDesign.card_layout)?editingDesign.card_layout:"classic";
    form.elements.orientation.value=editingDesign.orientation==="landscape"?"landscape":"portrait";
    renderHeadingOptions(editingDesign);
    form.elements.heading_size.value=editingDesign.heading_size??20;
    form.elements.intro_size.value=editingDesign.intro_size??17;
    form.elements.title_size.value=editingDesign.title_size??30;
    form.elements.body_size.value=editingDesign.body_size??15;
    form.elements.address_size.value=editingDesign.address_size??15;
    form.elements.custom_size.value=editingDesign.custom_size??15;
    for(const key of ["heading_font","intro_font","title_font","body_font","address_font","custom_font"])form.elements[key].value=["vazirmatn","serif","tahoma"].includes(editingDesign[key])?editingDesign[key]:"vazirmatn";
    form.elements.title_weight.value=String(editingDesign.title_weight||700);
    form.elements.frame_style.value=["none","gold","double"].includes(editingDesign.frame_style)?editingDesign.frame_style:"gold";
    const richEditor=$("rich-text-editor");
    const richHtml=String(editingDesign.rich_text_html||"").trim()||legacyDesignToRichTextHtml(editingDesign,form.elements.card_title.value||invitation.title||"دعوت‌نامه");
    form.elements.rich_text_html.value=sanitizeRichTextHtml(richHtml);
    if(richEditor)richEditor.innerHTML=form.elements.rich_text_html.value;
    updateSizeLabels();
  };

  applyFormValues({});
  resetDesignHistory();
  renderDesignPreview(false);
  if(!supabase){
    panel.dataset.designLoading="false";
    message("اتصال پایگاه داده در دسترس نیست؛ فرم باز است اما ذخیره‌سازی ممکن نیست.",true,notice);
    return;
  }
  try{
    const {data,error}=await supabase.from("invitation_designs").select("design_json,version").eq("invitation_id",invitation.id).maybeSingle();
    if(loadSequence!==editorLoadSequence)return;
    if(error){
      panel.dataset.designLoading="false";
      message("فرم طراحی باز شد، اما طراحی قبلی بارگذاری نشد: "+error.message+"؛ می‌توانید طراحی تازه‌ای وارد کنید.",true,notice);
      return;
    }
    const design=data?.design_json&&typeof data.design_json==="object"?{...data.design_json}:{};
    if(!design.category){const linkedTemplate=templates.find(t=>t.id===invitation.template_id);design.category=linkedTemplate?.design_schema?.category||"عمومی";}
    if(data?.version&&!design.version)design.version=data.version;
    applyFormValues(design);
    if(design.background_image_path){try{const signedUrl=await getSignedBackgroundUrl(invitation.id,design.background_image_path);editingDesign.background_image_signed_url=signedUrl;await preloadBackgroundImage(signedUrl);setBackgroundImagePreview(signedUrl);}catch(error){message("تصویر ذخیره‌شده بارگذاری نشد: "+error.message,true,notice);}}
    resetDesignHistory();
    renderDesignPreview(false);
    notice.classList.add("hidden");
    panel.dataset.designLoading="false";
  }catch(error){
    if(loadSequence===editorLoadSequence){panel.dataset.designLoading="false";message("فرم طراحی باز است؛ دریافت طراحی قبلی با خطا روبه‌رو شد: "+(error?.message||"خطای نامشخص"),true,notice);}
  }
}
function updateSizeLabels(){
  const form=$("design-form");
  $("heading-size-value").textContent=form.elements.heading_size.value;
  $("intro-size-value").textContent=form.elements.intro_size.value;
  $("title-size-value").textContent=form.elements.title_size.value;
  $("body-size-value").textContent=form.elements.body_size.value;
  $("address-size-value").textContent=form.elements.address_size.value;
  $("custom-size-value").textContent=form.elements.custom_size.value;
}
function updatePrimaryTitleLabel(design={}){
  const label=$("primary-title-label");
  if(!label)return;
  label.firstChild.textContent=getPresetCategory(design)==="ترحیم"?"نام مرحوم / مرحومه":"عنوان اصلی کارت";
}
function collectDesignForm(){
  const form=$("design-form"),data={...editingDesign};
  for(const key of ["intro_text","description","date","time","location","address","custom_text"]) data[key]=String(form.elements[key].value||"").trim();
  data.rich_text_html=sanitizeRichTextHtml(form.elements.rich_text_html?.value||$("rich-text-editor")?.innerHTML||"");
  data.copy_fields_initialized=true;
  data.host=String(data.host||"");
  data.heading_size=Math.min(36,Math.max(12,Number(form.elements.heading_size.value)||20));
  data.intro_size=Math.min(32,Math.max(12,Number(form.elements.intro_size.value)||17));
  data.address_size=Math.min(30,Math.max(12,Number(form.elements.address_size.value)||15));
  data.custom_size=Math.min(30,Math.max(12,Number(form.elements.custom_size.value)||15));
  const validFont=v=>["vazirmatn","serif","tahoma"].includes(v)?v:"vazirmatn";
  for(const key of ["heading_font","intro_font","title_font","body_font","address_font","custom_font"])data[key]=validFont(form.elements[key]?.value);
  data.theme=form.elements.theme.value||"classic";
  data.category=getPresetCategory(data);
  data.background_preset=form.elements.background_preset.value||getDefaultBackgroundPreset(data);
  data.heading_text=String(form.elements.heading_text?.value||"").trim().slice(0,140);
  data.orientation=form.elements.orientation?.value==="landscape"?"landscape":"portrait";
  data.font_family=["vazirmatn","serif","tahoma"].includes(form.elements.font_family.value)?form.elements.font_family.value:"vazirmatn";
  data.text_align=["center","right","left"].includes(form.elements.text_align.value)?form.elements.text_align.value:"center";
  data.accent_color=/^#[0-9a-f]{6}$/i.test(form.elements.accent_color.value)?form.elements.accent_color.value:"#a27a3c";
  data.title_color=/^#[0-9a-f]{6}$/i.test(form.elements.title_color.value)?form.elements.title_color.value:data.accent_color;
  data.body_color=/^#[0-9a-f]{6}$/i.test(form.elements.body_color.value)?form.elements.body_color.value:"#344054";
  for(const key of ["heading_color","intro_color","address_color","custom_color"])data[key]=/^#[0-9a-f]{6}$/i.test(form.elements[key]?.value||"")?form.elements[key].value:"#344054";
  data.background_color=/^#[0-9a-f]{6}$/i.test(form.elements.background_color.value)?form.elements.background_color.value:"#fffdf5";
  const imageUrl=String(form.elements.background_image.value||"").trim();
  try{const parsed=new URL(imageUrl);data.background_image=parsed.protocol==="https:"?parsed.href:"";}catch{data.background_image="";}
  delete data.background_image_signed_url;
  data.card_layout=["classic","compact","poster"].includes(form.elements.card_layout.value)?form.elements.card_layout.value:"classic";
  data.orientation=form.elements.orientation?.value==="landscape"?"landscape":"portrait";
  data.title_size=Math.min(56,Math.max(20,Number(form.elements.title_size.value)||30));
  data.body_size=Math.min(30,Math.max(12,Number(form.elements.body_size.value)||15));
  data.title_weight=["400","600","700"].includes(form.elements.title_weight.value)?Number(form.elements.title_weight.value):700;
  data.frame_style=["none","gold","double"].includes(form.elements.frame_style.value)?form.elements.frame_style.value:"gold";
  data.version=Number(editingDesign.version)||1;
  return data;
}
let positionModeEnabled=false;
let activePointerDrag=null;
const POSITION_KEYS=["title","intro_text","description","location","custom_text","rich_text","decoration"];
function makePositionedElement(key,element){
  const wrapper=document.createElement("div");wrapper.className="invitation-element";wrapper.dataset.elementKey=key;wrapper.append(element);return wrapper;
}
function ensurePositionedWrapper(element,key){
  if(!element||!element.parentNode)return null;
  if(element.parentElement?.classList.contains("invitation-element"))return element.parentElement;
  const parent=element.parentNode;
  const wrapper=document.createElement("div");
  wrapper.className="invitation-element";
  wrapper.dataset.elementKey=key;
  parent.insertBefore(wrapper,element);
  wrapper.appendChild(element);
  return wrapper;
}
function ensureDecoration(card){
  let decoration=card.querySelector('[data-element-key="decoration"]');
  if(!decoration){decoration=makePositionedElement("decoration",document.createTextNode("✦"));decoration.classList.add("invitation-decoration");card.append(decoration);}
  return decoration;
}
function applyElementPositions(card,positions={}){
  if(!card)return;
  // Recalculate the card's natural height on every render and viewport resize.
  card.style.minHeight="";
  const cardWidth=Math.max(1,card.clientWidth||card.getBoundingClientRect().width);
  card.querySelectorAll(".invitation-element").forEach(wrapper=>{
    wrapper.style.left="";wrapper.style.top="";wrapper.style.position="";wrapper.style.transform="";wrapper.style.width="";
    const key=wrapper.dataset.elementKey,point=positions&&positions[key];
    if(key==="rich_text"){
      const cardStyle=getComputedStyle(card);
      const verticalPadding=(parseFloat(cardStyle.paddingTop)||0)+(parseFloat(cardStyle.paddingBottom)||0);
      const naturalTextHeight=Math.max(wrapper.offsetHeight,wrapper.scrollHeight);
      const requiredHeight=Math.ceil(naturalTextHeight+verticalPadding+72);
      const currentHeight=Math.max(1,card.clientHeight||card.getBoundingClientRect().height);
      if(requiredHeight>currentHeight)card.style.minHeight=requiredHeight+"px";
    }
    if(!point||!Number.isFinite(Number(point.x))||!Number.isFinite(Number(point.y)))return;
    const targetWidth=key==="title"?"90%":key==="rich_text"?"92%":"86%";
    wrapper.style.width=targetWidth;
    wrapper.style.maxWidth="calc(100% - 32px)";
    wrapper.style.position="absolute";
    wrapper.style.transform="translate(-50%,-50%)";
    let cardHeight=Math.max(1,card.clientHeight||card.getBoundingClientRect().height);
    const elementHeight=Math.max(1,wrapper.offsetHeight);
    if(elementHeight+48>cardHeight){
      card.style.minHeight=(elementHeight+48)+"px";
      cardHeight=Math.max(card.clientHeight,card.getBoundingClientRect().height);
    }
    const halfWidth=wrapper.offsetWidth/2,halfHeight=wrapper.offsetHeight/2;
    const minX=Math.min(50,(halfWidth+16)/cardWidth*100),maxX=100-minX;
    const minY=Math.min(50,(halfHeight+24)/cardHeight*100),maxY=100-minY;
    const x=Math.max(minX,Math.min(maxX,Number(point.x)));
    const y=Math.max(minY,Math.min(maxY,Number(point.y)));
    Object.assign(wrapper.style,{left:x+"%",top:y+"%"});
  });
  card.classList.toggle("position-mode",positionModeEnabled&&!card.closest(".public-page")?.classList.contains("hidden"));
}
function setPositionMode(enabled){
  positionModeEnabled=!!enabled;
  const toggle=$("toggle-position-mode"),help=$("position-mode-help");
  if(toggle){toggle.setAttribute("aria-pressed",String(positionModeEnabled));toggle.textContent=positionModeEnabled?"پایان جابه‌جایی عناصر":"فعال‌کردن جابه‌جایی عناصر";}
  if(help)help.textContent=positionModeEnabled?"عنوان یا هر بخش کارت را با انگشت یا ماوس بکشید و در جای دلخواه رها کنید.":"برای تعیین جای دقیق عنوان و جزئیات، حالت جابه‌جایی را فعال کنید.";
  $("public-card").classList.toggle("position-mode",positionModeEnabled);
  $("editor-preview-card").classList.toggle("position-mode",positionModeEnabled);
}
function positionFromPointer(card,event,wrapper){
  const rect=card.getBoundingClientRect();
  const width=Math.max(1,rect.width),height=Math.max(1,rect.height);
  const halfWidth=(wrapper?.offsetWidth||0)/2,halfHeight=(wrapper?.offsetHeight||0)/2;
  const minX=Math.min(50,(halfWidth+16)/width*100),maxX=100-minX;
  const minY=Math.min(50,(halfHeight+24)/height*100),maxY=100-minY;
  const rawX=((event.clientX-rect.left)/width)*100,rawY=((event.clientY-rect.top)/height)*100;
  return {x:Math.max(minX,Math.min(maxX,rawX)),y:Math.max(minY,Math.min(maxY,rawY))};
}
$("toggle-position-mode").addEventListener("click",()=>setPositionMode(!positionModeEnabled));
$("restore-saved-design").textContent="بازگردانی به تنظیمات پیش‌فرض";
$("restore-saved-design").addEventListener("click",()=>{
  if(!editingInvitationId)return;
  const form=$("design-form");
  const category=editingDesign.category||getPresetCategory(editingDesign);
  const preset=getDefaultBackgroundPreset({...editingDesign,category});
  form.elements.theme.value="classic";
  form.querySelectorAll('input[name="theme"]').forEach(input=>input.checked=input.value==="classic");
  form.elements.font_family.value="vazirmatn";
  form.elements.text_align.value="center";
  form.elements.accent_color.value="#a27a3c";
  form.elements.title_color.value="#a27a3c";
  form.elements.body_color.value="#344054";
  form.elements.heading_color.value="#a27a3c";
  form.elements.intro_color.value="#344054";
  form.elements.address_color.value="#344054";
  form.elements.custom_color.value="#344054";
  form.elements.background_color.value="#fffdf5";
  form.elements.background_image.value="";
  $("background-image-file").value="";
  selectedBackgroundFile=null;
  if(backgroundPreviewObjectUrl){URL.revokeObjectURL(backgroundPreviewObjectUrl);backgroundPreviewObjectUrl=null;}
  delete editingDesign.background_image_signed_url;
  delete editingDesign.background_image_preview_url;
  form.elements.card_layout.value="classic";
  form.elements.orientation.value="portrait";
  form.elements.heading_size.value="20";
  form.elements.intro_size.value="17";
  form.elements.title_size.value="30";
  form.elements.body_size.value="15";
  form.elements.address_size.value="15";
  form.elements.custom_size.value="15";
  for(const key of ["heading_font","intro_font","title_font","body_font","address_font","custom_font"])form.elements[key].value="vazirmatn";
  form.elements.title_weight.value="700";
  form.elements.frame_style.value="gold";
  form.elements.background_preset.value=preset;
  editingDesign={...editingDesign,category,theme:"classic",font_family:"vazirmatn",text_align:"center",accent_color:"#a27a3c",title_color:"#a27a3c",body_color:"#344054",heading_color:"#a27a3c",intro_color:"#344054",address_color:"#344054",custom_color:"#344054",background_color:"#fffdf5",background_image:"",card_layout:"classic",orientation:"portrait",heading_size:20,intro_size:17,title_size:30,body_size:15,address_size:15,custom_size:15,heading_font:"vazirmatn",intro_font:"vazirmatn",title_font:"vazirmatn",body_font:"vazirmatn",address_font:"vazirmatn",custom_font:"vazirmatn",title_weight:700,frame_style:"gold",background_preset:preset};
  delete editingDesign.element_positions;
  resetDefaultBackgroundOnSave=true;
  renderBackgroundPresetGallery(editingDesign);
  updateSizeLabels();
  renderDesignPreview(false);
  recordDesignHistory();
  scheduleDesignAutosave();
  message("تنظیمات ظاهری به حالت پیش‌فرض بازگشت و برای ذخیره خودکار در صف قرار گرفت. اطلاعات دعوت‌نامه حفظ شده‌اند.",false,$("editor-notice"));
});
$("reset-element-positions").addEventListener("click",()=>{
  editingDesign={...editingDesign};delete editingDesign.element_positions;
  const card=$("editor-preview-card");applyElementPositions(card,{});
  recordDesignHistory();scheduleDesignAutosave();
  message("جای عناصر به چیدمان پیش‌فرض بازگشت و برای ذخیره خودکار در صف قرار گرفت.",false,$("editor-notice"));
});
$("editor-preview-card").addEventListener("pointerdown",event=>{
  if(!positionModeEnabled||!editingInvitationId||designSaveInProgress)return;
  const wrapper=event.target.closest(".invitation-element");if(!wrapper)return;
  event.preventDefault();wrapper.setPointerCapture?.(event.pointerId);
  recordDesignHistory();
  const card=$("editor-preview-card"),key=wrapper.dataset.elementKey,point=positionFromPointer(card,event,wrapper);
  const positions={...(editingDesign.element_positions||{}),[key]:point};
  editingDesign={...editingDesign,element_positions:positions};
  applyElementPositions(card,positions);
  activePointerDrag={pointerId:event.pointerId,wrapper,card,key};
  wrapper.classList.add("dragging");
});
$("editor-preview-card").addEventListener("pointermove",event=>{
  if(!activePointerDrag||activePointerDrag.pointerId!==event.pointerId)return;
  const {card,key,wrapper}=activePointerDrag,point=positionFromPointer(card,event,wrapper);
  editingDesign={...editingDesign,element_positions:{...(editingDesign.element_positions||{}),[key]:point}};
  applyElementPositions(card,editingDesign.element_positions);
});
function finishElementDrag(event){
  if(!activePointerDrag||activePointerDrag.pointerId!==event.pointerId)return;
  activePointerDrag.wrapper.classList.remove("dragging");activePointerDrag=null;
  recordDesignHistory();scheduleDesignAutosave();
}
$("editor-preview-card").addEventListener("pointerup",finishElementDrag);
$("editor-preview-card").addEventListener("pointercancel",finishElementDrag);

function applyDesignStyles(card,design){
  const fonts={vazirmatn:"Vazirmatn,Tahoma,sans-serif",serif:"Georgia,'Times New Roman',serif",tahoma:"Tahoma,sans-serif"};
  const accent=/^#[0-9a-f]{6}$/i.test(design.accent_color||"")?design.accent_color:null;
  const background=/^#[0-9a-f]{6}$/i.test(design.background_color||"")?design.background_color:null;
  card.style.fontFamily=fonts[design.font_family]||fonts.vazirmatn;
  card.style.textAlign=["center","right","left"].includes(design.text_align)?design.text_align:"center";
  if(accent)card.style.setProperty("--card-accent",accent);
  const preset=String(design.background_preset||getDefaultBackgroundPreset(design));
  card.dataset.backgroundPreset=preset;
  card.style.backgroundColor=background||"";
  const chosenImage=design.background_image_signed_url||design.background_image_preview_url||design.background_image;
  const customImage=chosenImage&&(/^https:\/\//i.test(chosenImage)||/^blob:/i.test(chosenImage));
  card.style.backgroundImage=customImage
    ? `linear-gradient(#ffffffa8,#ffffffa8),url("${String(chosenImage).replace(/["\\\\]/g,"")}")`
    : `linear-gradient(${getPresetTint(preset)},${getPresetTint(preset)}),url("${getBackgroundArtPath(preset)}")`;
  card.style.backgroundSize="cover";
  card.style.backgroundPosition="center";
  card.dataset.layout=["classic","compact","poster"].includes(design.card_layout)?design.card_layout:"classic";
  card.dataset.orientation=design.orientation==="landscape"?"landscape":"portrait";
  card.dataset.frame=["none","gold","double"].includes(design.frame_style)?design.frame_style:"gold";
  const titleColor=/^#[0-9a-f]{6}$/i.test(design.title_color||"")?design.title_color:(accent||"#a27a3c");
  const bodyColor=/^#[0-9a-f]{6}$/i.test(design.body_color||"")?design.body_color:"#344054";
  const headingColor=/^#[0-9a-f]{6}$/i.test(design.heading_color||"")?design.heading_color:(accent||"#a27a3c");
  const introColor=/^#[0-9a-f]{6}$/i.test(design.intro_color||"")?design.intro_color:bodyColor;
  const addressColor=/^#[0-9a-f]{6}$/i.test(design.address_color||"")?design.address_color:bodyColor;
  const customColor=/^#[0-9a-f]{6}$/i.test(design.custom_color||"")?design.custom_color:bodyColor;
  const headingText=card.querySelector(".card-heading");
  const fontFor=key=>fonts[design[key]||design.font_family]||fonts.vazirmatn;
  if(headingText){headingText.style.fontSize=`${Math.min(36,Math.max(12,Number(design.heading_size)||20))}px`;headingText.style.fontFamily=fontFor("heading_font");headingText.style.setProperty("color",headingColor,"important");}
  const heading=card.querySelector("h1");
  if(heading){heading.style.fontSize=`${Math.min(56,Math.max(20,Number(design.title_size)||30))}px`;heading.style.fontFamily=fontFor("title_font");heading.style.fontWeight=String(design.title_weight||700);heading.style.setProperty("color",titleColor,"important");}
  card.querySelectorAll(".public-intro").forEach(el=>{el.style.fontSize=`${Math.min(32,Math.max(12,Number(design.intro_size)||17))}px`;el.style.fontFamily=fontFor("intro_font");el.style.setProperty("color",introColor,"important");});
  card.querySelectorAll(".public-description").forEach(el=>{el.style.fontSize=`${Math.min(30,Math.max(12,Number(design.body_size)||15))}px`;el.style.fontFamily=fontFor("body_font");el.style.setProperty("color",bodyColor,"important");});
  card.querySelectorAll(".public-location").forEach(el=>{el.style.fontSize=`${Math.min(30,Math.max(12,Number(design.address_size)||15))}px`;el.style.fontFamily=fontFor("address_font");el.style.setProperty("color",addressColor,"important");});
  card.querySelectorAll(".public-custom-text").forEach(el=>{el.style.fontSize=`${Math.min(30,Math.max(12,Number(design.custom_size)||15))}px`;el.style.fontFamily=fontFor("custom_font");el.style.setProperty("color",customColor,"important");});
}
function renderDesignPreview(scroll=true){
  const form=$("design-form"),card=$("editor-preview-card"),details=$("editor-preview-details");
  const notice=$("editor-notice");
  try{
    if(!form||!card||!details)throw new Error("بخش نمایش زنده در صفحه پیدا نشد.");
    const design={...collectDesignForm(),background_image_signed_url:editingDesign.background_image_signed_url||""};
    card.dataset.theme=design.theme||"classic";
    renderInvitationText(card,form.elements.card_title.value.trim()||"عنوان دعوت‌نامه",design,details);
    applyDesignStyles(card,design);
    applyElementPositions(card,design.element_positions||{});
    if(notice&&notice.dataset.previewError){notice.classList.add("hidden");delete notice.dataset.previewError;}
    if(scroll)card.scrollIntoView({behavior:"smooth",block:"center"});
  }catch(error){
    if(notice){
      notice.dataset.previewError="true";
      message("خطا در به‌روزرسانی نمایش زنده: "+(error?.message||"خطای نامشخص"),true,notice);
      notice.scrollIntoView({behavior:"smooth",block:"nearest"});
    }
  }
}
let editorPositionResizeFrame=0;
window.addEventListener("resize",()=>{
  if(editorPositionResizeFrame)cancelAnimationFrame(editorPositionResizeFrame);
  editorPositionResizeFrame=requestAnimationFrame(()=>{
    if($("design-editor")?.classList.contains("hidden"))return;
    const design=collectDesignForm();
    applyElementPositions($("editor-preview-card"),design.element_positions||{});
  });
});
$("background-image-file").addEventListener("change",e=>{const file=e.target.files?.[0];if(!file)return;if(!["image/jpeg","image/png","image/webp"].includes(file.type)){e.target.value="";return message("فقط تصاویر JPG، PNG و WebP پذیرفته می‌شوند.",true,$("editor-notice"));}if(file.size>5*1024*1024){e.target.value="";return message("حجم تصویر نباید بیشتر از ۵ مگابایت باشد.",true,$("editor-notice"));}selectedBackgroundFile=file;$("design-form").elements.background_image.value="";if(backgroundPreviewObjectUrl)URL.revokeObjectURL(backgroundPreviewObjectUrl);backgroundPreviewObjectUrl=URL.createObjectURL(file);editingDesign.background_image_preview_url=backgroundPreviewObjectUrl;editingDesign.background_image="";delete editingDesign.background_image_signed_url;setBackgroundImagePreview(backgroundPreviewObjectUrl);$("background-image-notice").textContent="تصویر انتخاب شد؛ با ذخیره طراحی بارگذاری خواهد شد.";renderDesignPreview(false);});
$("design-form").elements.background_image?.addEventListener("input",()=>{if(!$("design-form").elements.background_image.value.trim())return;selectedBackgroundFile=null;$("background-image-file").value="";if(backgroundPreviewObjectUrl){URL.revokeObjectURL(backgroundPreviewObjectUrl);backgroundPreviewObjectUrl=null;}delete editingDesign.background_image_preview_url;});
$("remove-background-image").addEventListener("click",()=>{selectedBackgroundFile=null;$("background-image-file").value="";$("design-form").elements.background_image.value="";if(backgroundPreviewObjectUrl){URL.revokeObjectURL(backgroundPreviewObjectUrl);backgroundPreviewObjectUrl=null;}editingDesign={...editingDesign,background_image:"",background_image_path:""};delete editingDesign.background_image_signed_url;delete editingDesign.background_image_preview_url;setBackgroundImagePreview("");$("background-image-notice").textContent="تصویر دلخواه حذف شد؛ زمینه آماده یا نشانی HTTPS استفاده می‌شود.";renderDesignPreview(false);recordDesignHistory();scheduleDesignAutosave();});
const designForm=$("design-form");
function syncLiveDesignPreview(event){
  if($("design-editor").classList.contains("hidden"))return;
  recordDesignHistory();
  if(event?.target?.name==="orientation"){
    const orientation=event.target.value==="landscape"?"landscape":"portrait";
    const field=designForm.elements.background_preset;
    if(!String(field.value||"").includes("-"+orientation+"-")){
      const replacement=(BACKGROUND_PRESETS[getPresetCategory(editingDesign)]||BACKGROUND_PRESETS["عمومی"]).find(item=>item[0].includes("-"+orientation+"-"));
      if(replacement)field.value=replacement[0];
      renderBackgroundPresetGallery(editingDesign);
    }
  }
  updateSizeLabels();
  renderDesignPreview(false);
  scheduleDesignAutosave();
}
const richTextEditor=$("rich-text-editor");
let savedRichTextRange=null;
function rememberRichTextSelection(){
  const selection=window.getSelection();
  if(selection?.rangeCount&&richTextEditor?.contains(selection.anchorNode)){
    savedRichTextRange=selection.getRangeAt(0).cloneRange();
  }
}
document.addEventListener("selectionchange",rememberRichTextSelection);
richTextEditor?.addEventListener("blur",rememberRichTextSelection);
function restoreRichTextSelection(){
  if(!richTextEditor)return null;
  const selection=window.getSelection();
  let range=null;
  if(selection?.rangeCount&&richTextEditor.contains(selection.anchorNode)){
    range=selection.getRangeAt(0).cloneRange();
    savedRichTextRange=range.cloneRange();
  }else if(savedRichTextRange&&richTextEditor.contains(savedRichTextRange.commonAncestorContainer)){
    range=savedRichTextRange.cloneRange();
  }
  richTextEditor.focus({preventScroll:true});
  if(range){selection.removeAllRanges();selection.addRange(range);}
  return range;
}
function notifyRichTextChange(range=null){
  if(range){
    const selection=window.getSelection();
    selection.removeAllRanges();selection.addRange(range);
    savedRichTextRange=range.cloneRange();
  }else rememberRichTextSelection();
  richTextEditor.dispatchEvent(new Event("input",{bubbles:true}));
}
function applyInlineStyleToSelection(style){
  let range=restoreRichTextSelection();
  if(!range)return false;
  if(range.collapsed){
    const node=range.startContainer;
    const element=node.nodeType===Node.ELEMENT_NODE?node:node.parentElement;
    const block=element?.closest("p,div,li")||richTextEditor;
    range=document.createRange();
    range.selectNodeContents(block);
  }
  if(range.collapsed)return false;
  const walker=document.createTreeWalker(richTextEditor,NodeFilter.SHOW_TEXT);
  const segments=[];
  while(walker.nextNode()){
    const node=walker.currentNode;
    if(!node.nodeValue?.length)continue;
    let startsAfter=false,endsBefore=false;
    try{
      startsAfter=range.comparePoint(node,0)===1;
      endsBefore=range.comparePoint(node,node.length)===-1;
    }catch{continue;}
    if(startsAfter||endsBefore)continue;
    const start=node===range.startContainer?range.startOffset:0;
    const end=node===range.endContainer?range.endOffset:node.length;
    if(end>start)segments.push({node,start,end});
  }
  const spans=[];
  for(let i=segments.length-1;i>=0;i--){
    const {node,start,end}=segments[i];
    const selected=node.splitText(start);
    selected.splitText(end-start);
    const span=document.createElement("span");
    for(const [property,value] of Object.entries(style))span.style[property]=value;
    selected.parentNode.insertBefore(span,selected);
    span.append(selected);
    spans.unshift(span);
  }
  if(!spans.length)return false;
  const next=document.createRange();
  next.setStartBefore(spans[0]);next.setEndAfter(spans[spans.length-1]);
  notifyRichTextChange(next);
  return true;
}
function applyRichTextCommand(command,value=null){
  if(!richTextEditor)return;
  const range=restoreRichTextSelection();
  if(range&&["bold","italic","underline"].includes(command)){
    const walker=document.createTreeWalker(richTextEditor,NodeFilter.SHOW_TEXT);
    let firstSelectedText=null;
    while(walker.nextNode()){try{if(range.intersectsNode(walker.currentNode)){firstSelectedText=walker.currentNode;break;}}catch{}}
    const computed=firstSelectedText?getComputedStyle(firstSelectedText.parentElement||richTextEditor):getComputedStyle(richTextEditor);
    let style={};
    if(command==="bold")style={fontWeight:Number(computed.fontWeight)>=600?"400":"700"};
    if(command==="italic")style={fontStyle:computed.fontStyle==="italic"?"normal":"italic"};
    if(command==="underline")style={textDecoration:computed.textDecorationLine.includes("underline")?"none":"underline"};
    if(range.collapsed){document.execCommand(command,false,null);notifyRichTextChange();}
    else applyInlineStyleToSelection(style);
    return;
  }
  if(range&&command==="foreColor"){
    applyInlineStyleToSelection({color:value});
    return;
  }
  if(range&&command==="fontName"){
    applyInlineStyleToSelection({fontFamily:value});
    return;
  }
  if(!range)return;
  if(command.startsWith("justify")){
    document.execCommand(command,false,null);
    notifyRichTextChange();
  }
}
function applyRichTextSize(size){
  applyInlineStyleToSelection({fontSize:Math.min(72,Math.max(10,Number(size)||16))+"px"});
}
richTextEditor?.addEventListener("input",()=>{
  $("design-form").elements.rich_text_html.value=sanitizeRichTextHtml(richTextEditor.innerHTML);
});
richTextEditor?.addEventListener("paste",event=>{
  event.preventDefault();
  const text=event.clipboardData?.getData("text/plain")||"";
  document.execCommand("insertText",false,text);
});
document.querySelectorAll("[data-rich-command]").forEach(button=>{
  button.addEventListener("pointerdown",event=>{rememberRichTextSelection();event.preventDefault();});
  button.addEventListener("click",()=>applyRichTextCommand(button.dataset.richCommand));
});
for(const id of ["rich-text-color","rich-text-font","rich-text-size"]){
  const control=$(id);
  control?.addEventListener("pointerdown",rememberRichTextSelection);
  control?.addEventListener("focus",rememberRichTextSelection);
  control?.addEventListener("keydown",rememberRichTextSelection);
}
$("rich-text-color")?.addEventListener("change",event=>applyRichTextCommand("foreColor",event.target.value));
$("rich-text-font")?.addEventListener("change",event=>applyRichTextCommand("fontName",event.target.value));
$("rich-text-size")?.addEventListener("change",event=>applyRichTextSize(event.target.value));
$("rich-text-newline")?.addEventListener("mousedown",event=>{rememberRichTextSelection();event.preventDefault();});
$("rich-text-newline")?.addEventListener("click",()=>{const range=restoreRichTextSelection();if(range){document.execCommand("insertLineBreak");notifyRichTextChange();}});
$("rich-text-paragraph")?.addEventListener("mousedown",event=>{rememberRichTextSelection();event.preventDefault();});
$("rich-text-paragraph")?.addEventListener("click",()=>{const range=restoreRichTextSelection();if(range){document.execCommand("insertParagraph");notifyRichTextChange();}});
$("rich-text-align-right")?.addEventListener("mousedown",event=>{rememberRichTextSelection();event.preventDefault();});
$("rich-text-align-right")?.addEventListener("click",()=>applyRichTextCommand("justifyRight"));
$("rich-text-align-center")?.addEventListener("mousedown",event=>{rememberRichTextSelection();event.preventDefault();});
$("rich-text-align-center")?.addEventListener("click",()=>applyRichTextCommand("justifyCenter"));
$("rich-text-align-left")?.addEventListener("mousedown",event=>{rememberRichTextSelection();event.preventDefault();});
$("rich-text-align-left")?.addEventListener("click",()=>applyRichTextCommand("justifyLeft"));

designForm.addEventListener("input",syncLiveDesignPreview);
designForm.addEventListener("change",syncLiveDesignPreview);
designForm.addEventListener("keyup",syncLiveDesignPreview);
let designSaveTimer=null,designSaveInProgress=false,designSavePending=false,designSaveWaiters=[],designSaveLastError=null;
let designUndoStack=[],designRedoStack=[],designHistorySnapshot="";
function resolveDesignSaveWaiters(){const waiters=designSaveWaiters.splice(0);waiters.forEach(resolve=>resolve());}
const DESIGN_HISTORY_LIMIT=50;
function getDesignFormSnapshot(){
  const values={};
  for(const field of Array.from(designForm.elements)){
    if(!field.name||field.type==="file"||field.type==="submit"||field.type==="button")continue;
    if(field.type==="radio"){if(field.checked)values[field.name]=field.value;}
    else if(field.type==="checkbox")values[field.name]=field.checked;
    else values[field.name]=field.value;
  }
  values.__element_positions=editingDesign.element_positions||null;
  values.__background_image_path=editingDesign.background_image_path||"";
  values.__background_image_signed_url=editingDesign.background_image_signed_url||"";
  values.__reset_default_background=!!resetDefaultBackgroundOnSave;
  return JSON.stringify(values);
}
function designSnapshotsEqual(left,right){
  const a=JSON.parse(left),b=JSON.parse(right);
  delete a.__background_image_signed_url;delete b.__background_image_signed_url;
  // This flag describes a one-time save operation, not persisted design content.
  delete a.__reset_default_background;delete b.__reset_default_background;
  return JSON.stringify(a)===JSON.stringify(b);
}
function updateDesignHistoryButtons(){
  const undo=$("undo-design"),redo=$("redo-design");
  if(undo)undo.disabled=designUndoStack.length===0;
  if(redo)redo.disabled=designRedoStack.length===0;
}
function resetDesignHistory(){
  designUndoStack=[];designRedoStack=[];designHistorySnapshot=getDesignFormSnapshot();updateDesignHistoryButtons();
}
function recordDesignHistory(){
  const current=getDesignFormSnapshot();
  if(!designHistorySnapshot){designHistorySnapshot=current;return;}
  if(current===designHistorySnapshot)return;
  designUndoStack.push(designHistorySnapshot);
  if(designUndoStack.length>DESIGN_HISTORY_LIMIT)designUndoStack.shift();
  designRedoStack=[];
  designHistorySnapshot=current;
  updateDesignHistoryButtons();
}
function restoreDesignHistorySnapshot(snapshot){
  const values=JSON.parse(snapshot);
  if(selectedBackgroundFile){
    selectedBackgroundFile=null;
    $("background-image-file").value="";
    if(backgroundPreviewObjectUrl){URL.revokeObjectURL(backgroundPreviewObjectUrl);backgroundPreviewObjectUrl=null;}
    delete editingDesign.background_image_preview_url;
  }
  for(const field of Array.from(designForm.elements)){
    if(!field.name||field.type==="file"||!(field.name in values))continue;
    if(field.type==="radio")field.checked=field.value===values[field.name];
    else if(field.type==="checkbox")field.checked=!!values[field.name];
    else field.value=values[field.name];
  }
  const richEditor=$("rich-text-editor");
  if(richEditor&&designForm.elements.rich_text_html)richEditor.innerHTML=sanitizeRichTextHtml(designForm.elements.rich_text_html.value);
  editingDesign={...editingDesign};
  if(values.__element_positions)editingDesign.element_positions=values.__element_positions;else delete editingDesign.element_positions;
  editingDesign.background_image_path=values.__background_image_path||"";
  if(values.__background_image_signed_url)editingDesign.background_image_signed_url=values.__background_image_signed_url;else delete editingDesign.background_image_signed_url;
  resetDefaultBackgroundOnSave=!!values.__reset_default_background;
  designHistorySnapshot=snapshot;
  updateDesignHistoryButtons();
  updateSizeLabels();renderDesignPreview(false);
  setBackgroundImagePreview(editingDesign.background_image_signed_url||designForm.elements.background_image.value||"");
  // Signed storage URLs expire; refresh from the private object path when restoring history.
  const invitationId=editingInvitationId,path=editingDesign.background_image_path;
  if(path){
    invokeBackgroundAction("signed-view",invitationId,{path}).then(signed=>{
      if(editingInvitationId===invitationId&&editingDesign.background_image_path===path){
        editingDesign.background_image_signed_url=signed.signedUrl;
        setBackgroundImagePreview(signed.signedUrl);
        renderDesignPreview(false);
      }
    }).catch(error=>message("بازیابی تصویر پس‌زمینه ناموفق بود: "+error.message,true,$("editor-notice")));
  }
}
function moveDesignHistory(direction){
  const from=direction==="undo"?designUndoStack:designRedoStack;
  const to=direction==="undo"?designRedoStack:designUndoStack;
  if(!from.length)return;
  to.push(getDesignFormSnapshot());
  const snapshot=from.pop();
  restoreDesignHistorySnapshot(snapshot);
  scheduleDesignAutosave();
}
$("undo-design").addEventListener("click",()=>moveDesignHistory("undo"));
$("redo-design").addEventListener("click",()=>moveDesignHistory("redo"));
function scheduleDesignAutosave(){
  if(!editingInvitationId||!currentUser||!supabase||$("design-editor").classList.contains("hidden"))return;
  clearTimeout(designSaveTimer);
  const status=$("design-save-status");
  if(status)status.textContent="تغییرات ذخیره‌نشده…";
  if(designSaveInProgress){designSavePending=true;return;}
  designSaveTimer=setTimeout(()=>persistDesign({silent:true}),900);
}
async function persistDesign({silent=false}={}){
  if(!editingInvitationId||!currentUser||!supabase)return;
  if(designSaveInProgress){designSavePending=true;return;}
  clearTimeout(designSaveTimer);designSaveInProgress=true;designSaveLastError=null;
  const form=designForm,button=form.querySelector('button[type="submit"]'),status=$("design-save-status");
  const title=String(form.elements.card_title.value||"").trim();
  const snapshotAtStart=getDesignFormSnapshot();
  if(!title||!form.checkValidity()){
    if(status)status.textContent="برای ذخیره، فیلدهای الزامی را کامل کنید.";
    designSaveLastError=new Error("فیلدهای الزامی کامل نیستند.");
    designSaveInProgress=false;resolveDesignSaveWaiters();return;
  }
  // Lock editor controls during the database/storage transaction to prevent mixed snapshots.
  const saveControls=Array.from(form.querySelectorAll("input,select,textarea,button"));
  const saveControlsDisabled=saveControls.map(control=>control.disabled);
  saveControls.forEach(control=>control.disabled=true);
  if(!silent)button.textContent="در حال ذخیره…";
  if(status)status.textContent="در حال ذخیره خودکار…";
  let previousPath=editingDesign.background_image_path||"",uploadedPath=null;
  try{
    if(selectedBackgroundFile){uploadedPath=await uploadSelectedBackground(selectedBackgroundFile,editingInvitationId);editingDesign={...editingDesign,background_image_path:uploadedPath};delete editingDesign.background_image_signed_url;delete editingDesign.background_image_preview_url;editingDesign.background_image="";}
    const design=collectDesignForm();
    delete design.background_image_signed_url;delete design.background_image_preview_url;
    if(resetDefaultBackgroundOnSave){design.background_image_path="";design.background_image="";}
    if(!selectedBackgroundFile&&!design.background_image_path&&previousPath)design.background_image_path="";
    const {error:titleError}=await supabase.from("invitations").update({title}).eq("id",editingInvitationId).eq("owner_id",currentUser.id);
    if(titleError)throw titleError;
    const {error:designError}=await supabase.from("invitation_designs").upsert({invitation_id:editingInvitationId,design_json:design,version:(Number(editingDesign.version)||1)+1,updated_at:new Date().toISOString()},{onConflict:"invitation_id"});
    if(designError)throw designError;
    uploadedPath=null;
    if(previousPath&&previousPath!==design.background_image_path)await deleteStoredBackground(previousPath,editingInvitationId).catch(()=>{});
    if(editingInvitation)editingInvitation.title=title;
    editingDesign=design;editingDesign.version=(Number(editingDesign.version)||1)+1;selectedBackgroundFile=null;resetDefaultBackgroundOnSave=false;
    if(backgroundPreviewObjectUrl){URL.revokeObjectURL(backgroundPreviewObjectUrl);backgroundPreviewObjectUrl=null;}
    if(design.background_image_path){const signedUrl=await getSignedBackgroundUrl(editingInvitationId,design.background_image_path);editingDesign.background_image_signed_url=signedUrl;await preloadBackgroundImage(signedUrl);setBackgroundImagePreview(signedUrl);}
    renderDesignPreview(false);
    const currentSnapshot=getDesignFormSnapshot();
    const unchanged=designSnapshotsEqual(currentSnapshot,snapshotAtStart);
    if(unchanged){designHistorySnapshot=currentSnapshot;updateDesignHistoryButtons();}
    if(status)status.textContent=unchanged?"همه تغییرات ذخیره شده‌اند":"تغییرات تازه در صف ذخیره هستند…";
    if(!silent)message("طراحی و تصویر زمینه با موفقیت ذخیره شد.",false,$("editor-notice"));
    if(!silent)await loadWorkspace();
  }catch(error){
    designSaveLastError=error;
    if(uploadedPath)await deleteStoredBackground(uploadedPath,editingInvitationId).catch(()=>{});
    if(silent){if(status)status.textContent="ذخیره خودکار ناموفق بود؛ اتصال را بررسی کنید.";}
    else message("ذخیره طراحی ناموفق بود: "+error.message,true,$("editor-notice"));
  }finally{
    designSaveInProgress=false;
    saveControls.forEach((control,index)=>control.disabled=saveControlsDisabled[index]);
    if(!silent)button.textContent="ذخیره طراحی کارت";
    if(designSavePending){
      designSavePending=false;
      // Drain edits queued during the previous write before allowing an editor switch.
      await persistDesign({silent:true});
    }
    resolveDesignSaveWaiters();
  }
}
$("design-form").addEventListener("submit",async e=>{e.preventDefault();await persistDesign({silent:false});});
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
$("delete-expired-invitations").addEventListener("click",deleteExpiredInvitations);

$("rsvp-recipient-form").addEventListener("submit",async e=>{e.preventDefault();if(!activeRsvpInvitation||!currentUser)return;const form=e.currentTarget,button=form.querySelector('button[type="submit"]'),f=new FormData(form),name=String(f.get("name")||"").trim(),phone=normalizePhone(f.get("phone"));if(name.length<2||phone.length<7)return message("نام و شماره همراه معتبر وارد کنید.",true,$("rsvp-recipient-notice"));button.disabled=true;try{const {data:recipient,error}=await supabase.from("invitation_recipients").insert({invitation_id:activeRsvpInvitation.id,name,phone}).select("id").single();if(error)throw error;const {data:oldGuests}=await supabase.from("invitation_guests").select("id").eq("invitation_id",activeRsvpInvitation.id).eq("phone",phone).is("recipient_id",null).order("created_at",{ascending:false}).limit(1);if(oldGuests?.length)await supabase.from("invitation_guests").update({recipient_id:recipient.id}).eq("id",oldGuests[0].id);form.reset();message("مدعو با موفقیت اضافه شد.",false,$("rsvp-recipient-notice"));await refreshRsvpManager();await loadWorkspace();}catch(error){message(error.message.includes("invitation_recipients_invitation_phone_key")?"این شماره قبلاً برای همین دعوت‌نامه ثبت شده است.":error.message,true,$("rsvp-recipient-notice"));}finally{button.disabled=false;}});
$("export-rsvp-csv").addEventListener("click",()=>{if(!activeRsvpInvitation)return;const rs=cachedRecipients.filter(r=>r.invitation_id===activeRsvpInvitation.id),rows=[["نام","شماره همراه","وضعیت","تعداد همراهان","پیام","زمان پاسخ"],...rs.map(r=>{const x=getRecipientResponse(r,cachedRsvpGuests).rsvp;return [r.name,r.phone,rsvpLabel(x?.response),x?.guests_count??"",x?.note??"",x?.created_at??""];})],csv="\uFEFF"+rows.map(row=>row.map(v=>'"'+String(v??"").replace(/"/g,'""')+'"').join(",")).join("\r\n"),blob=new Blob([csv],{type:"text/csv;charset=utf-8"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="invitees-"+activeRsvpInvitation.id+".csv";a.click();URL.revokeObjectURL(url);});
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
    const initialDesign=withInvitationCopyDefaults(chosen&&chosen.design_schema&&typeof chosen.design_schema==="object"
      ? {...chosen.design_schema,template_id:chosen.id,version:1}
      : {category:"عمومی",version:1});
    const pickedBackground=$("draft-background-preset")?.value;
    if(pickedBackground && (BACKGROUND_PRESETS[getPresetCategory(initialDesign)]||[]).some(item=>item[0]===pickedBackground)) initialDesign.background_preset=pickedBackground;
    const {error:designError}=await supabase.from("invitation_designs").insert({invitation_id:invitation.id,design_json:initialDesign});
    if(designError) {
      await supabase.from("invitations").delete().eq("id",invitation.id).eq("owner_id",currentUser.id);
      throw designError;
    }
    activeCardInvitation={id:invitation.id,title,status:"draft"};publicSlug=null;
    form.reset();renderTemplateGallery();renderDraftBackgroundGallery(); message("پیش‌نویس دعوت‌نامه با موفقیت ساخته شد.",false,$("workspace-notice"));
    await loadWorkspace();
  } catch(error) { message("ایجاد دعوت‌نامه ناموفق بود: "+error.message,true,$("workspace-notice")); }
  finally {submit.disabled=false; submit.textContent="ایجاد پیش‌نویس";}
});
$("logout").addEventListener("click",async()=>{const {error}=await supabase.auth.signOut(); if(error) message(error.message,true);});
window.addEventListener("online",()=>ui.connection.textContent="آنلاین");
window.addEventListener("offline",()=>ui.connection.textContent="آفلاین — امکانات حساب نیازمند اینترنت است");
if("serviceWorker" in navigator) window.addEventListener("load",()=>navigator.serviceWorker.register("./service-worker.js").catch(()=>{}));
$("rsvp-form").addEventListener("submit",async e=>{
  e.preventDefault();if(!publicSlug)return;const form=e.currentTarget,button=form.querySelector('button[type="submit"]'),f=new FormData(form);
  button.disabled=true;button.textContent="در حال ثبت…";
  try{
    const response=await fetch(`${SUPABASE_URL}/functions/v1/submit-invitation-rsvp`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({slug:publicSlug,name:f.get("name"),phone:normalizePhone(f.get("phone")),response:f.get("response"),guests_count:Number(f.get("guests_count")),note:f.get("note")})});
    const data=await response.json();if(!response.ok)throw new Error(data.error||"ثبت پاسخ ناموفق بود.");message(data.message||"پاسخ شما ثبت شد.",false,$("public-notice"));form.reset();
  }catch(error){message(error.message,true,$("public-notice"));}finally{button.disabled=false;button.textContent="ثبت پاسخ";}
});
const initialSlug=new URLSearchParams(location.search).get("invite");if(initialSlug)openPublicInvitation(initialSlug);else start();
