// 2026-12-14 LMP(지역별 한계가격)·원가연동 소매요금 가상 시나리오.
// 가정 = data/lmp-model.json, 실적 = 전력통계월보 용도별 판매단가·판매량, 한전 구입단가(RPS 포함/제외), SMP 월평균.
// 소매가 = (에너지 원가 × 부하 형태 계수 + 지역 조정 + 송배전 + 고객비) × (1 + 적정이윤)
// 에너지 원가 A = 한전 평균 구입단가(현행), B = 미국식 균일가 = SMP + 용량요금 가정 + RPS 비용(구입단가 포함 − 제외)
import fs from 'node:fs/promises';
import path from 'node:path';

export async function readLmpModel(root){return JSON.parse(await fs.readFile(path.join(root,'data','lmp-model.json'),'utf8'));}

const mOf=r=>r.date.slice(0,7);
// 같은 날짜 여러 출처가 있으면 마지막 행(최신 수집)을 쓴다 — 월보 계열은 단일 출처
function monthly(rows){const m=new Map();for(const r of [...(rows||[])].sort((a,b)=>a.date.localeCompare(b.date)||String(a.collectedAt||'').localeCompare(String(b.collectedAt||''))))if(Number.isFinite(r.value))m.set(mOf(r),r.value);return m;}
const r1=v=>v==null?null:Math.round(v*10)/10;

export function retail(energy,c,zone,marginPct){return (energy*c.loadFactor+zone+c.network+c.customer)*(1+marginPct/100);}

export function lmpSummary(model,series){
 const A=model.assumptions,C=A.classes,keys=Object.keys(C);
 const pur=monthly(series.kpm_purchase),purEx=monthly(series.kpm_purchase_ex),smp=monthly(series.smp);
 const price=Object.fromEntries(keys.map(k=>[k,monthly(series[C[k].price])])),sales=Object.fromEntries(keys.map(k=>[k,monthly(series[C[k].sales])]));
 // 기준 기간 = 용도별 판매단가·판매량·구입단가·SMP가 모두 있는 마지막 달이 속한 연도의 1월~그 달 (연초 누적, 판매량 가중)
 const full=[...pur.keys()].filter(m=>smp.has(m)&&keys.every(k=>price[k].has(m)&&sales[k].has(m))).sort();
 if(!full.length)throw Error('용도별 판매단가·구입단가·SMP 공통 월 없음');
 const last=full.at(-1),yr=last.slice(0,4),months=full.filter(m=>m.startsWith(yr));
 const avg=(mp,ms)=>{const w=ms.reduce((s,m)=>s+(sales.res.get(m)+sales.com.get(m)+sales.ind.get(m)),0);return ms.reduce((s,m)=>s+mp.get(m)*(sales.res.get(m)+sales.com.get(m)+sales.ind.get(m)),0)/w;};
 const cur={};for(const k of keys){const w=months.reduce((s,m)=>s+sales[k].get(m),0);cur[k]=months.reduce((s,m)=>s+price[k].get(m)*sales[k].get(m),0)/w;}
 const rps=m=>pur.has(m)&&purEx.has(m)?pur.get(m)-purEx.get(m):null;
 const purAvg=avg(pur,months),smpAvg=months.reduce((s,m)=>s+smp.get(m),0)/months.length;
 const rpsMs=months.filter(m=>rps(m)!=null),rpsAvg=rpsMs.length?rpsMs.reduce((s,m)=>s+rps(m),0)/rpsMs.length:0;
 const energyB=smpAvg+A.capacityAdder+rpsAvg;
 const wsum=keys.reduce((s,k)=>s+months.reduce((t,m)=>t+sales[k].get(m),0),0),share=Object.fromEntries(keys.map(k=>[k,months.reduce((t,m)=>t+sales[k].get(m),0)/wsum]));
 const zb=A.zone.capital.base,zh=A.zone.capital.hi,zn=A.zone.noncapital.base,mp=A.marginPct;
 const stack=keys.map(k=>{const c=C[k],e=energyB*c.loadFactor,cost=e+zb+c.network+c.customer,lmp=retail(energyB,c,zb,mp);
  return {k,name:c.name,voltage:c.voltage,current:r1(cur[k]),energy:r1(e),zone:zb,network:c.network,customer:c.customer,cost:r1(cost),margin:r1(cost*mp/100),retail:r1(lmp),chg:r1((lmp/cur[k]-1)*100),
   retailHi:r1(retail(energyB,c,zh,mp)),chgHi:r1((retail(energyB,c,zh,mp)/cur[k]-1)*100),
   retailA:r1(retail(purAvg,c,zb,mp)),chgA:r1((retail(purAvg,c,zb,mp)/cur[k]-1)*100),
   nonCap:r1(retail(energyB,c,zn,mp)),chgNonCap:r1((retail(energyB,c,zn,mp)/cur[k]-1)*100),share:r1(share[k]*100)};});
 const wAvg=f=>stack.reduce((s,x)=>s+x[f]*share[x.k],0);
 const scen=[80,100,120,140,160,196,240].map(s=>{const e=s+A.capacityAdder+rpsAvg;return {smp:s,energy:r1(e),...Object.fromEntries(keys.map(k=>[k,r1(retail(e,C[k],zb,mp))]))};});
 // 월별 환산(수도권 기본, 미국식 균일가 B) — 과거 SMP 국면에서 원가연동이었다면의 소매가
 const hist={};for(const k of keys)hist[k]=[];hist.energyB=[];
 // RPS 비용(월보)은 2025-05부터 → 이전 달은 기준기간 평균으로 대체(근사)
 for(const m of [...smp.keys()].sort()){if(m<'2019-01')continue;const rp=rps(m)??rpsAvg;const e=smp.get(m)+A.capacityAdder+rp;hist.energyB.push({date:m+'-01',value:r1(e)});for(const k of keys)hist[k].push({date:m+'-01',value:r1(retail(e,C[k],zb,mp))});}
 return {period:{from:months[0],to:last,n:months.length},current:{...Object.fromEntries(keys.map(k=>[k,r1(cur[k])])),avg:r1(wAvg('current')),purchase:r1(purAvg),smp:r1(smpAvg),rps:r1(rpsAvg),energyB:r1(energyB)},
  lmpAvg:r1(wAvg('retail')),lmpAvgChg:r1((wAvg('retail')/wAvg('current')-1)*100),stack,scen,series:hist,
  assumptions:A,kpxSim:model.kpxSim,regional:model.regional||null,stages:model.stages,updates:[...model.updates].sort((a,b)=>b.date.localeCompare(a.date)),watch:model.watch,lastUpdate:model.updates.map(u=>u.date).sort().at(-1)};}
