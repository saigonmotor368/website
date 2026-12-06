import { temporaryStaffSession } from './lib/temporary-staff-session.mjs';
// Start the local app on port 3100, then run: node --env-file=.env.local scripts/verify-management-mobile.mjs
// Optional isolated test dependency: npm install --prefix tmp/mobile-qa --no-save --package-lock=false playwright
// All APIs are mocked. The test must never write customer/business records.
const { chromium } = await import('playwright').catch(() => import('../tmp/mobile-qa/node_modules/playwright/index.mjs'));
import fs from 'node:fs';
import assert from 'node:assert/strict';
const out='output/management-mobile-20261206';fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.SGM_CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
let uiStaff;
try {
const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true,acceptDownloads:true});
// A genuine temporary staff session passes the server guard; client data APIs are mocked.
// The disposable test user/profile is removed after this local UI test.
uiStaff=await temporaryStaffSession();const token=uiStaff.token;
await context.addCookies([{name:'sgm_staff_access',value:token,domain:'localhost',path:'/'}]);
const services=[
 {id:'mb',code:'MB',name:'Sang tên xe máy',group_name:'Nhóm 1: Sang tên',vehicle_type:'motorbike',suggested_price:1500000},
 {id:'car',code:'CAR',name:'Sang tên ô tô',group_name:'Nhóm 1: Sang tên',vehicle_type:'car',suggested_price:4500000},
 {id:'all',code:'CHECK',name:'Tra cứu thông tin xe',group_name:'Nhóm 2: Kiểm tra',vehicle_type:'all',suggested_price:200000},
 {id:'zero',code:'ZERO',name:'Dịch vụ cần xác nhận giá',group_name:'Nhóm 3: Khác',vehicle_type:'all',suggested_price:0},
];
const customer={id:'customer',name:'Khách kiểm thử giao diện có tên dài',phone:'0900000000',type:'individual'};
const caseData={id:'case',case_number:'HS-QA-001',status:'processing',customer,vehicles:[{id:'vehicle',license_plate:'59A1-00000',vehicle_count:1}],items:[{id:'item',service_name:'Sang tên xe máy',quoted_price:1500000,adjusted_price:1500000,quantity:1,final_price:1500000}],documents:[{id:'doc',document_name:'Giấy đăng ký xe',status:'required'}],costs:[],audit_logs:[],estimated_amount:1500000,final_amount:1500000,is_locked:false,received_at:'2026-12-06T02:00:00Z'};
const invoice={id:'invoice',invoice_number:'PT-QA-001',case_number:'HS-QA-001',status:'issued',customer,total_amount:1500000,paid_amount:500000,balance:1000000,subtotal_amount:1500000,vat_amount:0,vat_rate:0,items:[{id:'item',item_name:'Sang tên xe máy',unit_price:1500000,quantity:1,total_price:1500000}],payments:[],created_at:'2026-12-06T02:00:00Z',issued_at:'2026-12-06T02:00:00Z'};
let mutations=0;let catalogStatus=200;let stress=false;const stressServices=Array.from({length:24},(_,i)=>({...services[0],id:`stress-${i}`,name:`Dịch vụ kiểm thử ${i+1}: tư vấn và kiểm tra hồ sơ phương tiện theo yêu cầu chi tiết của khách hàng`,suggested_price:100000+i*10000}));
await context.route('**/api/**',async route=>{
 const request=route.request();if(request.method()!=='GET'){mutations++;return route.fulfill({status:500,json:{error:'UI QA must not mutate data'}});}
 const p=new URL(request.url()).pathname;
 if(p==='/api/auth/me') return route.fulfill({json:{user:{email:'qa@example.test'},profile:{role:'owner',full_name:'Nhân sự kiểm thử'}}});
 if(p==='/api/internal/service-catalog')return route.fulfill({status:catalogStatus,json:catalogStatus===200?{services:stress?stressServices:services,templates:{},canManage:true}:{error:'Lỗi thử nghiệm'}});
 if(p==='/api/internal/dashboard')return route.fulfill({json:{metrics:{totalQuotes:8,activeCases:4,completedCases:2,issuedRevenue:18000000,collectedMoney:12000000,pendingDebt:6000000,approvedCosts:3000000,netProfit:15000000},recentQuotes:[],recentCases:[]}});
 if(p==='/api/internal/reports')return route.fulfill({json:{metrics:{issuedRevenue:0,collectedMoney:0,pendingDebt:0,approvedCosts:0,netProfit:0},profitAllocations:[],costs:[]}});
 if(p==='/api/internal/leads')return route.fulfill({json:{leads:[],staff:[],events:[]}});
 if(p==='/api/internal/system-status')return route.fulfill({json:{supabase:{status:'connected',label:'Đã kết nối'},gemini:{status:'configured',label:'Đã cấu hình'},resend:{status:'configured',label:'Đã cấu hình'},serverTime:'2026-12-06T02:00:00Z',ownerName:'SGM'}});
 if(p==='/api/internal/cases')return route.fulfill({json:[caseData]});
 if(p==='/api/internal/cases/case')return route.fulfill({json:caseData});
 if(p==='/api/internal/invoices')return route.fulfill({json:[invoice]});
 if(p==='/api/internal/invoices/invoice')return route.fulfill({json:invoice});
 if(p==='/api/internal/customers')return route.fulfill({json:[customer]});
 if(p==='/api/internal/quotes')return route.fulfill({json:[{id:'quote',quote_number:'BG-QA-001',status:'issued',customer_name:customer.name,customer_phone:customer.phone,total_amount:1500000,services_count:1,created_at:'2026-12-06T02:00:00Z'}]});
 return route.fulfill({json:[]});
});
const page=await context.newPage();const errors=[];page.on('pageerror',err=>errors.push(err.message));
await page.goto('http://localhost:3100/quanly/quick-quote');await page.getByRole('button',{name:/Sang tên xe máy/}).waitFor();
assert.equal(await page.getByRole('button',{name:/Sang tên ô tô/}).count(),0);
await page.getByRole('button',{name:/Sang tên xe máy/}).click();
await page.getByRole('button',{name:/Tra cứu thông tin xe/}).click();
await page.getByRole('spinbutton',{name:'Số lượng Sang tên xe máy'}).fill('2');
assert.match(await page.locator('.ql-total').innerText(),/3\.200\.000/);
await page.getByRole('combobox',{name:'Thuế GTGT'}).selectOption('8');
assert.match(await page.locator('.ql-total').innerText(),/3\.456\.000/);
await page.getByRole('button',{name:/Xe hơi \/ Ô tô/}).click();
assert.equal(await page.locator('.ql-remove').count(),0);
await page.getByRole('button',{name:/Sang tên ô tô/}).click();
assert.match(await page.locator('.ql-total').innerText(),/4\.860\.000/);
await page.getByRole('button',{name:'Xe máy Dịch vụ cho xe máy',exact:true}).click();
assert.match(await page.locator('.ql-total').innerText(),/3\.456\.000/);
await page.getByRole('spinbutton',{name:'Đơn giá Sang tên xe máy'}).fill('0');
assert.equal(await page.getByRole('button',{name:/Xuất báo giá PDF/}).isDisabled(),true);
await page.getByRole('spinbutton',{name:'Đơn giá Sang tên xe máy'}).fill('1500000');
await page.getByRole('searchbox',{name:'Tìm dịch vụ'}).fill('sang ten');assert.equal(await page.locator('.ql-service-option').count(),1);
await page.getByRole('searchbox',{name:'Tìm dịch vụ'}).fill('');
await page.getByRole('searchbox',{name:'Tìm dịch vụ'}).blur();await page.screenshot({path:`${out}/quick-quote-mobile.png`,fullPage:true});await page.screenshot({path:`${out}/quick-quote-phone.png`});
for(const format of ['pdf','jpg']){
 const downloadPromise=page.waitForEvent('download',{timeout:90000});
 await page.getByRole('button',{name:format==='pdf'?/Xuất báo giá PDF/:/Lưu ảnh gửi Zalo/}).click();
 const download=await downloadPromise;assert.match(download.suggestedFilename(),/Khach_vang_lai_Xe_may/);
 await download.saveAs(`${out}/quick-quote.${format}`);
 await page.getByText('Đã tạo file',{exact:false}).waitFor();
}
// Check the no-price case and switching without accidental mixed-vehicle quotes.
await page.locator('.ql-service-option').filter({hasText:'Dịch vụ cần xác nhận giá'}).click();assert.equal(await page.getByRole('button',{name:/Xuất báo giá PDF/}).isDisabled(),true);
await page.locator('.ql-service-option').filter({hasText:'Dịch vụ cần xác nhận giá'}).click();
// Overflow checks cover all main management screens on common phone/tablet/desktop widths.
const routes=['','/quick-quote','/quotes','/quotes/create','/services','/customers','/cases','/cases/create','/cases/case','/invoices','/invoices/create','/invoices/invoice','/costs','/leads','/settings'];
const report=[];
for(const width of [360,390,768,1440]){
 await page.setViewportSize({width,height:width<500?844:1000});
 for(const route of routes){
  await page.goto(`http://localhost:3100/quanly${route}`);await page.locator('.quanly-shell').waitFor();await page.waitForTimeout(400);
  const layout=await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,darkInputs:[...document.querySelectorAll('input,select,textarea')].filter(el=>{const c=getComputedStyle(el).backgroundColor.match(/\d+/g);return c&&c.length>=3&&!(c.length===4&&Number(c[3])===0)&&Math.max(...c.slice(0,3).map(Number))<80;}).length}));
  report.push({route:route||'/',...layout});assert.ok(layout.scroll<=width+1,`overflow ${route} ${width}: ${layout.scroll}`);assert.equal(layout.darkInputs,0,`dark inputs ${route} ${width}`);
  if(width===390&&['','/services','/quotes/create','/cases'].includes(route))await page.screenshot({path:`${out}/${route.replaceAll('/','-')||'dashboard'}-mobile.png`,fullPage:true});
  if(width===1440&&['','/quick-quote'].includes(route))await page.screenshot({path:`${out}/${route.replaceAll('/','-')||'dashboard'}-desktop.png`,fullPage:true});
 }
}
await page.setViewportSize({width:390,height:844});await page.goto('http://localhost:3100/quanly');await page.getByRole('button',{name:'Mở menu điều hướng'}).click();await page.waitForTimeout(300);assert.equal(await page.locator('.quanly-sidebar').evaluate(el=>Math.round(el.getBoundingClientRect().left)),0);await page.keyboard.press('Escape');await page.waitForTimeout(300);assert.ok(await page.locator('.quanly-sidebar').evaluate(el=>el.getBoundingClientRect().right<=1));
catalogStatus=401;await page.goto('http://localhost:3100/quanly/quick-quote');await page.locator('.quick-quote-page [role=alert]').waitFor();assert.match(await page.locator('.quick-quote-page [role=alert]').innerText(),/đăng nhập/);catalogStatus=200;await page.getByRole('button',{name:'Thử lại'}).click();await page.getByRole('button',{name:/Sang tên xe máy/}).waitFor();
stress=true;await page.reload();await page.locator('.ql-service-option').first().waitFor();for(const option of await page.locator('.ql-service-option').all())await option.click();
await page.getByRole('textbox',{name:'Ghi chú cho khách (nếu có)'}).fill('Ghi chú kiểm thử báo giá nhiều dịch vụ. '.repeat(20));
const longDownload=page.waitForEvent('download',{timeout:90000});await page.getByRole('button',{name:/Xuất báo giá PDF/}).click();await(await longDownload).saveAs(`${out}/quick-quote-multipage.pdf`);await page.getByText('Đã tạo file',{exact:false}).waitFor();
assert.equal(mutations,0);assert.deepEqual(errors,[]);
fs.writeFileSync(`${out}/ui-qa.json`,JSON.stringify({report,mutations,pageErrors:errors,checks:['vehicle filtering','independent baskets','quantity','VAT','zero-price validation','accent-insensitive search','PDF download','JPG download','60 responsive screens','sidebar Escape','expired session and retry']},null,2));
console.log('PASS:',report.length,'responsive screens; quick quote interactions; PDF/JPG downloads; no API writes; no page errors');
} finally { await browser.close(); await uiStaff?.cleanup(); }
