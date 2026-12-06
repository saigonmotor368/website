// Run with a local app on port 3100. Authentication requests are mocked.
const {chromium}=await import('playwright').catch(()=>import('../tmp/mobile-qa/node_modules/playwright/index.mjs'));
import assert from 'node:assert/strict';
import fs from 'node:fs';
const out='output/login-layout-20261206';fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.SGM_CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
try{
 const page=await browser.newPage({viewport:{width:390,height:844}});const errors=[];page.on('pageerror',e=>errors.push(e.message));let signedIn=false;const calls=[];
 await page.route('**/api/auth/**',async route=>{
  const request=route.request();const path=new URL(request.url()).pathname;
  if(path==='/api/auth/me')return route.fulfill({status:signedIn?200:401,json:signedIn?{authenticated:true,user:{email:'qa@example.invalid'},profile:{role:'staff'}}:{authenticated:false}});
  if(path==='/api/auth/passkeys')return route.fulfill({json:{enabled:true}});
  calls.push({path,body:request.postDataJSON()});return route.fulfill({json:{ok:true,message:'Đã gửi yêu cầu kiểm thử.'}});
 });
 for(const width of [320,360,390,430,768,1440]){
  await page.setViewportSize({width,height:width<500?844:1000});
  for(const mode of ['login','forgot','reset']){
   await page.goto('http://localhost:3100/dang-nhap-noi-bo'+(mode==='login'?'':`?mode=${mode}`));
   await page.getByRole('heading',{level:1}).waitFor();if(mode==='login')await page.getByRole('button',{name:'Face ID / Vân tay'}).waitFor();await page.evaluate(async()=>{await document.fonts.ready;});
   const card=page.locator('section[aria-labelledby="auth-heading"]');const box=await card.boundingBox();assert.ok(box.x>=12&&box.width<=420&&box.x+box.width<=width-12);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   for(const field of await page.locator('input').all())assert.ok((await field.boundingBox()).height>=48);
   if(width===390||width===1440)await page.screenshot({path:`${out}/${mode}-${width}.png`,fullPage:true});
  }
 }
 await page.setViewportSize({width:390,height:844});await page.goto('http://localhost:3100/dang-nhap-noi-bo');
 const forgot=page.getByRole('link',{name:'Quên mật khẩu?',exact:true});assert.ok((await forgot.boundingBox()).height>=44);
 const password=page.locator('input[name=password]');await password.fill('synthetic-ui-test');await page.getByRole('button',{name:'Hiện mật khẩu',exact:true}).click();assert.equal(await password.getAttribute('type'),'text');await page.getByRole('button',{name:'Ẩn mật khẩu',exact:true}).click();assert.equal(await password.getAttribute('type'),'password');
 await forgot.click();await page.waitForURL('**/dang-nhap-noi-bo?mode=forgot');await page.getByRole('textbox',{name:'Email tài khoản'}).fill('qa@example.invalid');await page.getByRole('button',{name:'Gửi liên kết khôi phục'}).click();await page.getByText('Đã gửi yêu cầu kiểm thử.').waitFor();assert.equal(calls.at(-1).path,'/api/auth/forgot-password');
 await page.goto('http://localhost:3100/dang-nhap-noi-bo#access_token=synthetic-test-only&type=recovery');await page.getByRole('heading',{name:'Đặt mật khẩu mới'}).waitFor();assert.equal(new URL(page.url()).hash,'');await page.getByLabel('Mật khẩu mới',{exact:true}).fill('synthetic-test-password');await page.getByLabel('Xác nhận mật khẩu mới',{exact:true}).fill('mismatch');await page.getByRole('button',{name:'Cập nhật mật khẩu'}).click();await page.getByText('Mật khẩu xác nhận không khớp.').waitFor();
 await page.getByLabel('Xác nhận mật khẩu mới',{exact:true}).fill('synthetic-test-password');await page.getByRole('button',{name:'Cập nhật mật khẩu'}).click();await page.getByText(/Mật khẩu đã được cập nhật thành công/).waitFor();assert.equal(calls.at(-1).body.token,'synthetic-test-only');
 signedIn=true;await page.goto('http://localhost:3100/dang-nhap-noi-bo');await page.getByRole('button',{name:'Tiếp tục vào quản lý →'}).waitFor();assert.match(await page.getByRole('status').innerText(),/qa@example.invalid.*vẫn còn hiệu lực/);await page.screenshot({path:`${out}/existing-session-390.png`,fullPage:true});
 assert.deepEqual(errors,[]);console.log('PASS: 18 login/recovery layouts, input and touch sizing, password visibility, recovery request/reset, token cleanup and existing-session notice');
}finally{await browser.close();}
