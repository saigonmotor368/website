import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
import { createRequire } from 'node:module';
import { NextRequest } from 'next/server.js';
const require=createRequire(import.meta.url);
function load(file,aliases={}){const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;const loaded={exports:{}};new Function('require','module','exports',code)(name=>name in aliases?aliases[name]:require(name),loaded,loaded.exports);return loaded.exports;}
const issuer='https://sgm-access-test.supabase.co';process.env.NEXT_PUBLIC_SUPABASE_URL=issuer;process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY='public-test-key';
const token=(signature='valid',exp=Math.floor(Date.now()/1000)+3600)=>Buffer.from(JSON.stringify({alg:'ES256',kid:'test-key'})).toString('base64url')+'.'+Buffer.from(JSON.stringify({exp})).toString('base64url')+'.'+signature;
let claims={sub:'test-user',iss:issuer+'/auth/v1',role:'authenticated'},claimsCalls=0,refreshError=false;
const proxy=load('src/proxy.ts',{'@supabase/supabase-js':{createClient:()=>({auth:{getClaims:async jwt=>{claimsCalls++;return jwt.endsWith('.valid')?{data:{claims},error:null}:{data:null,error:new Error('Invalid signature')};},refreshSession:async()=>refreshError?{data:{session:null},error:new Error('Invalid refresh')}:{data:{session:{access_token:token(),refresh_token:'rotated-refresh',expires_in:3600}},error:null}}})}}).proxy;
const req=(cookies='')=>new NextRequest('http://localhost:3100/quanly/quotes?q=qa',{headers:{host:'localhost:3100',cookie:cookies}});
const assertLogin=response=>{assert.equal(response.status,307);assert.equal(new URL(response.headers.get('location')).pathname,'/dang-nhap-noi-bo');};
test('management proxy verifies signatures and propagates refreshed sessions',async t=>{
 await t.test('anonymous requests are redirected without claims lookup',async()=>{claimsCalls=0;const response=await proxy(req());assertLogin(response);assert.equal(claimsCalls,0);assert.equal(new URL(response.headers.get('location')).searchParams.get('next'),'/quanly/quotes?q=qa');});
 await t.test('a forged future-expiry cookie cannot pass the guard',async()=>{claimsCalls=0;assertLogin(await proxy(req(`sgm_staff_access=${token('forged')}`)));assert.equal(claimsCalls,1);});
 await t.test('verified sessions receive only private no-store management responses',async()=>{const response=await proxy(req(`sgm_staff_access=${token()}`));assert.equal(response.status,200);assert.match(response.headers.get('cache-control'),/private.*no-store/);assert.equal(response.headers.get('x-middleware-request-x-sgm-return-to'),'/quanly/quotes?q=qa');});
 await t.test('wrong issuer and service-role claims cannot enter the staff UI',async()=>{const original=claims;for(const patch of [{iss:'https://attacker.invalid/auth/v1'},{role:'service_role'}]){claims={...original,...patch};assertLogin(await proxy(req(`sgm_staff_access=${token()}`)));}claims=original;});
 await t.test('refresh updates the same server render, not only the response cookies',async()=>{const response=await proxy(req(`sgm_staff_access=${token('expired',1)}; sgm_staff_refresh=old-refresh`));assert.equal(response.status,200);const forwarded=response.headers.get('x-middleware-request-cookie');assert.ok(forwarded.includes(token()));assert.match(forwarded,/sgm_staff_refresh=rotated-refresh/);assert.match(response.headers.get('set-cookie'),/HttpOnly/);});
 await t.test('failed refresh fails closed',async()=>{refreshError=true;assertLogin(await proxy(req('sgm_staff_refresh=invalid')));refreshError=false;});
});
let activeStaff=null;let returnTo='/quanly/cases';
const layout=load('src/app/quanly/layout.tsx',{'next/headers':{headers:async()=>new Headers({'x-sgm-return-to':returnTo})},'next/navigation':{redirect:path=>{throw Object.assign(new Error('Redirect'),{path});}},'@/lib/staff-auth':{getCurrentStaff:async()=>activeStaff},'./components/ManagementShell':{default:()=>null},'./quanly.css':{}}).default;
test('management server layout independently requires an active verified staff profile',async()=>{
 await assert.rejects(()=>layout({children:'protected'}),error=>error.path==='/dang-nhap-noi-bo?next=%2Fquanly%2Fcases');
 returnTo='//attacker.invalid';await assert.rejects(()=>layout({children:'protected'}),error=>error.path==='/dang-nhap-noi-bo?next=%2Fquanly');
 activeStaff={user:{email:'qa@example.invalid'},profile:{full_name:'QA',role:'staff'}};const result=await layout({children:'protected'});assert.deepEqual(result.props.initialStaff,{name:'QA',email:'qa@example.invalid',role:'staff'});
});
