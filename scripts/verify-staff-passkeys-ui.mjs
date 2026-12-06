import { temporaryStaffSession } from './lib/temporary-staff-session.mjs';
// Run with the local app on port 3100. Every backend request is mocked.
const {chromium}=await import('playwright').catch(()=>import('../tmp/mobile-qa/node_modules/playwright/index.mjs'));
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {randomBytes} from 'node:crypto';
const out='output/staff-passkeys-20261206';fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.SGM_CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
let uiStaff;
try {
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 const page=await context.newPage();const pageErrors=[];page.on('pageerror',e=>pageErrors.push(e.message));
 uiStaff=await temporaryStaffSession();const token=uiStaff.token;
 await context.addCookies([{name:'sgm_staff_access',value:token,domain:'localhost',path:'/'}]);
 const cdp=await context.newCDPSession(page);await cdp.send('WebAuthn.enable');await cdp.send('WebAuthn.addVirtualAuthenticator',{options:{protocol:'ctap2',transport:'internal',hasResidentKey:true,hasUserVerification:true,isUserVerified:true,automaticPresenceSimulation:true}});
 let credentials=[],registeredId='',assertions=0,currentChallenge='';
 await context.route('**/api/**',async route=>{
  const request=route.request();const url=new URL(request.url());
  if(url.pathname==='/api/auth/me')return route.fulfill({json:{user:{email:'qa@example.invalid'},profile:{role:'staff',full_name:'Nhân sự kiểm thử'}}});
  if(url.pathname!=='/api/auth/passkeys')return route.fulfill({json:[]});
  if(request.method()==='GET')return route.fulfill({json:url.searchParams.get('scope')==='credentials'?{credentials}:{enabled:true}});
  const body=request.postDataJSON();
  if(body.action==='register_options'){
   currentChallenge=randomBytes(32).toString('base64url');
   return route.fulfill({json:{challenge_id:'registration-fixture',options:{challenge:currentChallenge,rp:{id:'localhost',name:'Saigon Motor QA'},user:{id:Buffer.from('staff-qa-user').toString('base64url'),name:'qa@example.invalid',displayName:'SGM QA'},pubKeyCredParams:[{type:'public-key',alg:-7},{type:'public-key',alg:-257}],timeout:10000,attestation:'none',authenticatorSelection:{residentKey:'required',requireResidentKey:true,userVerification:'required'}}}});
  }
  if(body.action==='register_verify'){
   const client=JSON.parse(Buffer.from(body.credential.response.clientDataJSON,'base64url').toString());assert.equal(client.type,'webauthn.create');assert.equal(client.challenge,currentChallenge);assert.equal(client.origin,'http://localhost:3100');registeredId=body.credential.id;
   credentials=[{id:'33333333-3333-4333-8333-333333333333',friendly_name:'Thiết bị kiểm thử',created_at:'2026-12-06T00:00:00Z'}];
   return route.fulfill({json:{ok:true}});
  }
  if(body.action==='login_options'){
   currentChallenge=randomBytes(32).toString('base64url');
   return route.fulfill({json:{challenge_id:'authentication-fixture',options:{challenge:currentChallenge,rpId:'localhost',timeout:10000,userVerification:'required'}}});
  }
  if(body.action==='login_verify'){
   const client=JSON.parse(Buffer.from(body.credential.response.clientDataJSON,'base64url').toString());assert.equal(client.type,'webauthn.get');assert.equal(client.challenge,currentChallenge);assert.equal(body.credential.id,registeredId);assert.equal(Buffer.from(body.credential.response.authenticatorData,'base64url')[32]&5,5);assertions++;
   return route.fulfill({headers:{'Set-Cookie':`sgm_staff_access=${token}; Path=/; HttpOnly; SameSite=Lax`},json:{ok:true}});
  }
  if(body.action==='delete'){credentials=[];return route.fulfill({json:{ok:true}});}
  throw new Error(`Unexpected test action: ${body.action}`);
 });
 await page.goto('http://localhost:3100/quanly/security');await page.getByRole('button',{name:'＋ Thêm Face ID / vân tay'}).click();await page.getByText('Thiết bị kiểm thử',{exact:true}).waitFor();assert.ok(registeredId);
 await page.screenshot({path:`${out}/security-mobile.png`,fullPage:true});
 await context.clearCookies();await page.goto('http://localhost:3100/dang-nhap-noi-bo?next=%2Fquanly%2Fsecurity');await page.getByRole('button',{name:'Face ID / Vân tay'}).click();await page.waitForURL('**/quanly/security');assert.equal(assertions,1);
 page.once('dialog',dialog=>dialog.accept());await page.getByRole('button',{name:'Xóa passkey'}).click();await page.getByText('Tài khoản chưa có passkey.').waitFor();
 await page.goto('http://localhost:3100/dang-nhap-noi-bo');
 await page.evaluate(()=>{Object.defineProperty(navigator.credentials,'get',{configurable:true,value:async()=>{throw new DOMException('User cancelled','NotAllowedError');}});});
 await page.getByRole('button',{name:'Face ID / Vân tay'}).click();await page.getByText(/Chưa hoàn tất xác nhận trên thiết bị/).waitFor();assert.equal(assertions,1);
 for(const width of [360,390,768,1440]){
  await page.setViewportSize({width,height:900});
  for(const path of ['/dang-nhap-noi-bo','/quanly/security']){
   await page.goto('http://localhost:3100'+path);await page.getByRole('heading',{level:1}).waitFor();await page.waitForTimeout(100);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${path} overflow at ${width}`);
   if(width===390&&path==='/dang-nhap-noi-bo')await page.screenshot({path:`${out}/login-mobile.png`,fullPage:true});
  }
 }
 assert.deepEqual(pageErrors,[]);
 console.log('PASS: virtual authenticator registration and sign-in, resident credential, signed UV, cancellation, deletion, 8 responsive screens; all APIs mocked');
}finally{await browser.close();await uiStaff?.cleanup();}
