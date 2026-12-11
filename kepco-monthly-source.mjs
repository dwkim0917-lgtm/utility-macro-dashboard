// 2026-12-11 한전 전력통계월보(www.kepco.co.kr 자료실 › 전력통계 › 전력통계월보) XLSX → 월별 계약종별 판매단가·판매량, 평균 구입단가
//  월보는 2025-05호(제559호)부터 XLSX 첨부. 호마다 전년 같은 달~당월 13개월치 월별 행이 있어 559호 이후 전부 읽으면 2024-05~ 월별 계열이 된다.
//  표 18(계약종별 판매량, MWh) · 18-2(계약종별 판매수입, 백만원) → 판매단가 = 수입 ÷ 판매량 (원/kWh). 표 12(전력구입실적 종합)는 당월 구입단가.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';

const BASE='https://www.kepco.co.kr';
const LIST=BASE+'/home/customer/library/electricity-statistics/monthly-stats/boardList.do';
const VIEW=BASE+'/home/customer/library/electricity-statistics/monthly-stats/boardView.do';
const DL=BASE+'/c2r/FileDownload.do';
export const KEPCO_MONTHLY_URL=LIST;
const UA={'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0 Safari/537.36'};
const SRC='한전 전력통계월보 · 계약종별 판매수입÷판매량';
// 열 순서(표 18·18-2): 주택용, 일반용, 교육용, 산업용, 농사용, 가로등, 심야, 계 — 각 값 뒤에 증감률 열
export const SEG=[['res','주택용'],['com','일반용'],['edu','교육용'],['ind','산업용'],['agr','농사용'],['str','가로등'],['night','심야'],['avg','계']];
export const PRICE_IDS=['res','com','edu','ind','agr','avg'].map(k=>'kpm_price_'+k);
export const SALES_IDS=['res','com','ind','avg'].map(k=>'kpm_sales_'+k);

let XL=null;
function sheetjs(){if(XL)return XL;const p=path.join(path.dirname(fileURLToPath(import.meta.url)),'dist','xlsx.min.js');const ctx={};ctx.self=ctx;ctx.window=ctx;vm.createContext(ctx);vm.runInContext(fs.readFileSync(p,'utf8'),ctx);return XL=ctx.XLSX;}
const sq=s=>String(s??'').replace(/\s+/g,'');
// 행 라벨 → 'YYYY-MM' (월 행만). 숫자 2026.1 = 10월, 2026.01 = 1월. '2026.01~10'·'2025' 같은 누계·연간 행은 제외
export function monthKey(v){if(v==null)return null;if(typeof v==='number'){const y=Math.floor(v);const m=Math.round((v-y)*100);return y>1990&&m>=1&&m<=12?`${y}-${String(m).padStart(2,'0')}`:null;}
 const s=String(v).trim();const m=s.match(/^(\d{4})\.(\d{1,2})$/);if(!m)return null;let mo=+m[2];if(m[2].length===1)mo*=10;/* '2026.1' 문자열도 10월 */return mo>=1&&mo<=12?`${m[1]}-${String(mo).padStart(2,'0')}`:null;}
function segTable(rows){/* 머리행에서 계약종 열 위치 */const h=rows.findIndex(r=>r&&r.some(c=>sq(c)==='주택용'));if(h<0)throw Error('계약종 머리행 없음');const col={};rows[h].forEach((c,i)=>{const k=SEG.find(([,nm])=>sq(c)===nm);if(k&&col[k[0]]==null)col[k[0]]=i;});
 const out=new Map();for(const r of rows.slice(h+1)){const mk=monthKey(r?.[0]);if(!mk)continue;const o={};for(const [k] of SEG){const v=Number(r[col[k]]);if(col[k]!=null&&Number.isFinite(v))o[k]=v;}out.set(mk,o);}return out;}
const sheetBy=(wb,re)=>{const n=wb.SheetNames.find(s=>re.test(s.replace(/\s+/g,'')));if(!n)throw Error('시트 없음: '+re);return n;};
// 표 12: 당월 '평균 (RPS 포함)'·'평균 (RPS 제외)' 구입단가 (원/kWh). 머리행의 첫 '월' 열 쌍 = [전년 당월, 전년 누계, 금년 당월, 금년 누계]
function purchaseRow(rows,label){const r=rows.find(x=>x&&x.some(c=>sq(c).startsWith(label)));if(!r)return null;const nums=r.filter(c=>typeof c==='number');return nums.length>=4?nums[2]:null;}
export function parseKepcoMonthlyXlsx(buf,{issue}={}){const X=sheetjs();const wb=X.read(buf,{type:'buffer'});const rows=n=>X.utils.sheet_to_json(wb.Sheets[n],{header:1,raw:true,defval:null});
 const vol=segTable(rows(sheetBy(wb,/^18\.계약종별판매/))),rev=segTable(rows(sheetBy(wb,/^18-2\.계약종별판매수입/)));
 const months=[...vol.keys()].filter(m=>rev.has(m)).sort();if(months.length<6)throw Error('월보 월 행 부족: '+months.length);
 const out={months,price:{},sales:{},purchase:null,issue};
 for(const m of months){const v=vol.get(m),r=rev.get(m);out.price[m]={};out.sales[m]={};for(const [k] of SEG){if(v[k]>0&&r[k]>0)out.price[m][k]=Math.round(r[k]/v[k]*1000*100)/100;/* 백만원/MWh ×1000 = 원/kWh */if(v[k]>0)out.sales[m][k]=Math.round(v[k]/1000*10)/10;/* MWh→GWh */}}
 try{const p=rows(sheetBy(wb,/^12\.전력거래실적종합/));out.purchase={month:months.at(-1),rpsIn:purchaseRow(p,'평균(RPS포함)'),rpsEx:purchaseRow(p,'평균(RPS제외)')};}catch{}
 return out;}
export function kepcoMonthlyRows(parsed,{url=KEPCO_MONTHLY_URL,at=new Date().toISOString()}={}){const rows=[];const src=SRC+(parsed.issue?` (${parsed.issue})`:'');
 for(const m of parsed.months){const d=m+'-01',P=parsed.price[m],S=parsed.sales[m];
  for(const id of PRICE_IDS){const k=id.slice(10);if(P[k]!=null)rows.push({id,date:d,value:P[k],source:src,url,collectedAt:at});}
  for(const id of SALES_IDS){const k=id.slice(10);if(S[k]!=null)rows.push({id,date:d,value:S[k],source:'한전 전력통계월보 · 계약종별 판매량'+(parsed.issue?` (${parsed.issue})`:''),url,collectedAt:at});}
  if(P.avg!=null)rows.push({id:'tariff',date:d,value:P.avg,source:'한전 전력통계월보',url,collectedAt:at});}
 const pu=parsed.purchase;if(pu?.rpsIn>0)rows.push({id:'kpm_purchase',date:pu.month+'-01',value:Math.round(pu.rpsIn*100)/100,source:'한전 전력통계월보 · 전력구입실적 종합',url,collectedAt:at});if(pu?.rpsEx>0)rows.push({id:'kpm_purchase_ex',date:pu.month+'-01',value:Math.round(pu.rpsEx*100)/100,source:'한전 전력통계월보 · 전력구입실적 종합',url,collectedAt:at});
 return rows;}

async function post(url,body,ms=60000){let err;for(let i=0;i<3;i++){try{const r=await fetch(url,{method:'POST',headers:{...UA,'Content-Type':'application/x-www-form-urlencoded'},body,signal:AbortSignal.timeout(ms)});if(!r.ok)throw Error('KEPCO HTTP '+r.status+' '+url);return r;}catch(e){err=e;await new Promise(r=>setTimeout(r,2000*(i+1)));}}throw err;}
// 게시판 1쪽(최근 12건) → [{boardNo,title,issue,xlsx:{fileNo,fileSeq}}] (XLSX 있는 월보만, 최신 순)
export async function listKepcoIssues({limit=12,from}={}){let h='';for(let i=0;i<3&&!/fn_Detail/.test(h);i++){try{h=await (await fetch(LIST,{headers:UA,signal:AbortSignal.timeout(60000)})).text();}catch{}}if(!/fn_Detail/.test(h))throw Error('월보 게시판 목록 없음');const nos=[...new Set([...h.matchAll(/fn_Detail\('159','(\d+)'\)/g)].map(m=>+m[1]))];
 // 1쪽 밖의 과거 호(백필용): from 지정 시 boardNo를 from까지 내려가며 확인
 if(from)for(let n=Math.min(...nos)-1;n>=from;n--)nos.push(n);
 const out=[];for(const n of nos.slice(0,from?undefined:limit)){const v=await (await post(VIEW,`boardMngNo=159&boardNo=${n}`)).text();const title=(v.match(/detail-top-title">([^<]*)/)||[])[1]?.trim()||'';
  const f=[...v.matchAll(/file_icon_(\w+)\.svg[\s\S]{0,1200}?fn_fileDownloadHandler\('([^']*)','([^']*)'\)/g)].find(m=>m[1]==='xlsx');
  if(f&&/월보/.test(title))out.push({boardNo:n,title,issue:(title.match(/제\d+호/)||[''])[0],xlsx:{fileNo:f[2],fileSeq:f[3]}});await new Promise(r=>setTimeout(r,250));}
 return out;}
export async function downloadKepcoXlsx(x){let err;for(let i=0;i<3;i++){try{const r=await post(DL,new URLSearchParams({fileNo:x.fileNo,fileSeq:x.fileSeq}).toString(),180000);const b=Buffer.from(await r.arrayBuffer());if(b[0]!==0x50||b[1]!==0x4b)throw Error('XLSX 아님('+b.length+'B)');return b;}catch(e){err=e;}}throw err;}
// 기본: 최근 2개 호(당월 신규 + 직전 호 정정분). all=true면 1쪽 전체(약 1년), from=264면 XLSX 첫 호(2025-05)까지
export async function fetchKepcoMonthly({issues=2,from}={}){const list=(await listKepcoIssues({limit:from?12:issues,from})).slice(0,from?undefined:issues);if(!list.length)throw Error('월보 XLSX 게시물 없음');
 /* 오래된 호부터 넣어 같은 달은 최신 호 값이 남게 */const rows=[];for(const it of list.reverse()){const p=parseKepcoMonthlyXlsx(await downloadKepcoXlsx(it.xlsx),{issue:it.issue});rows.push(...kepcoMonthlyRows(p));}
 // 같은 (id,date)는 마지막(최신 호) 값만
 const m=new Map();for(const r of rows)m.set(r.id+'|'+r.date,r);return [...m.values()].map(r=>({...r,source:r.source.replace(/ \(제\d+호\)$/,'')}));}
