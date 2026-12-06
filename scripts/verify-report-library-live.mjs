// Synthetic service rows and test staff profile are removed in finally. No financial records are changed.
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {createClient} from '@supabase/supabase-js';
import {temporaryStaffSession} from './lib/temporary-staff-session.mjs';
const base=process.env.SGM_FEATURE_TEST_BASE||'http://localhost:3100';
if(!['http://localhost:3100','https://quanly.saigonmotor.vn'].includes(base))throw Error('Unexpected test origin');
const admin=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
const fixture=await temporaryStaffSession();const name='SGM QA service '+randomBytes(10).toString('hex');
async function call(path,body){return fetch(base+path,{method:body?'POST':'GET',headers:{cookie:`sgm_staff_access=${fixture.token}`,Origin:base,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});}
async function rows(table,select){const out=[];for(let from=0;;from+=500){const {data,error}=await admin.from(table).select(select).order('id').range(from,from+499);if(error)throw error;out.push(...data);if(data.length<500)return out;}}
try{
 let res=await call('/api/internal/service-catalog',{action:'quick_add',name,vehicle_type:'motorbike',suggested_price:234567});assert.equal(res.status,403);
 const promote=await admin.from('staff_profiles').update({role:'owner'}).eq('user_id',fixture.userId);if(promote.error)throw promote.error;
 const [invoices,payments,costs,cases,quotes]=await Promise.all([rows('invoices','id,status,total_amount,issued_at,created_at'),rows('payments','id,invoice_id,amount,payment_date'),rows('case_costs','id,status,amount,incurred_date'),rows('cases','id,status,received_at'),rows('quotes','id,data,created_at')]);
 for(const query of ['', '?start=2000-01-01&end=2000-01-31','?start=2026-11-01&end=2026-11-30']){
  const dash=await call('/api/internal/dashboard'+query);assert.equal(dash.status,200);const d=await dash.json();const report=await call('/api/internal/reports'+query);assert.equal(report.status,200);const r=await report.json();assert.deepEqual(d.metrics,r.metrics);assert.deepEqual(d.range,r.range);
  const lo=new Date(d.range.start+'T00:00:00+07:00').getTime(),hi=new Date(d.range.end+'T00:00:00+07:00').getTime()+86400000;
  const inRange=x=>new Date(x).getTime()>=lo&&new Date(x).getTime()<hi;
  const valid=invoices.filter(x=>x.status==='issued'),ids=new Set(valid.map(x=>x.id));const period=valid.filter(x=>inRange(x.issued_at||x.created_at));
  const expected={issuedRevenue:period.reduce((s,x)=>s+Number(x.total_amount||0),0),collectedMoney:payments.filter(x=>ids.has(x.invoice_id)&&inRange(x.payment_date)).reduce((s,x)=>s+Number(x.amount||0),0),approvedCosts:costs.filter(x=>x.status==='approved'&&x.incurred_date>=d.range.start&&x.incurred_date<=d.range.end).reduce((s,x)=>s+Number(x.amount||0),0),pendingDebt:period.reduce((s,x)=>s+Math.max(0,Number(x.total_amount||0)-payments.filter(p=>p.invoice_id===x.id&&new Date(p.payment_date).getTime()<hi).reduce((a,p)=>a+Number(p.amount||0),0)),0),activeCases:cases.filter(x=>inRange(x.received_at)&&['new','processing'].includes(x.status)).length,completedCases:cases.filter(x=>inRange(x.received_at)&&x.status==='completed').length,totalQuotes:quotes.filter(x=>!x.data?._entity_type&&inRange(x.created_at)).length};
  for(const [key,value] of Object.entries(expected))assert.equal(d.metrics[key],value,`metric ${key}`);
  assert.ok(r.costs.every(x=>x.incurred_date>=d.range.start&&x.incurred_date<=d.range.end));
  assert.ok(d.recentQuotes.every(x=>inRange(x.created_at)));assert.ok(d.recentCases.every(x=>cases.some(c=>c.id===x.id&&inRange(c.received_at))));
 }
 for(const path of ['dashboard','reports'])assert.equal((await call(`/api/internal/${path}?start=2026-12-05&end=2026-12-01`)).status,400);
 const body={action:'quick_add',name,vehicle_type:'motorbike',suggested_price:234567};
 res=await call('/api/internal/service-catalog',body);assert.equal(res.status,201);const created=(await res.json()).service;
 const repeats=await Promise.all([call('/api/internal/service-catalog',{...body,name:name.toUpperCase(),suggested_price:999999}),call('/api/internal/service-catalog',body)]);
 for(const response of repeats){assert.equal(response.status,200);const data=await response.json();assert.equal(data.service.id,created.id);assert.equal(data.service.suggested_price,234567);assert.equal(data.existing,true);}
 res=await call('/api/internal/service-catalog',{...body,vehicle_type:'car'});assert.equal(res.status,201);assert.notEqual((await res.json()).service.id,created.id);
 res=await call('/api/internal/service-catalog',{...body,suggested_price:0});assert.equal(res.status,400);
 const library=await(await call('/api/internal/service-catalog')).json();assert.equal(library.services.filter(x=>x.name===name).length,2);
 console.log('PASS: monthly/default and custom financial totals match independent DB calculations; range validation; staff add denied; owner add persists, repeat reuses price, vehicle libraries and reload work');
}finally{
 try{
  const logs=await admin.from('audit_logs').delete().eq('actor_id',fixture.userId).eq('entity_type','service_catalog');if(logs.error)throw logs.error;
  const services=await admin.from('service_catalog').delete().eq('name',name);if(services.error)throw services.error;
 }finally{await fixture.cleanup();}
 console.log('CLEANUP: synthetic services, audit records and test staff account removed');
}
