// Run against the local server: node --env-file=.env.local scripts/verify-management-access-live.mjs
// Creates two disposable synthetic Auth accounts; no business records are changed.
import assert from 'node:assert/strict';
import { temporaryStaffSession } from './lib/temporary-staff-session.mjs';
const base=process.env.SGM_AUTH_TEST_BASE_URL||'http://localhost:3100';
if(!['http://localhost:3100','https://quanly.saigonmotor.vn'].includes(base))throw new Error('Access checks may only target the local app or the official SGM domain.');
const fixtures=[];
const forged=Buffer.from(JSON.stringify({alg:'none'})).toString('base64url')+'.'+Buffer.from(JSON.stringify({sub:'00000000-0000-4000-8000-000000000000',exp:Math.floor(Date.now()/1000)+3600,role:'authenticated',iss:process.env.NEXT_PUBLIC_SUPABASE_URL+'/auth/v1',user_metadata:{role:'owner'}})).toString('base64url')+'.forged';
async function denied(path,cookie=''){
 const response=await fetch(base+path,{redirect:'manual',headers:{cookie}});const html=await response.text();
 assert.ok(!html.includes('class="quanly-shell"'),`protected shell leaked for ${path}`);
 const location=response.headers.get('location');assert.ok(location?.includes('/dang-nhap-noi-bo')||(response.status===200&&html.includes('NEXT_REDIRECT')),`expected auth redirect for ${path}: ${response.status}`);
}
try{
 for(const path of ['/quanly','/quanly/quick-quote','/quanly/cases','/quanly/security']){await denied(path);await denied(path,`sgm_staff_access=${forged}`);}
 const nonStaff=await temporaryStaffSession({staff:false});fixtures.push(nonStaff);await denied('/quanly',`sgm_staff_access=${nonStaff.token}`);
 const staff=await temporaryStaffSession();fixtures.push(staff);
 let response=await fetch(base+'/quanly/security',{headers:{cookie:`sgm_staff_access=${staff.token}`},redirect:'manual'});assert.equal(response.status,200);let html=await response.text();assert.ok(html.includes('class="quanly-shell"'));assert.ok(!html.includes(staff.token));assert.match(response.headers.get('cache-control'),base.startsWith('https:')?/no-store/:/no-store|no-cache/);
 // A genuine refresh token must reach the current render even when access is invalid.
 response=await fetch(base+'/quanly/security',{headers:{cookie:`sgm_staff_access=${forged}; sgm_staff_refresh=${staff.refreshToken}`},redirect:'manual'});assert.equal(response.status,200);html=await response.text();assert.ok(html.includes('class="quanly-shell"'));
 const cookieHeaders=response.headers.getSetCookie();assert.ok(cookieHeaders.some(x=>x.startsWith('sgm_staff_access=')));
 const refreshed=cookieHeaders.find(x=>x.startsWith('sgm_staff_access=')).split(';')[0];
 const logout=await fetch(base+'/api/auth/logout',{method:'POST',headers:{cookie:refreshed,Origin:base}});assert.equal(logout.status,200);const cleared=logout.headers.getSetCookie();for(const name of ['sgm_staff_access','sgm_staff_refresh'])assert.ok(cleared.some(x=>x.startsWith(name+'=')&&x.includes('Max-Age=0')));
 await denied('/quanly');
 for(const cookie of ['',`sgm_staff_access=${forged}`]){const api=await fetch(base+'/api/internal/quotes',{headers:{cookie}});assert.equal(api.status,401);}
 console.log('PASS: anonymous and forged cookies denied; non-staff denied; valid staff accepted; refresh reaches same render; logout clears cookies; unauthenticated APIs denied');
}finally{for(const fixture of fixtures.reverse())await fixture.cleanup();console.log('CLEANUP: disposable Auth accounts/profiles removed');}
