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
