import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { temporaryStaffSession } from "./lib/temporary-staff-session.mjs";
const { chromium } = await import("playwright").catch(() => import("../tmp/mobile-qa/node_modules/playwright/index.mjs"));
const base = process.env.SGM_FEATURE_TEST_BASE || "http://localhost:3100";
assert.ok(["http://localhost:3100", "https://quanly.saigonmotor.vn"].includes(base));
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
const id = randomUUID(), cid = randomUUID(), number = "QA-" + id.slice(0,8);
const issued = "2000-01-01T00:00:00Z";
const customer = {name:number, phone:"", zalo_name:number, type:"individual"};
const fixture = await temporaryStaffSession();
const query = async promise => {
  const {error,data} = await promise;
  if(error) throw error;
  return data;
};
let browser;
try {
  await query(db.from("customers").insert({...customer,id:cid,created_by:fixture.userId}));
  await query(db.from("quotes").insert({id,customer_id:cid,quote_number:number,issued_at:issued,created_at:issued,
    updated_at:issued,status:"issued",customer_snapshot:customer,total_amount:100000,
    data:{services:[{id:randomUUID(),name:"QA",price:100000,quantity:1}]}}));
  browser = await chromium.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe"});
  const context = await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  await context.addCookies([{name:"sgm_staff_access",value:fixture.token,domain:new URL(base).hostname,path:"/"}]);
  const page = await context.newPage();
  page.on("dialog", async d=>{console.log(d.message());await d.accept()});
  page.on("pageerror", e=>console.log(e.message));
  const endpoint = base+"/api/internal/quotes/"+id;
  let puts=0,downloads=0;
  page.on("request",r=>{if(r.url()===endpoint && r.method()==="PUT") puts++});
  page.on("download",()=>downloads++);
  await page.goto(base+"/quanly/quotes/create?edit="+id,{timeout:90000});
  const price = page.locator('input[step="50000"]:visible').first();
  const pdf = page.getByRole("button",{name:"Lưu & tải PDF"}).last();
  await pdf.waitFor();
  await price.fill("350000");
  await page.locator("textarea:visible").last().fill("QA updated");
  const [file] = await Promise.all([page.waitForEvent("download"),pdf.click()]);
  assert.ok(file.suggestedFilename().endsWith(".pdf"));
  assert.equal(await file.failure(),null);
  await page.reload();
  await pdf.waitFor();
  assert.equal(await price.inputValue(),"350000");
  assert.equal(await page.locator("textarea:visible").last().inputValue(),"QA updated");
  const row = await query(db.from("quotes").select("issued_at,total_amount,quote_number,status").eq("id",id).single());
  assert.equal(Date.parse(row.issued_at),Date.parse(issued));
  assert.equal(row.quote_number,number);
  assert.equal(row.status,"issued");
  assert.equal(Number(row.total_amount),350000);
  await Promise.all([page.waitForEvent("download"),pdf.click()]);
  assert.equal(puts,1);
  await query(db.from("quotes").update({updated_at:new Date().toISOString(),notes:"newer"}).eq("id",id));
  await price.fill("500000");
  const [response] = await Promise.all([page.waitForResponse(r=>r.url()===endpoint && r.request().method()==="PUT"),pdf.click()]);
  assert.equal(response.status(),409);
  await pdf.waitFor();
  assert.equal(downloads,2);
  console.log("PASS PDF, persisted price and notes, original issue date, no duplicate writes, stale edit blocked");
} finally {
  await browser?.close();
  try {
    for(const [table,key] of [["quote_items","quote_id"],["quote_documents","quote_id"],["audit_logs","entity_id"],["quotes","id"]])
      await query(db.from(table).delete().eq(key,id));
    await query(db.from("customers").delete().eq("id",cid));
  } finally {await fixture.cleanup()}
  console.log("CLEANUP complete");
}
