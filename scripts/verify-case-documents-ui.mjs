// Business APIs and signed uploads mocked; only the temporary staff Auth session is real.
import assert from 'node:assert/strict';import fs from 'node:fs';import {randomUUID} from 'node:crypto';import {temporaryStaffSession} from './lib/temporary-staff-session.mjs';
const {chromium}=await import('playwright').catch(()=>import('../tmp/mobile-qa/node_modules/playwright/index.mjs'));const base=process.env.SGM_FEATURE_TEST_BASE||'http://localhost:3100';if(!['http://localhost:3100','https://quanly.saigonmotor.vn'].includes(base))throw Error('Unexpected test origin');
const fixture=await temporaryStaffSession();const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
try{
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});await context.addCookies([{name:'sgm_staff_access',value:fixture.token,domain:new URL(base).hostname,path:'/'}]);const id=randomUUID();let creates=0,puts=0,completeFail=true,locked=false,canDelete=true;const files=new Map();
 const caseData=()=>({id,case_number:'HS-QA-001',status:'new',customer:{id:'qa',name:'Khách kiểm thử',phone:'0900000000',type:'individual'},vehicles:[],items:[],documents:[],costs:[],audit_logs:[],estimated_amount:0,final_amount:0,is_locked:locked,received_at:'2026-12-06T00:00:00Z'});
 await context.route('**/mock-storage/**',async route=>{assert.equal(route.request().method(),'PUT');puts++;await route.fulfill({status:200,body:'ok'});});
 await context.route('**/api/**',async route=>{const req=route.request(),url=new URL(req.url()),p=url.pathname;
  if(p==='/api/auth/me')return route.fulfill({json:{authenticated:true,user:{email:'qa@example.invalid'},profile:{role:'owner',fullName:'QA'}}});
  if(p==='/api/internal/service-catalog')return route.fulfill({json:{services:[]}});
  if(p==='/api/internal/cases'&&req.method()==='POST'){creates++;return route.fulfill({status:201,json:{id}});}
  if(p===`/api/internal/cases/${id}`)return route.fulfill({json:caseData()});
  if(p===`/api/internal/cases/${id}/files`){
   if(req.method()==='GET')return route.fulfill({json:{canDelete,files:[...files.values()].filter(x=>x.ready).map(x=>({id:x.fileId,name:x.name,type:'application/pdf',size:x.size,createdAt:'2026-12-06T00:00:00Z',uploadedBy:'QA'}))}});
   if(req.method()==='DELETE'){files.delete(url.searchParams.get('fileId'));return route.fulfill({json:{ok:true}});}
   const body=req.postDataJSON();if(body.action==='prepare'){const found=files.get(body.fileId);if(found?.ready)return route.fulfill({json:{existing:true}});files.set(body.fileId,{...body,ready:false});return route.fulfill({json:{signedUrl:base+'/mock-storage/'+body.fileId,type:'application/pdf'}});}
   if(body.action==='complete'){const file=files.get(body.fileId);if(completeFail&&file.name.includes('CCCD'))return route.fulfill({status:503,json:{error:'Lỗi thử nghiệm; giữ file để thử lại.'}});file.ready=true;return route.fulfill({json:{ok:true}});}
  }
  return route.fulfill({json:[]});
 });
 const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',dialog=>dialog.accept());fs.mkdirSync('output/case-documents-20261206',{recursive:true});
 await page.goto(base+'/quanly/cases/create');await page.getByRole('region',{name:'Chứng từ tiếp nhận',exact:true}).waitFor();
 await page.getByPlaceholder('Ví dụ: Nguyễn Văn Tuấn').fill('Khách kiểm thử');await page.getByPlaceholder('0908xxxxxx').fill('0900000000');await page.getByRole('button',{name:'+ Thêm dịch vụ tùy biến khác',exact:true}).click();
 const pdf=Buffer.from('%PDF-1.4\n%%EOF');await page.getByLabel('Chọn chứng từ tiếp nhận',{exact:true}).setInputFiles([{name:'CCCD.pdf',mimeType:'application/pdf',buffer:pdf},{name:'Giấy ủy quyền tên dài kiểm tra bố cục điện thoại.pdf',mimeType:'application/pdf',buffer:pdf}]);
 for(const width of [320,390,768,1440]){await page.setViewportSize({width,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,`create overflow ${width}`);}
 await page.setViewportSize({width:390,height:844});await page.getByRole('region',{name:'Chứng từ tiếp nhận',exact:true}).screenshot({path:'output/case-documents-20261206/queue-mobile.png'});
 await page.getByRole('button',{name:'✓ Xác nhận tiếp nhận',exact:true}).click();await page.getByRole('heading',{name:'Hồ sơ đã được tiếp nhận',exact:true}).waitFor();await page.getByText('Lỗi thử nghiệm; giữ file để thử lại.',{exact:true}).waitFor();assert.equal(creates,1);assert.equal(puts,2);assert.match(page.url(),/received=/);
 completeFail=false;await page.getByRole('button',{name:'Lưu / thử lại chứng từ',exact:true}).click();await page.waitForURL(`**/quanly/cases/${id}`);await page.getByRole('region',{name:'Tài liệu hồ sơ đã lưu',exact:true}).getByRole('heading',{name:'CCCD.pdf',exact:true}).waitFor();assert.equal(creates,1);assert.equal(puts,2,'retry must finalize previously uploaded file without uploading again');
 await page.reload();await page.getByRole('heading',{name:'CCCD.pdf',exact:true}).waitFor();const saved=page.getByRole('region',{name:'Tài liệu hồ sơ đã lưu',exact:true});assert.equal(await saved.getByRole('link',{name:'Mở tài liệu ↗',exact:true}).count(),2);
 await page.getByLabel('Chọn chứng từ tiếp nhận',{exact:true}).setInputFiles({name:'bad.html',mimeType:'text/html',buffer:Buffer.from('bad')});await page.getByRole('alert').filter({hasText:'Chỉ nhận ảnh'}).waitFor();
 await page.getByLabel('Chọn chứng từ tiếp nhận',{exact:true}).setInputFiles({name:'Bổ sung.pdf',mimeType:'application/pdf',buffer:pdf});await page.getByRole('textbox',{name:'Tên chứng từ Bổ sung.pdf',exact:true}).fill('Bổ sung');await page.getByRole('button',{name:'Lưu / thử lại chứng từ đã chọn',exact:true}).click();await saved.getByRole('heading',{name:'Bổ sung.pdf',exact:true}).waitFor();assert.equal(puts,3);
 for(const width of [320,390,768,1440]){await page.setViewportSize({width,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,`detail overflow ${width}`);}
 await page.setViewportSize({width:390,height:844});await saved.screenshot({path:'output/case-documents-20261206/saved-mobile.png'});
 locked=true;await page.reload();await saved.getByRole('heading',{name:'CCCD.pdf',exact:true}).waitFor();assert.equal(await page.getByLabel('Chọn chứng từ tiếp nhận',{exact:true}).count(),0);assert.equal(await saved.getByRole('button',{name:'Gỡ',exact:true}).count(),0);
 locked=false;canDelete=false;await page.reload();await saved.getByRole('heading',{name:'CCCD.pdf',exact:true}).waitFor();assert.equal(await saved.getByRole('button',{name:'Gỡ',exact:true}).count(),0);
 canDelete=true;await page.reload();await saved.getByRole('button',{name:'Gỡ',exact:true}).first().click();await page.waitForTimeout(250);assert.equal([...files.values()].filter(x=>x.ready).length,2);await page.goto(base+'/quanly/cases/create?received='+id);await page.getByRole('heading',{name:'Hồ sơ đã được tiếp nhận',exact:true}).waitFor();assert.equal(creates,1);assert.deepEqual(errors,[]);
 console.log('PASS: intake queue, 8 responsive screens, partial failure/retry without duplicate case or upload, persisted list/reload, supplementary receipt, invalid type, locked/owner controls and removal; business writes mocked');
}finally{await browser.close();await fixture.cleanup();}
