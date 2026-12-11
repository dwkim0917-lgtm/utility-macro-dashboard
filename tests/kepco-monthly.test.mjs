import test from 'node:test';
import assert from 'node:assert/strict';
import {monthKey,kepcoMonthlyRows} from '../kepco-monthly-source.mjs';
import {seoulDailyRows} from '../kdhc-heat-source.mjs';

test('KEPCO 월보 row labels: 2026.1 is October, cumulative and annual rows are skipped',()=>{
 assert.equal(monthKey(2026.1),'2026-10');assert.equal(monthKey(2026.01),'2026-01');assert.equal(monthKey(2025.12),'2025-12');assert.equal(monthKey(2026.11),'2026-11');
 assert.equal(monthKey('2026.09'),'2026-09');assert.equal(monthKey('2026.1'),'2026-10');assert.equal(monthKey('2026.01~10'),null);assert.equal(monthKey(2025),null);assert.equal(monthKey('2025'),null);});

test('KEPCO monthly rows: price, sales, tariff and purchase ids',()=>{
 const p={months:['2026-08'],price:{'2026-08':{avg:177.67,res:171.26,ind:188.98}},sales:{'2026-08':{avg:52572.2,res:10821.1}},purchase:{month:'2026-08',rpsIn:161.28,rpsEx:150.1}};
 const r=kepcoMonthlyRows(p,{at:'2026-12-11T00:00:00Z'});const g=id=>r.find(x=>x.id===id)?.value;
 assert.equal(g('kpm_price_avg'),177.67);assert.equal(g('tariff'),177.67);assert.equal(g('kpm_sales_res'),10821.1);assert.equal(g('kpm_purchase'),161.28);assert.equal(g('kpm_purchase_ex'),150.1);assert.equal(g('kpm_price_com'),undefined);});

test('Seoul normals: 1991-2020 only, daily window kept, monthly HDD averaged',()=>{
 const time=[],temp=[];for(let y=1991;y<=2021;y++)for(let d=new Date(Date.UTC(y,0,1));d.getUTCFullYear()===y;d.setUTCDate(d.getUTCDate()+1)){time.push(d.toISOString().slice(0,10));temp.push(y===2021?100:(d.getUTCMonth()===11?-1:10));}
 const r=seoulDailyRows(time,temp,{today:'2021-12-31',keepDays:5});
 assert.equal(r.find(x=>x.id==='seoul_temp_norm_m'&&x.date==='2000-12-01').value,-1);assert.equal(r.find(x=>x.id==='seoul_hdd_norm_m'&&x.date==='2000-12-01').value,589);
 assert.equal(r.filter(x=>x.id==='seoul_temp_d').length,5);assert.ok(r.filter(x=>x.id==='seoul_temp_d').every(x=>x.value===100));});
