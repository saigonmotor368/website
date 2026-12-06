// Uses mocked business APIs and a genuine temporary server session. Does not write business data.
import assert from 'node:assert/strict';import fs from 'node:fs';
import {temporaryStaffSession} from './lib/temporary-staff-session.mjs';
const {chromium}=await import('playwright').catch(()=>import('../tmp/mobile-qa/node_modules/playwright/index.mjs'));
const base=process.env.SGM_FEATURE_TEST_BASE||'http://localhost:3100';
if(!['http://localhost:3100','https://quanly.saigonmotor.vn'].includes(base))throw Error('Unexpected origin');
const fixture=await temporaryStaffSession();const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
try{
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});await context.addCookies([{name:'sgm_staff_access',value:fixture.token,domain:new URL(base).hostname,path:'/'}]);
 let canManage=true,failSave=false,posts=0;const ranges=[];const services=[];
 await context.route('**/api/**',async route=>{const req=route.request(),url=new URL(req.url()),path=url.pathname;
  if(path==='/api/auth/me')return route.fulfill({json:{authenticated:true,user:{email:'qa@example.invalid'},profile:{role:'owner',fullName:'QA'}}});
  if(path==='/api/internal/service-catalog'){
   if(req.method()==='POST'){posts++;const data=req.postDataJSON();await new Promise(r=>setTimeout(r,120));if(failSave)return route.fulfill({status:503,json:{error:'Lỗi thử nghiệm, vui lòng thử lại.'}});const service={...data,id:'custom-'+services.length,code:'CUSTOM_QA',group_name:'Dịch vụ bổ sung'};services.push(service);return route.fulfill({status:201,json:{service}});}
   return route.fulfill({json:{services,canManage}});
  }
  if(path==='/api/internal/dashboard'||path==='/api/internal/reports'){
   ranges.push({path,query:url.search});return route.fulfill({json:{metrics:{totalQuotes:3,activeCases:2,completedCases:1,issuedRevenue:1000000,collectedMoney:200000,approvedCosts:100000,netProfit:900000,pendingDebt:800000},recentQuotes:[],recentCases:[],profitAllocations:[],costs:[]}});
  }
  return route.fulfill({json:[]});
 });
 const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));fs.mkdirSync('output/report-library-20261206',{recursive:true});
 for(const path of ['/quanly','/quanly/costs']){
  await page.goto(base+path);if(path==='/quanly')await page.getByLabel('Chọn thời gian báo cáo',{exact:true}).click();await page.getByRole('region',{name:'Lọc thời gian báo cáo'}).waitFor();
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'}).format(new Date());assert.equal(await page.getByLabel('Từ ngày',{exact:true}).inputValue(),today.slice(0,7)+'-01');
  await page.getByRole('button',{name:'Tháng trước',exact:true}).click();await page.waitForTimeout(300);assert.equal(await page.getByRole('button',{name:'Tháng trước',exact:true}).getAttribute('aria-pressed'),'true');
  await page.getByLabel('Từ ngày',{exact:true}).fill('2026-10-05');await page.getByLabel('Đến ngày',{exact:true}).fill('2026-10-18');await page.getByRole('button',{name:'Áp dụng',exact:true}).click();await page.waitForTimeout(300);assert.match(ranges.at(-1).query,/start=2026-10-05&end=2026-10-18/);
  for(const width of [320,390,768,1440]){await page.setViewportSize({width,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);}
  await page.setViewportSize({width:390,height:844});await page.screenshot({path:'output/report-library-20261206/'+(path==='/quanly'?'dashboard':'costs')+'.png',fullPage:true});
 }
 await page.goto(base+'/quanly/quick-quote');await page.getByRole('button',{name:'＋ Thêm dịch vụ ngoài mẫu',exact:true}).click();
 await page.getByLabel('Tên dịch vụ',{exact:true}).fill('Dịch vụ mới kiểm thử');await page.getByLabel('Đơn giá mẫu (₫)',{exact:true}).fill('456000');
 failSave=true;await page.getByRole('button',{name:'Lưu & chọn dịch vụ'}).click();await page.getByRole('alert').filter({hasText:'Lỗi thử nghiệm'}).waitFor();assert.equal(await page.getByLabel('Tên dịch vụ',{exact:true}).inputValue(),'Dịch vụ mới kiểm thử');assert.equal(await page.locator('.ql-remove').count(),0);
 failSave=false;await page.getByRole('button',{name:'Lưu & chọn dịch vụ'}).dblclick();await page.getByRole('status').filter({hasText:'Đã lưu vào thư viện'}).waitFor();assert.equal(posts,2);assert.equal(services.length,1);assert.match(await page.locator('.ql-total').innerText(),/456\.000/);
 await page.reload();await page.getByRole('button',{name:/Dịch vụ mới kiểm thử/}).waitFor();await page.getByRole('button',{name:/Xe hơi \/ Ô tô/}).click();assert.equal(await page.getByRole('button',{name:/Dịch vụ mới kiểm thử/}).count(),0);
 await page.getByRole('button',{name:'＋ Thêm dịch vụ ngoài mẫu',exact:true}).click();await page.getByLabel('Tên dịch vụ',{exact:true}).fill('Dịch vụ ô tô mới');await page.getByLabel('Đơn giá mẫu (₫)',{exact:true}).fill('789000');
 for(const width of [320,390,768,1440]){await page.setViewportSize({width,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);}
 await page.setViewportSize({width:390,height:844});await page.screenshot({path:'output/report-library-20261206/add-service.png',fullPage:true});
 await page.getByRole('button',{name:'Lưu & chọn dịch vụ'}).click();await page.getByRole('status').filter({hasText:'Đã lưu vào thư viện'}).waitFor();assert.equal(services[1].vehicle_type,'car');assert.equal(services[1].suggested_price,789000);
 canManage=false;await page.reload();await page.locator('.ql-service-option').first().waitFor();assert.equal(await page.getByRole('button',{name:'＋ Thêm dịch vụ ngoài mẫu',exact:true}).count(),0);
 assert.deepEqual(errors,[]);console.log('PASS: month defaults, presets, custom requests, 12 responsive layouts; add service failure/retry/double click, selection, reload, vehicle isolation and owner-only UI');
}finally{await browser.close();await fixture.cleanup();}
