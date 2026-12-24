import test from 'node:test';
import assert from 'node:assert/strict';
import {lmpSummary,retail} from '../lmp-model.mjs';
const A={classes:{res:{name:'주택용',loadFactor:1.06,network:42,customer:6,price:'pr',sales:'sr'},com:{name:'일반용',loadFactor:1.04,network:28,customer:3,price:'pc',sales:'sc'},ind:{name:'산업용',loadFactor:0.97,network:13,customer:1,price:'pi',sales:'si'}},capacityAdder:10,marginPct:5,zone:{capital:{base:0,hi:7},noncapital:{base:-10.6}},notes:[],legacyRecovery:''};
const rows=(v,ms)=>ms.map(m=>({date:m+'-01',value:v}));
test('LMP 원가연동 소매가: 원가 적층과 교차보조 방향',()=>{const ms=['2026-01','2026-02'];
 const s=lmpSummary({assumptions:A,kpxSim:{},stages:[],updates:[{date:'2026-11-18'}],watch:[]},{kpm_purchase:rows(140,ms),kpm_purchase_ex:rows(130,ms),smp:rows(120,ms),pr:rows(160,ms),pc:rows(170,ms),pi:rows(180,ms),sr:rows(1,ms),sc:rows(2,ms),si:rows(3,ms)});
 assert.equal(s.current.energyB,140);// 120 + 10 + (140−130)
 const res=s.stack.find(x=>x.k==='res'),ind=s.stack.find(x=>x.k==='ind');
 assert.equal(res.retail,Math.round(retail(140,A.classes.res,0,5)*10)/10);
 assert.ok(res.chg>0&&ind.chg<0,'주택용 인상·산업용 인하');
 assert.ok(res.nonCap<res.retail);assert.equal(s.lastUpdate,'2026-11-18');
 assert.equal(s.series.res.length,2);});
test('BigFinance 월간 계열 연결: 월보·페트로넷으로 최근 달 보강, 진행 중인 달 제외',async()=>{const {deriveBridges,BRIDGE_SRC}=await import('../bridge-source.mjs');
 const d=(m,n,v)=>Array.from({length:n},(_,i)=>({date:`${m}-${String(i+1).padStart(2,'0')}`,value:v}));
 const out=deriveBridges({series:{kpm_sales_avg:[{date:'2026-10-01',value:42280.2,url:'https://x.kr'}],kpm_purchase_ex:[{date:'2026-10-01',value:115.94,url:'https://x.kr'}],dubai_d:[...d('2026-11',20,90),...d('2026-12',17,80),...d('2026-09',5,100)]}},{today:'2026-12-24'});
 assert.equal(out.find(r=>r.id==='consumption').value,42280.2);assert.equal(out.find(r=>r.id==='purchase').source,BRIDGE_SRC.purchase);
 const du=out.filter(r=>r.id==='dubai');assert.deepEqual(du.map(r=>r.date),['2026-11-01']);assert.equal(du[0].value,90);});
