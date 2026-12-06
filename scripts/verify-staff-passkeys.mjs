// Run: node --test scripts/verify-staff-passkeys.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
import { createRequire } from 'node:module';
import { NextRequest } from 'next/server.js';
const require=createRequire(import.meta.url);
function load(file, aliases={}) {
 const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const loadedModule={exports:{}};
 new Function('require','module','exports',code)(name=>name in aliases?aliases[name]:require(name),loadedModule,loadedModule.exports);
 return loadedModule.exports;
}
const errors=load('src/lib/staff-auth-errors.ts');
const helpers=load('src/lib/staff-passkeys.ts',{'@/lib/staff-auth-errors':errors});
let staff=null,profileAllowed=true,upstreamFailure=false,upstreamCalls=[];
const auth={ACCESS_COOKIE:'sgm_staff_access',REFRESH_COOKIE:'sgm_staff_refresh',getCurrentStaff:async()=>staff,getActiveStaffProfile:async()=>{if(!profileAllowed)throw new errors.StaffAuthError('No staff access',403,'staff_access_denied');return {full_name:'QA',role:'staff'};}};
const route=load('src/app/api/auth/passkeys/route.ts',{'@/lib/staff-auth':auth,'@/lib/staff-auth-errors':errors,'@/lib/staff-passkeys':helpers});
const challenge='11111111-1111-4111-8111-111111111111';
const userId='22222222-2222-4222-8222-222222222222';
const keyId='33333333-3333-4333-8333-333333333333';
const originalFetch=globalThis.fetch;
process.env.NEXT_PUBLIC_SUPABASE_URL='https://sgm-passkey-test.supabase.co';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY='public-test-key';
function request(body,{origin='http://localhost:3100',cookie=''}={}){return new NextRequest('http://localhost:3100/api/auth/passkeys',{method:'POST',headers:{origin,cookie,'Content-Type':'application/json'},body:JSON.stringify(body)});}
const credential=(flags=5)=>{const bytes=Buffer.alloc(37);bytes[32]=flags;return {type:'public-key',id:'test',response:{authenticatorData:bytes.toString('base64url')}};};
const loginCookie=`sgm_passkey_login_challenge=${challenge}`;
const registrationCookie=`sgm_staff_access=staff-test-token; sgm_passkey_register_challenge=${challenge}:${userId}`;
const activeStaff=()=>({user:{id:userId,last_sign_in_at:new Date().toISOString()},profile:{role:'staff'}});
const assertNoSession=response=>{const cookies=response.headers.get('set-cookie')||'';assert.doesNotMatch(cookies,/sgm_staff_(access|refresh)=/);};

test('passkey API verifies origin, challenge, user verification and staff access before issuing cookies',async t=>{
 globalThis.fetch=async(url,options={})=>{
  upstreamCalls.push({path:new URL(url).pathname,options});
  const path=new URL(url).pathname;
  if(upstreamFailure)return Response.json({code:'webauthn_verification_failed'},{status:400});
  if(path.endsWith('/settings'))return Response.json({passkeys_enabled:true});
  if(path.endsWith('/options'))return Response.json({challenge_id:challenge,options:{challenge:'dGVzdA',rpId:'localhost'}});
  if(path.endsWith('/authentication/verify'))return Response.json({access_token:'verified-test-access',refresh_token:'verified-test-refresh',expires_in:3600,user:{id:userId}});
  if(path.endsWith('/registration/verify'))return Response.json({id:keyId,created_at:new Date().toISOString()});
  if(path.endsWith('/user'))return Response.json({id:userId,email:'qa@example.invalid'});
  if(options.method==='DELETE')return new Response(null,{status:204});
  return Response.json([]);
 };
 try {
 await t.test('capabilities contain no provider credentials',async()=>{const response=await route.GET(new NextRequest('http://localhost:3100/api/auth/passkeys'));assert.deepEqual(await response.json(),{enabled:true});assert.equal(response.headers.get('cache-control'),'no-store');});
 await t.test('cross-origin POST is rejected before contacting upstream',async()=>{upstreamCalls=[];const response=await route.POST(request({action:'login_options'},{origin:'https://attacker.invalid'}));assert.equal(response.status,403);assert.equal(upstreamCalls.length,0);assertNoSession(response);});
 await t.test('missing or mismatched browser challenge cannot create a session',async()=>{for(const cookie of ['', 'sgm_passkey_login_challenge=wrong']){const response=await route.POST(request({action:'login_verify',challengeId:challenge,credential:credential()},{cookie}));assert.equal(response.status,400);assertNoSession(response);}});
 await t.test('signed user presence and verification are both required',async()=>{for(const flags of [0,1,4]){const response=await route.POST(request({action:'login_verify',challengeId:challenge,credential:credential(flags)},{cookie:loginCookie}));assert.equal(response.status,400);assertNoSession(response);}});
 await t.test('options challenge is HttpOnly, short-lived and not a login session',async()=>{const response=await route.POST(request({action:'login_options'}));assert.equal(response.status,200);const cookies=response.headers.get('set-cookie');assert.match(cookies,/HttpOnly/);assert.match(cookies,/Max-Age=300/);assert.match(cookies,/SameSite=strict/i);assertNoSession(response);});
 await t.test('a native verified active staff session only reaches the browser in HttpOnly cookies',async()=>{profileAllowed=true;const response=await route.POST(request({action:'login_verify',challengeId:challenge,credential:credential()},{cookie:loginCookie}));assert.equal(response.status,200);const data=await response.json();assert.equal(data.ok,true);assert.equal(data.access_token,undefined);assert.equal(data.refresh_token,undefined);const cookies=response.headers.get('set-cookie');assert.match(cookies,/sgm_staff_access=verified-test-access/);assert.match(cookies,/HttpOnly/);});
 await t.test('upstream rejection cannot issue cookies',async()=>{upstreamFailure=true;const response=await route.POST(request({action:'login_verify',challengeId:challenge,credential:credential()},{cookie:loginCookie}));upstreamFailure=false;assert.equal(response.status,400);assertNoSession(response);});
 await t.test('verified Supabase users without active staff permission cannot enter SGM',async()=>{profileAllowed=false;const response=await route.POST(request({action:'login_verify',challengeId:challenge,credential:credential()},{cookie:loginCookie}));profileAllowed=true;assert.equal(response.status,403);assertNoSession(response);});
 await t.test('credential lists and enrollment require an authenticated staff session',async()=>{staff=null;assert.equal((await route.GET(new NextRequest('http://localhost:3100/api/auth/passkeys?scope=credentials'))).status,401);assert.equal((await route.POST(request({action:'register_options'}))).status,401);});
 await t.test('old staff logins cannot enroll a persistent passkey',async()=>{staff={...activeStaff(),user:{id:userId,last_sign_in_at:'2020-01-01T00:00:00Z'}};const response=await route.POST(request({action:'register_options'}));assert.equal(response.status,403);assert.equal((await response.json()).code,'recent_login_required');});
 await t.test('enrollment challenge is bound to the same staff account',async()=>{staff=activeStaff();const response=await route.POST(request({action:'register_options'},{cookie:'sgm_staff_access=staff-test-token'}));assert.equal(response.status,200);assert.match(response.headers.get('set-cookie'),new RegExp(userId));staff={...activeStaff(),user:{...activeStaff().user,id:keyId}};const mismatch=await route.POST(request({action:'register_verify',challengeId:challenge,credential:{}},{cookie:registrationCookie}));assert.equal(mismatch.status,400);assertNoSession(mismatch);});
 await t.test('enrollment and deletion use the signed-in user token, never the service role key',async()=>{staff=activeStaff();upstreamCalls=[];const verified=await route.POST(request({action:'register_verify',challengeId:challenge,credential:{}},{cookie:registrationCookie}));assert.equal(verified.status,200);const removed=await route.POST(request({action:'delete',passkeyId:keyId},{cookie:'sgm_staff_access=staff-test-token'}));assert.equal(removed.status,200);for(const call of upstreamCalls)assert.equal(call.options.headers.Authorization,'Bearer staff-test-token');});
 await t.test('malformed actions and oversized bodies are rejected',async()=>{for(const action of [null,123,{},'unknown'])assert.equal((await route.POST(request({action}))).status,400);assert.equal((await route.POST(request({action:'login_options',padding:'x'.repeat(70000)}))).status,413);});
 }finally{globalThis.fetch=originalFetch;}
});
