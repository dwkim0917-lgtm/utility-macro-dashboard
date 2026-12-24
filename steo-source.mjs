// 2026-12-24 EIA STEO(단기에너지전망) 세계 석유 수급·OECD 상업재고·WTI/Brent 전망 + 발간월(빈티지)별 전망 변화 → data/steo.json
// 원자료: https://www.eia.gov/outlooks/steo/xls/STEO_m.xlsx (최신) · /archives/{mon}{yy}_base.xlsx (과거 발간본). 표 3a(수급)·표 2(가격), 월간.
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';
const UA={'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0 Safari/537.36','Accept':'*/*','Accept-Language':'en-US,en;q=0.9','Referer':'https://www.eia.gov/outlooks/steo/data.php'};
const MON=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
let XL;function sheetjs(){if(XL)return XL;const p=path.join(path.dirname(fileURLToPath(import.meta.url)),'dist','xlsx.min.js');const ctx={};ctx.self=ctx;ctx.window=ctx;vm.createContext(ctx);vm.runInContext(fs.readFileSync(p,'utf8'),ctx);return XL=ctx.XLSX;}
export const steoUrl=v=>v?`https://www.eia.gov/outlooks/steo/archives/${MON[+v.slice(5,7)-1]}${v.slice(2,4)}_base.xlsx`:'https://www.eia.gov/outlooks/steo/xls/STEO_m.xlsx';
const KEYS={prod:'papr_world',opec:'papr_opec',nonopec:'papr_nonopec',cons:'patc_world',oecdCons:'patc_oecd',nonoecdCons:'patc_non_oecd',chinaCons:'patc_ch',usCons:'patc_us',draw:'t3_stchange_world',oecdStock:'pasc_oecd_t3',usStock:'pasc_us',wti:'WTIPUUS',brent:'BREPUUS'};
// 시트 행 배열(2차원) → {months:['2022-01',…], s:{code:[…]}}. 3행=연도(각 해 1월 칸에만), 4행=월 이름
export function parseSteoSheet(rows){const yr=rows[2],mo=rows[3],months=[];let y=null;for(let c=2;c<mo.length;c++){if(Number.isFinite(+yr[c])&&+yr[c]>1990)y=+yr[c];const m=MON.indexOf(String(mo[c]||'').slice(0,3).toLowerCase());months.push(y&&m>=0?`${y}-${String(m+1).padStart(2,'0')}`:null);}
 const s={};for(const r of rows.slice(4)){const k=r[0];if(typeof k!=='string'||s[k])continue;s[k]=months.map((_,i)=>{const v=r[i+2];return typeof v==='number'&&Number.isFinite(v)?v:null;});}
 const rel=String(rows[3][0]||'');const d=new Date(rel+' UTC');return {months,s,release:isNaN(d)?null:d.toISOString().slice(0,10)};}
export function parseSteo(buf){const X=sheetjs(),wb=X.read(buf,{type:'buffer'});const g=n=>parseSteoSheet(X.utils.sheet_to_json(wb.Sheets[n],{header:1,defval:null}));const a=g('3atab'),p=g('2tab');
 if(!a.s.papr_world||!p.s.WTIPUUS)throw Error('STEO 표 3a/2 형식 변경');const o={release:a.release,months:a.months,s:{}};for(const [k,c] of Object.entries(KEYS)){const src=a.s[c]?a:p;o.s[k]=o.months.map(m=>{const i=src.months.indexOf(m);return i<0?null:src.s[c][i];});}
 /* 재고 증감 = 생산 − 소비 (EIA 표의 net withdrawals와 부호 반대, +면 재고 증가·공급 과잉) */o.s.bal=o.months.map((_,i)=>o.s.prod[i]!=null&&o.s.cons[i]!=null?o.s.prod[i]-o.s.cons[i]:null);return o;}
const r2=(v,d=2)=>v==null?null:Math.round(v*10**d)/10**d;
const days=m=>new Date(Date.UTC(+m.slice(0,4),+m.slice(5,7),0)).getUTCDate();
// 기간 평균(일수 가중), 재고는 기말값. sel = 달 필터
export function steoAgg(o,sel){const ix=o.months.map((m,i)=>sel(m)?i:-1).filter(i=>i>=0);if(!ix.length)return null;const avg=k=>{let a=0,n=0;for(const i of ix){const v=o.s[k][i];if(v==null)return null;a+=v*days(o.months[i]);n+=days(o.months[i]);}return a/n;};const end=k=>o.s[k][ix.at(-1)];
 const r={prod:r2(avg('prod')),opec:r2(avg('opec')),nonopec:r2(avg('nonopec')),cons:r2(avg('cons')),oecdCons:r2(avg('oecdCons')),nonoecdCons:r2(avg('nonoecdCons')),bal:r2(avg('bal')),oecdStock:r2(end('oecdStock'),0),usStock:r2(end('usStock'),0),wti:r2(avg('wti')),brent:r2(avg('brent'))};return r.prod==null&&r.wti==null?null:r;}
const qOf=m=>`${Math.ceil(+m.slice(5,7)/3)}Q${m.slice(2,4)}`;
export function steoSummary(o,v){const years=[...new Set(o.months.map(m=>m.slice(0,4)))],qs=[...new Set(o.months.map(qOf))];const y={},q={};for(const k of years){const a=steoAgg(o,m=>m.startsWith(k));if(a&&o.months.filter(m=>m.startsWith(k)).length===12)y[k]=a;}for(const k of qs){const a=steoAgg(o,m=>qOf(m)===k);if(a&&o.months.filter(m=>qOf(m)===k).length===3)q[k]={wti:a.wti,brent:a.brent,bal:a.bal,prod:a.prod,cons:a.cons};}return {v,release:o.release,y,q};}
async function get(v){let err;for(let i=0;i<2;i++){try{const r=await fetch(steoUrl(v),{headers:UA,signal:AbortSignal.timeout(120000)});if(!r.ok)throw Error('EIA STEO HTTP '+r.status+' '+(v||'latest'));const b=Buffer.from(await r.arrayBuffer());if(b.length<2e5||b[0]!==0x50)throw Error('EIA STEO 응답이 xlsx 아님 '+(v||'latest'));return parseSteo(b);}catch(e){err=e;}}throw err;}
// 최신본 + 과거 발간본(back개월). 이미 저장된 빈티지는 재사용(발간본은 확정 후 불변)
export async function fetchSteo(prev,{back=24}={}){const cur=await get(null);if(!cur.release)throw Error('STEO 발간일 인식 실패');const v0=cur.release.slice(0,7);const have=new Map((prev?.vintages||[]).map(x=>[x.v,x]));const vint=[steoSummary(cur,v0)],errors=[];
 let [Y,M]=v0.split('-').map(Number);const want=[];for(let i=1;i<=back;i++){M--;if(!M){M=12;Y--;}want.push(`${Y}-${String(M).padStart(2,'0')}`);}
 for(let i=0;i<want.length;i+=4)await Promise.all(want.slice(i,i+4).map(async v=>{if(have.has(v)&&have.get(v).y){vint.push(have.get(v));return;}try{vint.push(steoSummary(await get(v),v));}catch(e){errors.push(v+': '+e.message);}}));
 vint.sort((a,b)=>a.v<b.v?-1:1);const fcFrom=v0;const MK=['prod','opec','nonopec','cons','bal','oecdStock','usStock','wti','brent'];const row=(o,k)=>o.months.map((m,i)=>o.s[k][i]==null?null:{date:m+'-01',value:r2(o.s[k][i],k.endsWith('Stock')?1:3)}).filter(Boolean);
 /* 최신본은 4년 전 1월부터라, 그 이전 달은 2년 전 발간본에서 보충(hist, 한 번 받으면 재사용) */let hist=prev?.hist&&prev.hist.before===cur.months[0]?prev.hist:null;if(!hist){try{const o=await get(want.at(-1));hist={before:cur.months[0],from:want.at(-1),rows:Object.fromEntries(MK.map(k=>[k,row(o,k).filter(r=>r.date.slice(0,7)<cur.months[0])]))};}catch(e){errors.push('과거 구간: '+e.message);}}
 const ser=k=>[...(hist?.rows?.[k]||[]),...row(cur,k)];
 return {at:new Date().toISOString(),release:cur.release,v:v0,fcFrom,errors,hist,monthly:Object.fromEntries(MK.map(k=>[k,ser(k)])),vintages:vint};}
export async function collectSteo(dataDir){const f=path.join(dataDir,'steo.json');let prev=null;try{prev=JSON.parse(await fsp.readFile(f,'utf8'));}catch{}const o=await fetchSteo(prev);await fsp.writeFile(f,JSON.stringify(o));return o.vintages;}
// 대시보드 payload: 차트용 계열(ext 'oilBal.xxx') + 연간 표 + 발간월별 전망 변화 + 기관별 유가 전망(수기 data/oil-consensus.json) 병합
export function steoPayload(S,C){if(!S?.vintages?.length)return {error:'STEO 미수집',series:{}};const L=S.vintages.at(-1),yrs=Object.keys(L.y).filter(y=>+y>=2024);const fy=yrs.filter(y=>y>=S.v.slice(0,4));
 const vs=(y,k)=>S.vintages.filter(v=>v.y?.[y]?.[k]!=null&&v.release).map(v=>({date:v.release,value:v.y[y][k]}));const series={};const cut=S.fcFrom+'-01';for(const [k,R] of Object.entries(S.monthly)){if(k==='bal'){series.bal=R.filter(r=>r.date<cut);series.balF=R.filter(r=>r.date>=cut);continue;}const A=R.filter(r=>r.date<cut);series[k]=A;series[k+'F']=[...A.slice(-1),...R.filter(r=>r.date>=cut)];}for(const y of fy)for(const k of ['bal','brent','wti','prod','cons','oecdStock'])series[k+'V'+y.slice(2)]=vs(y,k);
 const P=['4Q26','1Q27','2Q27','3Q27','4Q27','1Q28','2Q28','2026','2027','2028'];const pv=(k,p)=>/Q/.test(p)?L.q?.[p]?.[k]:L.y?.[p]?.[k];
 const eia=k=>({inst:'EIA (STEO)',d:S.release,src:'EIA STEO '+S.v,u:'https://www.eia.gov/outlooks/steo/',auto:true,v:Object.fromEntries(P.map(p=>[p,pv(k,p)]).filter(x=>x[1]!=null))});
 const rows=k=>[eia(k),...((C?.rows||[]).filter(r=>!/^EIA/.test(r.inst)&&((r[k]&&Object.keys(r[k]).length)||r.memo?.[k])).sort((a,b)=>a.d<b.d?1:-1).map(r=>({inst:r.inst,d:r.d,src:r.src,u:r.u,basis:r.basis,memo:r.memo?.[k]||'',v:r[k]||{}})))];
 const med=R=>Object.fromEntries(P.map(p=>{const a=R.map(r=>r.v[p]).filter(v=>v!=null).sort((x,y)=>x-y);return [p,a.length>=3?{n:a.length,med:r2(a.length%2?a[(a.length-1)/2]:(a[a.length/2-1]+a[a.length/2])/2,1),lo:a[0],hi:a.at(-1)}:null];}));
 const W=rows('wti'),B=rows('brent');const prev=S.vintages.at(-2);
 return {release:S.release,v:S.v,at:S.at,fcFrom:S.fcFrom,years:yrs,fy,annual:Object.fromEntries(yrs.map(y=>[y,L.y[y]])),prevAnnual:prev?Object.fromEntries(yrs.map(y=>[y,prev.y?.[y]||null])):null,prevV:prev?.v,quarters:L.q,vintages:S.vintages.slice(-13).map(v=>({v:v.v,release:v.release,y:Object.fromEntries(fy.map(y=>[y,v.y?.[y]||null]))})),periods:P,consensus:{asOf:C?.asOf||null,note:C?.note||'',wti:W,brent:B,wtiMed:med(W),brentMed:med(B)},other:C?.agencies||[],series};}
