// 2026-12-02 지역난방공사 열판매·열생산(DART 정기보고서) + 서울 연평균기온·난방도일(Open-Meteo) — 열판매와 기온 상관 분석용
// DART 키는 환경변수 DART_API_KEY 로만 읽는다(코드·로그에 쓰지 않음). 키가 없으면 작업 실패 처리 → 기존 데이터 유지.
import zlib from 'node:zlib';
export const KDHC_CORP='00159698';
const DART='https://opendart.fss.or.kr/api';
export const dartViewer=no=>`https://dart.fss.or.kr/dsaf001/main.do?rcpNo=${no}`;
// 최소 ZIP 해제(DART document.xml 응답): 중앙 디렉터리 → 로컬 헤더 → deflate
export function unzip(buf){const out={};let e=buf.length-22;while(e>=0&&buf.readUInt32LE(e)!==0x06054b50)e--;if(e<0)throw Error('ZIP 아님');let p=buf.readUInt32LE(e+16);const n=buf.readUInt16LE(e+10);
 for(let i=0;i<n;i++){const m=buf.readUInt16LE(p+10),cs=buf.readUInt32LE(p+20),fl=buf.readUInt16LE(p+28),xl=buf.readUInt16LE(p+30),cl=buf.readUInt16LE(p+32),lo=buf.readUInt32LE(p+42);const name=buf.slice(p+46,p+46+fl).toString();
  const d=lo+30+buf.readUInt16LE(lo+26)+buf.readUInt16LE(lo+28);const raw=buf.slice(d,d+cs);out[name]=m===8?zlib.inflateRawSync(raw):raw;p+=46+fl+xl+cl;}return out;}
// 2019년 이전 보고서는 선언(utf-8)과 달리 EUC-KR로 저장된 경우가 있음
export const decode=b=>{const u=b.toString('utf8');return (u.match(/�/g)||[]).length>50?new TextDecoder('euc-kr').decode(b):u;};
export const toText=xml=>xml.replace(/&cr;/g,' ').replace(/<[^>]+>/g,'|').replace(/&nbsp;|&#160;/g,' ').replace(/\s+/g,' ').replace(/(\| ?)+/g,'|');
const num=s=>Number(String(s).replace(/,/g,''));
// 본문 → 열판매량(사업보고서 MD&A 문장), 열 생산실적 합계(연초 누적)
export function parseKdhcReport(t,period){const r={period,sales:null,prevSales:null,prodYtd:null,prodPrevYear:null};
 const m=t.match(/열판매량은 전년도 ([\d,]+)\s*천\s*Gcal 대비 [\d.]+\s*% (?:증가|감소)한 ([\d,]+)\s*천\s*Gcal/);if(m){r.prevSales=num(m[1]);r.sales=num(m[2]);}
 const i=t.search(/생산실적 ?\|\(단위 ?: ?천 ?Gcal\)/);
 if(i>=0){const sec=t.slice(i,i+3000).split('(2)')[0];const tot=sec.match(/\|합 ?계\|\s*([\d,]+)\s*\|\s*([\d,]+)\s*\|/);if(tot){r.prodYtd=num(tot[1]);r.prodPrevYear=num(tot[2]);}}
 return r;}
export async function fetchKdhcHeat(key,{known=new Set(),from='20160101'}={}){if(!key)throw Error('DART_API_KEY 환경변수 없음 — 로컬 수집 또는 저장소 비밀값 설정 필요');
 const L=await (await fetch(`${DART}/list.json?crtfc_key=${key}&corp_code=${KDHC_CORP}&bgn_de=${from}&pblntf_ty=A&page_count=100`,{signal:AbortSignal.timeout(30000)})).json();if(L.status!=='000')throw Error('DART list '+L.status+' '+L.message);
 const by=new Map();for(const x of L.list){const pm=x.report_nm.match(/(사업|반기|분기)보고서 \((\d{4})\.(\d{2})\)/);if(!pm)continue;const per=pm[2]+'-'+pm[3];if(!by.has(per))by.set(per,[]);by.get(per).push(x);}
 const out=[];
 for(const [per,xs] of [...by.entries()].sort()){if(known.has(per))continue;let r=null,x=null;
  for(const cand of xs.sort((a,c)=>c.rcept_no.localeCompare(a.rcept_no))){/* 정정본 우선, 해당 표가 없으면 원본 */
   const b=Buffer.from(await (await fetch(`${DART}/document.xml?crtfc_key=${key}&rcept_no=${cand.rcept_no}`,{signal:AbortSignal.timeout(60000)})).arrayBuffer());let files;try{files=unzip(b);}catch{continue;}
   const main=Object.entries(files).sort((a,c)=>c[1].length-a[1].length)[0];const p=parseKdhcReport(toText(decode(main[1])),per);await new Promise(s=>setTimeout(s,300));if(p.prodYtd!=null||p.sales!=null){r=p;x=cand;break;}}
  if(!r)continue;const url=dartViewer(x.rcept_no);const y=+per.slice(0,4),mo=+per.slice(5);const end=`${per}-${mo===3||mo===12?'31':'30'}`;
  if(r.sales!=null){out.push({id:'kdhc_heat_sales',date:`${y}-12-31`,value:r.sales,source:'DART 사업보고서 MD&A · 열판매량(천Gcal)',url});out.push({id:'kdhc_heat_sales',date:`${y-1}-12-31`,value:r.prevSales,source:'DART 사업보고서 MD&A · 열판매량(천Gcal, 전년)',url});}
  if(r.prodYtd!=null)out.push({id:'kdhc_heat_prod_ytd',date:end,value:r.prodYtd,source:'DART 정기보고서 · 열 생산실적 합계(천Gcal, 연초 누적)',url});}
 // 같은 연도는 해당 연도 사업보고서 값 우선(이듬해 보고서의 '전년' 값은 그 연도 보고서가 없을 때만 사용)
 const own=new Set(out.filter(r=>r.id==='kdhc_heat_sales'&&!r.source.includes('전년')).map(r=>r.date));
 return out.filter(r=>!(r.id==='kdhc_heat_sales'&&r.source.includes('전년')&&own.has(r.date)));}
// 연초 누적 → 분기 값
export function deriveQuarterly(ytd){const by=new Map(ytd.map(r=>[r.date.slice(0,7),r.value]));const out=[];for(const [m,v] of [...by.entries()].sort()){const mo=+m.slice(5),y=m.slice(0,4);const prev=mo===3?0:by.get(`${y}-${String(mo-3).padStart(2,'0')}`);if(prev==null)continue;const end=`${m}-${mo===3||mo===12?'31':'30'}`;out.push({id:'kdhc_heat_prod_q',date:end,value:v-prev,source:'자체 산출 · DART 열 생산실적 누적 차분',url:'https://opendart.fss.or.kr'});}return out;}
// 서울 일평균기온(Open-Meteo ERA5) → 연평균·난방도일(기준 18°C), 완결 연도만
export async function fetchSeoulAnnual(from=2010){const end=new Date(Date.now()-6*864e5).toISOString().slice(0,10);const url=`https://archive-api.open-meteo.com/v1/archive?latitude=37.5665&longitude=126.9780&start_date=${from}-01-01&end_date=${end}&daily=temperature_2m_mean&timezone=Asia%2FSeoul`;
 const r=await fetch(url,{signal:AbortSignal.timeout(60000)});if(!r.ok)throw Error('Open-Meteo HTTP '+r.status);const j=await r.json();return annualTemp(j.daily.time,j.daily.temperature_2m_mean);}
export function annualTemp(time,temp){const acc={};time.forEach((d,i)=>{const v=temp[i];if(v==null)return;const y=d.slice(0,4);(acc[y]||={n:0,s:0,hdd:0});acc[y].n++;acc[y].s+=v;acc[y].hdd+=Math.max(0,18-v);});const out=[];const src='Open-Meteo ERA5 재분석 · 서울 일평균기온',url='https://open-meteo.com/en/docs/historical-weather-api';
 for(const [y,a] of Object.entries(acc)){if(a.n<360)continue;out.push({id:'seoul_temp_annual',date:`${y}-12-31`,value:Math.round(a.s/a.n*100)/100,source:src,url},{id:'seoul_hdd_annual',date:`${y}-12-31`,value:Math.round(a.hdd),source:src+' · 난방도일(18°C 기준)',url});}
 if(out.length<4)throw Error('기온 연간 집계 부족');return out;}
// 2026-12-02 월평균 기온(서울) — 겨울(12·1·2월) 분석용
export function monthlyTemp(time,temp){const acc={};time.forEach((d,i)=>{const v=temp[i];if(v==null)return;const m=d.slice(0,7);(acc[m]||={n:0,s:0,hdd:0});acc[m].n++;acc[m].s+=v;acc[m].hdd+=Math.max(0,18-v);});const out=[];const src='Open-Meteo ERA5 재분석 · 서울 일평균기온',url='https://open-meteo.com/en/docs/historical-weather-api';
 for(const [m,a] of Object.entries(acc)){if(a.n<27)continue;out.push({id:'seoul_temp_m',date:m+'-01',value:Math.round(a.s/a.n*100)/100,source:src,url},{id:'seoul_hdd_m',date:m+'-01',value:Math.round(a.hdd),source:src+' · 난방도일(18°C)',url});}return out;}
export async function fetchSeoulTemps(from=2010){const end=new Date(Date.now()-6*864e5).toISOString().slice(0,10);const url=`https://archive-api.open-meteo.com/v1/archive?latitude=37.5665&longitude=126.9780&start_date=${from}-01-01&end_date=${end}&daily=temperature_2m_mean&timezone=Asia%2FSeoul`;
 const r=await fetch(url,{signal:AbortSignal.timeout(60000)});if(!r.ok)throw Error('Open-Meteo HTTP '+r.status);const j=await r.json();return [...annualTemp(j.daily.time,j.daily.temperature_2m_mean),...monthlyTemp(j.daily.time,j.daily.temperature_2m_mean)];}
// 지역난방공사 월별 열생산량(공공데이터포털 kdhcHeatProd2/heatProd2, 지사·설비 합계) — 키: 환경변수 DATA_GO_KR_KEY 또는 로컬 키 파일(출력·저장 안 함)
export const DGK_FILE='C:/Users/park jiyeon/Desktop/김동욱/공공데이터포털 API.txt';
export function parseHeatProdXml(xml){const err=xml.match(/<returnAuthMsg>([^<]*)/)||xml.match(/<resultMsg>([^<]*)/);const items=[...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(m=>{const g=k=>(m[1].match(new RegExp(`<${k}>([^<]*)</${k}>`))||[])[1];return {ym:g('yyyymm'),qty:Number(g('prodQty')),unit:g('prodUnit'),branch:g('branchName'),fac:g('facTypeCd')};});
 const total=Number((xml.match(/<totalCount>(\d+)/)||[])[1]||0);return {items,total,err:items.length?null:(err?err[1]:null)};}
export async function fetchKdhcHeatMonthly(key,from=2013){if(!key)throw Error('공공데이터포털 키 없음(DATA_GO_KR_KEY)');const now=new Date();const sum={};
 for(let y=from;y<=now.getFullYear();y++){let page=1;for(;;){const u=`https://apis.data.go.kr/B550373/kdhcHeatProd2/heatProd2?serviceKey=${encodeURIComponent(key)}&pageNo=${page}&numOfRows=1000&startDate=${y}01&endDate=${y}12`;const r=await fetch(u,{signal:AbortSignal.timeout(60000)});const x=parseHeatProdXml(await r.text());
   if(x.err&&!x.items.length){if(/등록되지 않은|NOT_REGISTERED|SERVICE_KEY/i.test(x.err))throw Error('공공데이터포털: 이 API 활용신청 필요('+x.err+')');break;}
   for(const it of x.items){if(!/^\d{6}$/.test(it.ym)||!Number.isFinite(it.qty))continue;const k=it.ym.slice(0,4)+'-'+it.ym.slice(4)+'-01';sum[k]=(sum[k]||0)+it.qty*(/^Gcal$/i.test(it.unit||'Gcal')?1:1000);}
   if(page*1000>=x.total)break;page++;}await new Promise(s=>setTimeout(s,300));}
 const out=Object.entries(sum).map(([d,v])=>({id:'kdhc_heat_prod_m',date:d,value:Math.round(v/100)/10,source:'공공데이터포털 · 지역난방공사 열생산량(지사·설비 합계, 천Gcal)',url:'https://www.data.go.kr/data/15157868/openapi.do'}));if(!out.length)throw Error('월별 열생산 응답 없음');return out;}
// 2026-12-11 서울 일평균기온(최근 약 14개월) · 1991~2020 평년(ERA5, 같은 격자) · 향후 16일 예보 — 겨울 월(12·1·2·3월) 진행 중 기온 비교와 열판매 영향 추정용
const OM_SRC='Open-Meteo ERA5 재분석 · 서울 일평균기온',OM_URL='https://open-meteo.com/en/docs/historical-weather-api';
export function seoulDailyRows(time,temp,{keepDays=430,today=new Date().toISOString().slice(0,10)}={}){const out=[];const cut=new Date(Date.parse(today)-keepDays*864e5).toISOString().slice(0,10);
 // 평년: 1991~2020 같은 달·일 평균을 ±7일 이동평균(윤일 포함 2000년 날짜로 기록), 월 평년 기온·난방도일 = 30년 월값 평균
 const doy={},mon={};time.forEach((d,i)=>{const v=temp[i];if(v==null)return;const y=+d.slice(0,4);if(d>=cut&&d<today)out.push({id:'seoul_temp_d',date:d,value:Math.round(v*10)/10,source:OM_SRC,url:OM_URL});if(y<1991||y>2020)return;const md=d.slice(5);(doy[md]||={s:0,n:0});doy[md].s+=v;doy[md].n++;const ym=d.slice(0,7);(mon[ym]||={s:0,n:0,h:0});mon[ym].s+=v;mon[ym].n++;mon[ym].h+=Math.max(0,18-v);});
 const keys=Object.keys(doy).sort();if(keys.length<360)throw Error('평년 산출용 일자료 부족');const base=keys.map(k=>doy[k].s/doy[k].n);
 keys.forEach((k,i)=>{let s=0,n=0;for(let j=-7;j<=7;j++){const v=base[(i+j+keys.length)%keys.length];s+=v;n++;}out.push({id:'seoul_temp_norm',date:'2000-'+k,value:Math.round(s/n*100)/100,source:'자체 산출 · ERA5 서울 1991~2020 평년(±7일 평활)',url:OM_URL});});
 const bm={};for(const [ym,a] of Object.entries(mon)){if(a.n<27)continue;const m=ym.slice(5);(bm[m]||={t:0,h:0,n:0});bm[m].t+=a.s/a.n;bm[m].h+=a.h;bm[m].n++;}
 for(const [m,a] of Object.entries(bm))out.push({id:'seoul_temp_norm_m',date:`2000-${m}-01`,value:Math.round(a.t/a.n*100)/100,source:'자체 산출 · ERA5 서울 1991~2020 월 평년',url:OM_URL},{id:'seoul_hdd_norm_m',date:`2000-${m}-01`,value:Math.round(a.h/a.n),source:'자체 산출 · ERA5 서울 1991~2020 월 평년 난방도일',url:OM_URL});
 return out;}
export async function fetchSeoulDaily(){const today=new Date(Date.now()+9*3600e3).toISOString().slice(0,10);const end=new Date(Date.now()-3*864e5).toISOString().slice(0,10);
 const a=await (await fetch(`https://archive-api.open-meteo.com/v1/archive?latitude=37.5665&longitude=126.9780&start_date=1991-01-01&end_date=${end}&daily=temperature_2m_mean&timezone=Asia%2FSeoul`,{signal:AbortSignal.timeout(120000)})).json();
 if(!a.daily)throw Error('Open-Meteo archive 응답 없음');const rows=seoulDailyRows(a.daily.time,a.daily.temperature_2m_mean,{today});const have=new Set(rows.filter(r=>r.id==='seoul_temp_d').map(r=>r.date));
 // 최근 며칠(재분석 미확정)·향후 16일: 예보 API(best_match). 지난 날은 관측 기반 분석값, 오늘 이후는 예보
 const f=await (await fetch(`https://api.open-meteo.com/v1/forecast?latitude=37.5665&longitude=126.9780&daily=temperature_2m_mean&past_days=10&forecast_days=16&timezone=Asia%2FSeoul`,{signal:AbortSignal.timeout(60000)})).json();
 const fc=[];if(f.daily)f.daily.time.forEach((d,i)=>{const v=f.daily.temperature_2m_mean[i];if(v==null||have.has(d))return;if(d<today)rows.push({id:'seoul_temp_d',date:d,value:Math.round(v*10)/10,source:'Open-Meteo 예보모델 분석값 · 서울 일평균기온(ERA5 확정 전)',url:'https://open-meteo.com/en/docs'});else fc.push({date:d,value:Math.round(v*10)/10});});
 /* 예보(오늘 이후)는 관측 저장소에 넣지 않고 data/seoul-forecast.json 으로 */return {rows,fc:{at:new Date().toISOString(),source:'Open-Meteo 예보(best_match) · 서울 일평균기온',rows:fc}};}
