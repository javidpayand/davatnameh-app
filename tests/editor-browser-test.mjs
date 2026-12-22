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
      if(this.action==="upsert" && this.table==="invitation_designs"){
        const existing=rows.invitation_designs.find(row=>row.invitation_id===this.payload.invitation_id);
        if(existing)Object.assign(existing,this.payload);
        else rows.invitation_designs.push(this.payload);
      }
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

// Orientation assertions run before the long-content layout regression checks.
const browser = await chromium.launch({headless:true,args:["--no-sandbox"]});
try {
  const page = await browser.newPage({viewport:{width:1365,height:900}});
  await page.addInitScript(() => { navigator.serviceWorker?.register && (navigator.serviceWorker.register = async () => ({})); });
  await page.route("https://esm.sh/@supabase/supabase-js@2", route => route.fulfill({status:200,contentType:"text/javascript",body:mockModule}));
  await page.route("https://dhnnaycfkkpixenklscj.supabase.co/**", route => route.abort());
  await page.route("https://fonts.googleapis.com/**", route => route.abort());
  await page.goto("http://127.0.0.1:4173/",{waitUntil:"domcontentloaded"});
  await page.waitForFunction(() => document.querySelector("#app-tabs") && !document.querySelector("#app-tabs").classList.contains("hidden"),{timeout:15000}).catch(()=>{});
  if(!(await page.locator(".dashboard-dropdown").evaluate(el=>el.open))) await page.locator(".dashboard-dropdown > summary").click();
  await page.locator("#invitation-list .invitation-item").waitFor({state:"visible",timeout:10000});
  await page.getByRole("button",{name:"ویرایش طراحی"}).click();
  await page.locator("#design-editor").waitFor({state:"visible"});
  await page.waitForFunction(() => document.querySelector("#design-editor")?.dataset.designLoading === "false", null, {timeout:10000});
  const advancedDesign = page.locator(".advanced-design-details");
  if (!(await advancedDesign.evaluate(node => node.open))) await advancedDesign.locator("summary").click();
  const backgroundUrlField = page.locator('#design-form input[name="background_image"]');
  if (await backgroundUrlField.count() !== 1 || await backgroundUrlField.isVisible()) throw new Error("Manual background URL entry should be removed from the design screen.");
  if (await page.locator("#background-image-file").count() !== 1 || !(await page.locator(".background-upload-box > label").isVisible())) throw new Error("The background image upload control and its visible label must remain available.");
  await page.locator("#background-image-file").setInputFiles({name:"sample.png",mimeType:"image/png",buffer:Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/pZ8AAAAASUVORK5CYII=","base64")});
  await page.waitForFunction(()=>getComputedStyle(document.querySelector("#editor-preview-card")).backgroundImage.includes("blob:"),null,{timeout:3000});
  await page.locator("#remove-background-image").click();

  if (await page.locator("#template-select, #template-gallery, #draft-background-gallery, #background-preset-gallery, .theme-picker").count()) throw new Error("Template, theme preset, and preset-background selectors must be removed.");
  if (await page.locator("#delete-expired-invitations").count()) throw new Error("Expired-invitation bulk deletion control should be removed.");
  if (await page.locator(".dashboard-dropdown").count()!==1) throw new Error("Invitation summary should be a collapsible dashboard section.");
  if (await page.locator("#admin-user-select").count()!==1) throw new Error("Admin user management should use a user dropdown.");
  if (await page.locator('#design-form label:has-text("قلم پیش‌فرض متن"), #design-form label:has-text("تراز پیش‌فرض متن"), #design-form label:has-text("رنگ تأکیدی"), #design-form label:has-text("رنگ پس‌زمینه")').count()) throw new Error("Removed advanced design settings are still visible.");
  if (await page.locator(".background-upload-box").innerText().then(text=>!text.includes("JPG، PNG"))) throw new Error("Background upload instructions are missing.");
  const form = page.locator("#design-form");
  const orientationControl=form.locator('select[name="orientation"]');
  await orientationControl.selectOption("landscape");
  await page.waitForFunction(()=>{
    const card=document.querySelector("#editor-preview-card"),r=card.getBoundingClientRect();
    return card.dataset.orientation==="landscape" && r.width>r.height;
  },null,{timeout:3000});
  await orientationControl.selectOption("portrait");
  await page.waitForFunction(()=>{
    const card=document.querySelector("#editor-preview-card"),r=card.getBoundingClientRect();
    return card.dataset.orientation==="portrait" && r.height>r.width;
  },null,{timeout:3000});
  const editor = page.locator("#rich-text-editor");
  if (!(await editor.isVisible())) throw new Error("Unified rich-text editor is not visible.");
  const initialMigratedText = await editor.innerText();
  if (!initialMigratedText.includes("متن اولیه") || !initialMigratedText.includes("متن اصلی آزمایشی")) throw new Error("Legacy invitation text was not migrated into the unified editor.");
  await editor.fill("متن ویرایش‌شده برای آزمون\nخط دوم");

  // Switch to the owner card immediately, before the 900ms autosave debounce.
  await page.locator('.app-tab[data-tab="card"]').click();
  await page.locator("#card-view-card .rich-text-content").waitFor({state:"visible",timeout:5000});
  const immediatePreviewText=await page.locator("#card-view-card .rich-text-content").innerText();
  if(!immediatePreviewText.includes("متن ویرایش‌شده برای آزمون")) throw new Error("Owner card preview displayed stale content after an immediate tab switch: "+immediatePreviewText);
  const previewWrite=await page.evaluate(()=>(window.__testWrites||[]).filter(write=>write.table==="invitation_designs"&&write.action==="upsert").at(-1)?.payload?.design_json);
  if(!previewWrite?.rich_text_html?.includes("متن ویرایش‌شده برای آزمون")) throw new Error("Pending editor changes were not flushed before opening the card preview.");
  await page.locator('.app-tab[data-tab="workspace"]').click();
  await editor.waitFor({state:"visible"});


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
  const undoValue = await editor.innerText();
  if (!undoValue.includes("متن اولیه")) throw new Error("Undo did not restore the previous rich text: " + undoValue);
  await page.locator("#redo-design").waitFor({state:"visible"});
  if (await page.locator("#redo-design").isDisabled()) throw new Error("Redo was not enabled immediately after Undo.");
  await page.waitForFunction(() => document.querySelector("#design-save-status")?.textContent !== "در حال ذخیره خودکار…", null, {timeout:10000});
  if (await page.locator("#redo-design").isDisabled()) throw new Error("Redo remained disabled after undo autosave.");
  await page.locator("#redo-design").click();
  const redoValue = await editor.innerText();
  if (!redoValue.includes("متن ویرایش‌شده برای آزمون")) throw new Error("Redo did not restore the edited rich text: " + redoValue);
  await page.waitForTimeout(100);
  await page.evaluate(() => {
    const root=document.querySelector("#rich-text-editor");
    const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
    while(walker.nextNode()){
      const node=walker.currentNode,index=node.nodeValue.indexOf("ویرایش‌شده");
      if(index>=0){const range=document.createRange();range.setStart(node,index);range.setEnd(node,index+"ویرایش‌شده".length);const selection=getSelection();selection.removeAllRanges();selection.addRange(range);return;}
    }
    throw new Error("Partial text for formatting test was not found.");
  });
  const initialWeight=await page.evaluate(()=>{
    const root=document.querySelector("#rich-text-editor"),walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
    while(walker.nextNode()){const node=walker.currentNode;if(node.nodeValue.includes("ویرایش‌شده"))return getComputedStyle(node.parentElement||root).fontWeight;}
    return "400";
  });
  await page.getByRole("button",{name:"ضخیم"}).click();
  let selectedStyle=await page.evaluate(()=>{
    const root=document.querySelector("#rich-text-editor"),walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
    while(walker.nextNode()){const node=walker.currentNode;if(node.nodeValue.includes("ویرایش‌شده"))return {text:"ویرایش‌شده",weight:getComputedStyle(node.parentElement||root).fontWeight};}
    return null;
  });
  const expectedToggle=Number(initialWeight)>=600?value=>Number(value)<600:value=>Number(value)>=600;
  if(!selectedStyle||!expectedToggle(selectedStyle.weight)) throw new Error("Bold did not toggle the selected text: "+JSON.stringify({initialWeight,selectedStyle,html:await editor.evaluate(el=>el.innerHTML)}));
  await page.getByRole("button",{name:"ضخیم"}).click();
  const restoredWeight=await page.evaluate(()=>{
    const root=document.querySelector("#rich-text-editor"),walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
    while(walker.nextNode()){const node=walker.currentNode;if(node.nodeValue.includes("ویرایش‌شده"))return getComputedStyle(node.parentElement||root).fontWeight;}
    return null;
  });
  if((Number(restoredWeight)>=600)!==(Number(initialWeight)>=600)) throw new Error("Bold toggle did not restore the original bold/non-bold state: "+JSON.stringify({initialWeight,restoredWeight}));
  await page.locator("#rich-text-color").fill("#c62828");
  await page.locator("#rich-text-font").selectOption("Georgia");
  await page.locator("#rich-text-size").selectOption("24");
  selectedStyle=await page.evaluate(()=>{
    const root=document.querySelector("#rich-text-editor"),walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
    while(walker.nextNode()){const node=walker.currentNode;if(node.nodeValue.includes("ویرایش‌شده")){const style=getComputedStyle(node.parentElement||root);return {text:"ویرایش‌شده",weight:style.fontWeight,color:style.color,fontFamily:style.fontFamily,fontSize:style.fontSize};}}
    return null;
  });
  if(!selectedStyle||selectedStyle.color!=="rgb(198, 40, 40)"||!selectedStyle.fontFamily.includes("Georgia")||selectedStyle.fontSize!=="24px"||(Number(selectedStyle.weight)>=600)!==(Number(initialWeight)>=600)) throw new Error("Partial selection formatting did not persist across toolbar controls: "+JSON.stringify(selectedStyle));
  // A selection crossing inline elements must remain exact after the toolbar steals focus.
  await editor.evaluate(el=>{
    el.innerHTML="ابتدا <strong>بخش میانی</strong> پایان";
    const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT),nodes=[];
    while(walker.nextNode())nodes.push(walker.currentNode);
    const range=document.createRange();
    range.setStart(nodes[0],2);
    range.setEnd(nodes[1],2);
    const selection=getSelection();selection.removeAllRanges();selection.addRange(range);
  });
  await page.waitForTimeout(40);
  await page.locator("#rich-text-color").fill("#1565c0");
  const multiNodeColor=await editor.evaluate(el=>{
    const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT),items=[];
    while(walker.nextNode())items.push({text:walker.currentNode.nodeValue,color:getComputedStyle(walker.currentNode.parentElement||el).color});
    return items;
  });
  if(!multiNodeColor.some(x=>x.text==="تدا "&&x.color==="rgb(21, 101, 192)")||!multiNodeColor.some(x=>x.text==="بخ"&&x.color==="rgb(21, 101, 192)")) throw new Error("Color was not applied to the exact cross-element selection: "+JSON.stringify(multiNodeColor));
  if(multiNodeColor.some(x=>(x.text==="ابت"||x.text==="ش میانی"||x.text===" پایان")&&x.color==="rgb(21, 101, 192)")) throw new Error("Cross-element formatting leaked into unselected text: "+JSON.stringify(multiNodeColor));
  const editorControlCounts=await page.evaluate(()=>Object.fromEntries(["rich-text-color","rich-text-size","rich-text-font","rich-text-editor"].map(id=>[id,document.querySelectorAll("#"+id).length])));
  if(Object.values(editorControlCounts).some(count=>count!==1)) throw new Error("Duplicate rich-text controls were found: "+JSON.stringify(editorControlCounts));

  const unaffectedText=await page.evaluate(()=>{
    const root=document.querySelector("#rich-text-editor");
    const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
    while(walker.nextNode()){const node=walker.currentNode;if(node.nodeValue.startsWith("متن "))return getComputedStyle(node.parentElement||root).color;}
    return "";
  });
  if(unaffectedText==="rgb(198, 40, 40)") throw new Error("Color formatting leaked to unselected text.");
  await page.waitForTimeout(1200);
  if (!(await editor.isVisible())) throw new Error("Unified rich-text editor is not visible.");
  const legacyFields = form.locator(".legacy-data-compat input[type=hidden]");
  if (await legacyFields.count() < 25) throw new Error("Legacy design data was not retained in the compact compatibility store.");
  if (await form.locator(".legacy-data-compat").isVisible()) throw new Error("Legacy compatibility data must not render as duplicate editor controls.");
  if (await form.locator(".text-block-editor").count()) throw new Error("Duplicate six-block editor fieldsets must be removed.");
  await editor.fill("متن نمونه برای قالب‌بندی\nخط دوم دعوت‌نامه");
  await editor.evaluate(el => {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const textNode = walker.nextNode();
    if (!textNode) throw new Error("No text node found for color formatting.");
    const range = document.createRange();
    range.setStart(textNode, 0);
    range.setEnd(textNode, Math.min(4, textNode.textContent.length));
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  });
  await page.locator("#rich-text-color").fill("#123456");
  await page.waitForFunction(() => /color:\s*rgb\(18, 52, 86\)|color:\s*#123456/i.test(document.querySelector("#rich-text-editor")?.innerHTML||""), null, {timeout:3000});
  await editor.evaluate(el => {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const textNode = walker.nextNode();
    if (!textNode) throw new Error("No selectable text node found for size formatting.");
    const range = document.createRange();
    range.setStart(textNode, 0);
    range.setEnd(textNode, Math.min(4, textNode.textContent.length));
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  });
  await page.locator("#rich-text-size").selectOption("24");
  await page.waitForFunction(() => /font-size:\s*24px/i.test(document.querySelector("#rich-text-editor")?.innerHTML||""), null, {timeout:3000});
  await page.locator('[data-rich-command="bold"]').click();
  await page.waitForTimeout(1200);
  const richWrite = await page.evaluate(() => (window.__testWrites || []).filter(write => write.table === "invitation_designs" && write.action === "upsert").at(-1)?.payload?.design_json);
  if (!richWrite?.rich_text_html || !richWrite.rich_text_html.includes("24px") || !richWrite.rich_text_html.includes("color:")) throw new Error("Rich-text formatting was not persisted in the design JSON: " + JSON.stringify(richWrite?.rich_text_html));
  await editor.fill("LongInvitationTextWithoutSpaces_".repeat(90));
  await page.waitForTimeout(250);
  const fitCheck = await page.locator("#editor-preview-card").evaluate(card => {
    const cardRect=card.getBoundingClientRect();
    const nodes=[...card.querySelectorAll(".invitation-element")];
    return nodes.map(node=>{const r=node.getBoundingClientRect();return {key:node.dataset.elementKey,left:r.left-cardRect.left,right:r.right-cardRect.left,top:r.top-cardRect.top,bottom:r.bottom-cardRect.top,scrollWidth:node.scrollWidth,clientWidth:node.clientWidth};});
  });
  const cardWidth = await page.locator("#editor-preview-card").evaluate(el=>el.clientWidth);
  for(const item of fitCheck){
    const cardHeight = await page.locator("#editor-preview-card").evaluate(el=>el.clientHeight);
    if(item.left < -1 || item.right > cardWidth+1 || item.top < -1 || item.bottom > cardHeight+1) throw new Error("Invitation text exceeds card bounds: "+JSON.stringify({...item,cardWidth,cardHeight}));
    if(item.scrollWidth > item.clientWidth+2) throw new Error("Invitation text is horizontally clipped: "+JSON.stringify(item));
  }

  // Drag the unified text block toward the lower-right edge and verify it remains inside the card.
  await page.locator("#toggle-position-mode").click();
  const dragStart = await page.locator('#editor-preview-card [data-element-key="rich_text"]').boundingBox();
  const cardBox = await page.locator("#editor-preview-card").boundingBox();
  if (!dragStart || !cardBox) throw new Error("Rich-text positioning target was not rendered.");
  await page.mouse.move(dragStart.x+dragStart.width/2,dragStart.y+Math.min(24,dragStart.height/2));
  await page.mouse.down();
  await page.mouse.move(cardBox.x+cardBox.width+120,cardBox.y+cardBox.height+120,{steps:6});
  await page.mouse.up();
  await page.waitForTimeout(1200);
  const draggedBounds = await page.locator('#editor-preview-card [data-element-key="rich_text"]').evaluate((node)=>{
    const card=node.closest(".public-card"),a=node.getBoundingClientRect(),b=card.getBoundingClientRect();
    return {left:a.left-b.left,right:a.right-b.left,top:a.top-b.top,bottom:a.bottom-b.top,cardWidth:card.clientWidth,cardHeight:card.clientHeight};
  });
  if(draggedBounds.left < -1 || draggedBounds.top < -1 || draggedBounds.right > draggedBounds.cardWidth+1 || draggedBounds.bottom > draggedBounds.cardHeight+1) throw new Error("Dragged rich text escaped the invitation card: "+JSON.stringify(draggedBounds));
  const positionWrite = await page.evaluate(() => (window.__testWrites || []).filter(write => write.table === "invitation_designs" && write.action === "upsert").at(-1)?.payload?.design_json);
  if(!positionWrite?.element_positions?.rich_text) throw new Error("Rich-text drag position was not persisted.");
  await page.locator("#toggle-position-mode").click();
  await page.setViewportSize({width:390,height:844});
  await page.waitForTimeout(150);
  const toolbarColumnCount=await page.locator(".rich-text-toolbar").evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(" ").length);
  if(toolbarColumnCount!==4) throw new Error("Mobile rich-text toolbar should have four columns; found "+toolbarColumnCount);
  const mobileLayout = await page.evaluate(() => {
    const form=document.querySelector("#design-form"),preview=document.querySelector("#editor-preview-wrap");
    const toolbar=document.querySelector(".rich-text-toolbar"),editor=document.querySelector("#rich-text-editor");
    const fr=form.getBoundingClientRect(),pr=preview.getBoundingClientRect(),tr=toolbar.getBoundingClientRect(),er=editor.getBoundingClientRect();
    return {viewport:innerWidth,documentWidth:document.documentElement.scrollWidth,formTop:fr.top,previewTop:pr.top,toolbarLeft:tr.left,toolbarRight:tr.right,editorLeft:er.left,editorRight:er.right,toolbarColumns:getComputedStyle(toolbar).gridTemplateColumns};
  });
  const mobileCardBounds = await page.locator('#editor-preview-card [data-element-key="rich_text"]').evaluate(node=>{
    const card=node.closest(".public-card"),a=node.getBoundingClientRect(),b=card.getBoundingClientRect();
    return {left:a.left-b.left,right:a.right-b.left,top:a.top-b.top,bottom:a.bottom-b.top,cardWidth:card.clientWidth,cardHeight:card.clientHeight};
  });
  if(mobileCardBounds.left < -1 || mobileCardBounds.right > mobileCardBounds.cardWidth+1 || mobileCardBounds.top < -1 || mobileCardBounds.bottom > mobileCardBounds.cardHeight+1) throw new Error("Rich text escapes card after mobile resize: "+JSON.stringify(mobileCardBounds));
  if(mobileLayout.documentWidth>mobileLayout.viewport+1) throw new Error("Editor page has horizontal overflow on mobile: "+JSON.stringify(mobileLayout));
  if(mobileLayout.formTop>mobileLayout.previewTop) throw new Error("Mobile editor controls should appear before the preview: "+JSON.stringify(mobileLayout));
  if(mobileLayout.toolbarLeft < -1 || mobileLayout.toolbarRight > mobileLayout.viewport+1 || mobileLayout.editorLeft < -1 || mobileLayout.editorRight > mobileLayout.viewport+1) throw new Error("Rich-text controls exceed mobile viewport: "+JSON.stringify(mobileLayout));

  const richBlocks = await form.locator(".legacy-text-fields fieldset.text-block-editor").count();
  console.log(JSON.stringify({passed:true,checks:["editor opens with isolated Supabase mock","legacy six-block copy migrates into one visible editor","legacy compatibility values remain stored without duplicate fieldsets","selected text color formatting works","selected text size formatting works","cross-element partial selection survives toolbar focus","unselected text remains unchanged","single instance of each editor control","manual background URL field is hidden","background image upload remains available","template, theme, and preset-background galleries are removed","rich text is autosaved","long text stays inside the card","portrait and landscape orientation switch updates actual card dimensions"],richBlocks,undoValue,redoValue,saveStatus:await page.locator("#design-save-status").textContent()}));
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}

// Unified rich-text editor migration and formatting regression coverage.
