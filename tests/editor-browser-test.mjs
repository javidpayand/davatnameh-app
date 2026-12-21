import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve, normalize } from "node:path";

const root = process.cwd();
const mime = { ".html":"text/html; charset=utf-8", ".js":"text/javascript; charset=utf-8", ".css":"text/css; charset=utf-8", ".svg":"image/svg+xml", ".webp":"image/webp", ".json":"application/json", ".webmanifest":"application/manifest+json" };
const server = createServer(async (req,res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url,"http://127.0.0.1").pathname);
    const path = resolve(root, "." + normalize(pathname === "/" ? "/index.html" : pathname));
    if (!path.startsWith(root)) throw new Error("invalid path");
    const body = await readFile(path);
    res.writeHead(200, {"content-type":mime[extname(path)] || "application/octet-stream"});
    res.end(body);
  } catch { res.writeHead(404); res.end("not found"); }
});
await new Promise(resolve => server.listen(4173,"127.0.0.1",resolve));

const mockModule = `
const writes = [];\nwindow.__testWrites = writes;
const user = { id:"browser-test-user", email:"browser-test@example.invalid", user_metadata:{full_name:"Browser Test"} };
const rows = {
  profiles:[{user_id:"browser-test-user",full_name:"Browser Test",phone:null}],
  user_roles:[{user_id:"browser-test-user",role:"admin"}],
  user_permissions:[],
  invitations:[{id:"browser-test-invitation",owner_id:"browser-test-user",organization_id:null,title:"دعوت‌نامه آزمایشی",status:"draft",created_at:"2026-12-21T10:00:00Z"}],
  invitation_templates:[],
  invitation_links:[],
  invitation_designs:[{invitation_id:"browser-test-invitation",design_json:{category:"عمومی",intro_text:"متن اولیه",heading_text:"به یادماندنی",description:"متن اصلی آزمایشی",location:"تالار آزمایشی",address:"نشانی آزمایشی",custom_text:"متن دلخواه آزمایشی"},version:1}],
  invitation_recipients:[],
  invitation_guests:[]
};
class Query {
  constructor(table){this.table=table;this.action="select";this.payload=null;this.filters=[];}
  select(){return this;}
  eq(k,v){this.filters.push([k,v]);return this;}
  is(k,v){this.filters.push([k,v]);return this;}
  in(k,v){this.filters.push([k,v]);return this;}
  order(){return this;}
  limit(){return this;}
  insert(v){this.action="insert";this.payload=v;return this;}
  upsert(v){this.action="upsert";this.payload=v;return this;}
  update(v){this.action="update";this.payload=v;return this;}
  delete(){this.action="delete";return this;}
  single(){return this.exec(true);}
  maybeSingle(){return this.exec(true);}
  async exec(single=false){
    if(this.action==="upsert" || this.action==="insert") {
      writes.push({table:this.table,action:this.action,payload:this.payload});
      if(this.action==="insert" && this.table==="invitations") return {data:{id:"browser-test-invitation"},error:null};
      return {data:null,error:null};
    }
    if(this.action==="update" || this.action==="delete") return {data:[],error:null};
    let data = rows[this.table] || [];
    for(const [key,value] of this.filters){
      if(Array.isArray(value)) data=data.filter(row=>value.includes(row[key]));
      else data=data.filter(row=>row[key]===value);
    }
    return {data:single?(data[0]||null):data,error:null};
  }
  then(resolve,reject){return this.exec(false).then(resolve,reject);}
}
export function createClient(){
 return {
  __testWrites:writes,
  auth:{
   getSession:async()=>({data:{session:{user}},error:null}),
   onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),
   signOut:async()=>({error:null})
  },
  from:(table)=>new Query(table),
  storage:{from:()=>({})}
 };
}
`;

const browser = await chromium.launch({headless:true,args:["--no-sandbox"]});
try {
  const page = await browser.newPage({viewport:{width:1365,height:900}});
  await page.addInitScript(() => { navigator.serviceWorker?.register && (navigator.serviceWorker.register = async () => ({})); });
  await page.route("https://esm.sh/@supabase/supabase-js@2", route => route.fulfill({status:200,contentType:"text/javascript",body:mockModule}));
  await page.route("https://dhnnaycfkkpixenklscj.supabase.co/**", route => route.abort());
  await page.route("https://fonts.googleapis.com/**", route => route.abort());
  await page.goto("http://127.0.0.1:4173/",{waitUntil:"domcontentloaded"});
  await page.waitForFunction(() => document.querySelector("#app-tabs") && !document.querySelector("#app-tabs").classList.contains("hidden"),{timeout:15000}).catch(()=>{});
  await page.locator("#invitation-list .invitation-item").waitFor({state:"visible",timeout:10000});
  await page.getByRole("button",{name:"ویرایش طراحی"}).click();
  await page.locator("#design-editor").waitFor({state:"visible"});
  await page.waitForFunction(() => document.querySelector("#design-editor")?.dataset.designLoading === "false", null, {timeout:10000});
  const form = page.locator("#design-form");
  const intro = form.locator('[name="intro_text"]');
  await intro.fill("متن ویرایش‌شده برای آزمون");
  await page.locator("#undo-design").waitFor({state:"visible"});
  await page.waitForTimeout(1200);
  const autosaveResult = await page.evaluate(() => ({
    writes: (window.__testWrites || []).filter(write => write.table === "invitation_designs" && write.action === "upsert").length,
    status: document.querySelector("#design-save-status")?.textContent || ""
  }));
  if (autosaveResult.writes < 1) throw new Error("Autosave did not issue an invitation_designs upsert.");
  if (!autosaveResult.status) throw new Error("Autosave status was not rendered.");
  const undo = page.locator("#undo-design");
  if (await undo.isDisabled()) throw new Error("Undo did not become enabled after editing.");
  await undo.click();
  const undoValue = await intro.inputValue();
  if (undoValue !== "متن اولیه") throw new Error("Undo did not restore the previous intro text: " + undoValue);
  await page.locator("#redo-design").waitFor({state:"visible"});
  if (await page.locator("#redo-design").isDisabled()) {
    throw new Error("Redo was not enabled immediately after Undo; save status: " + await page.locator("#design-save-status").textContent());
  }
  await page.waitForFunction(() => document.querySelector("#design-save-status")?.textContent !== "در حال ذخیره خودکار…", null, {timeout:10000});
  if (await page.locator("#redo-design").isDisabled()) {
    throw new Error("Redo remained disabled after undo autosave; save status: " + await page.locator("#design-save-status").textContent());
  }
  await page.locator("#redo-design").click();
  const redoValue = await intro.inputValue();
  if (redoValue !== "متن ویرایش‌شده برای آزمون") throw new Error("Redo did not restore the edited intro text: " + redoValue);
  await page.waitForTimeout(1200);
  const colorCases = [
    ["heading_color", "#123456", ".card-heading"],
    ["intro_color", "#234567", ".public-intro"],
    ["title_color", "#345678", "h1"],
    ["body_color", "#456789", ".public-description"],
    ["address_color", "#56789a", ".public-location"],
    ["custom_color", "#6789ab", ".public-custom-text"]
  ];
  for (const [field,color,selector] of colorCases) {
    await form.locator(`[name="${field}"]`).fill(color);
    const expected = `rgb(${parseInt(color.slice(1,3),16)}, ${parseInt(color.slice(3,5),16)}, ${parseInt(color.slice(5,7),16)})`;
    await page.waitForFunction(({selector,expected}) => {
      const el = document.querySelector("#editor-preview-card")?.querySelector(selector);
      return !!el && getComputedStyle(el).color === expected;
    }, {selector,expected}, {timeout:3000}).catch(async () => {
      const rendered = await page.locator("#editor-preview-card").locator(selector).first().evaluate(el => getComputedStyle(el).color);
      throw new Error(`${field} did not independently update ${selector}: ${rendered} != ${expected}`);
    });
  }
  await page.waitForTimeout(1200);
  const colorWrite = await page.evaluate(() => (window.__testWrites || []).filter(write => write.table === "invitation_designs" && write.action === "upsert").at(-1)?.payload?.design_json);
  if (!colorCases.every(([field,color]) => colorWrite?.[field] === color)) throw new Error("Independent colors were not persisted in the design JSON.");
  await form.locator('[name="description"]').fill("LongInvitationTextWithoutSpaces_".repeat(90));
  const fitCheck = await page.locator("#editor-preview-card").evaluate(card => {
    const cardRect=card.getBoundingClientRect();
    const nodes=[...card.querySelectorAll(".invitation-element")];
    return nodes.map(node=>{const r=node.getBoundingClientRect();return {key:node.dataset.elementKey,left:r.left-cardRect.left,right:r.right-cardRect.left,top:r.top-cardRect.top,bottom:r.bottom-cardRect.top,scrollWidth:node.scrollWidth,clientWidth:node.clientWidth};});
  });
  for(const item of fitCheck){
    if(item.left < -1 || item.right > (await page.locator("#editor-preview-card").evaluate(el=>el.clientWidth))+1) throw new Error("Invitation text exceeds card width: "+JSON.stringify(item));
    if(item.scrollWidth > item.clientWidth+2) throw new Error("Invitation text is horizontally clipped: "+JSON.stringify(item));
  }
  const fieldsets = await form.locator("fieldset.text-block-editor").count();
  if (fieldsets !== 6) throw new Error("Expected six fixed text blocks, found " + fieldsets);
  console.log(JSON.stringify({passed:true,checks:["editor opens with isolated Supabase mock","autosave timer/status executes","undo restores prior value","redo restores edited value","six independent text colors render correctly","six text colors are autosaved","six fixed text-block editors remain"],fieldsets,undoValue,redoValue,saveStatus:await page.locator("#design-save-status").textContent()}));
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
