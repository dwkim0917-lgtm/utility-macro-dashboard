// 2026-12-11 한국 태양광 밸류체인 수출입(관세청 수출입무역통계 tradedata.go.kr, HSK 10단위, 월) — 키 불필요
//  모듈 8541430000 · 셀 8541420000 (HS2022, 2022-01~) ← 2021년 이전 8541409022(모듈)·8541409021(셀) (HS2017 세번, 명칭 대응은 추정)
//  태양전지 제조용 웨이퍼 3818002010 · 잉곳/브릭 2804611010 · 기타(폴리실리콘 등) 2804611090 (2018~)
//  단위: 금액 천달러 → 백만달러, 중량 톤. 수리일(acptDd) 기준 확정치 — 매월 15일 전후 전월분 공표
const URL_='https://tradedata.go.kr/cts/hmpg/retrieveTrade.do';
export const SOLAR_TRADE_URL='https://tradedata.go.kr/cts/index.do';
export const ST_ITEMS=[
 {k:'module',nm:'모듈',codes:['8541430000','8541409022']},
 {k:'cell',nm:'셀',codes:['8541420000','8541409021']},
 {k:'wafer',nm:'웨이퍼(태양전지용)',codes:['3818002010']},
 {k:'ingot',nm:'잉곳·브릭(태양전지용)',codes:['2804611010']},
 {k:'poly',nm:'폴리실리콘 등(태양전지용 기타)',codes:['2804611090']}];
export const ST_IDS=ST_ITEMS.flatMap(i=>['stx_'+i.k,'stx_'+i.k+'_t','stm_'+i.k,'stm_'+i.k+'_t']);
const num=s=>{const v=Number(String(s??'').replace(/[,\s]/g,''));return Number.isFinite(v)?v:null;};
// 응답 items[0]=총계, 이후 {priodTitle:'2026.10', hsSgn, expTtwg, expUsdAmt, impTtwg, impUsdAmt}
export function parseSolarTrade(json){const out=[];const acc=new Map();const code2k=new Map(ST_ITEMS.flatMap(i=>i.codes.map(c=>[c,i.k])));
 for(const x of json.items||[]){const m=String(x.priodTitle||'').match(/^(\d{4})\.(\d{2})$/);const k=code2k.get(x.hsSgn);if(!m||!k)continue;const d=`${m[1]}-${m[2]}-01`;const a=acc.get(k+d)||{k,d,xu:0,xt:0,mu:0,mt:0};
  a.xu+=num(x.expUsdAmt)||0;a.xt+=num(x.expTtwg)||0;a.mu+=num(x.impUsdAmt)||0;a.mt+=num(x.impTtwg)||0;acc.set(k+d,a);}
 const src='관세청 수출입무역통계 · HSK 10단위';
 for(const a of acc.values()){const r=(id,v)=>out.push({id,date:a.d,value:v,source:src,url:SOLAR_TRADE_URL});
  r('stx_'+a.k,Math.round(a.xu/10)/100);r('stx_'+a.k+'_t',Math.round(a.xt*10)/10);r('stm_'+a.k,Math.round(a.mu/10)/100);r('stm_'+a.k+'_t',Math.round(a.mt*10)/10);}
 return out;}
const ym=d=>d.toISOString().slice(0,7).replace('-','');
export async function fetchSolarTrade({from}={}){const now=new Date();const to=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()-1,1));const fr=from?from.replace('-',''):ym(new Date(Date.UTC(to.getUTCFullYear(),to.getUTCMonth()-14,1)));
 const body=new URLSearchParams({tradeKind:'ETS_MNK_1020000A',priodKind:'MON',priodFr:fr,priodTo:ym(to),statsBase:'acptDd',ttwgTpcd:'1000',showPagingLine:'5000',sortColumn:'',sortOrder:'',hsSgnGrpCol:'HS10_SGN',hsSgnWhrCol:'HS10_SGN',hsSgn:ST_ITEMS.flatMap(i=>i.codes).join(','),subHsSgn:'Y'}).toString();
 let err;for(let i=0;i<3;i++){try{const r=await fetch(URL_,{method:'POST',headers:{'User-Agent':'Mozilla/5.0','Content-Type':'application/x-www-form-urlencoded; charset=UTF-8','X-Requested-With':'XMLHttpRequest','Referer':SOLAR_TRADE_URL},body,signal:AbortSignal.timeout(90000)});if(!r.ok)throw Error('관세청 HTTP '+r.status);const j=await r.json();if(j.searchresult!=='OK')throw Error('관세청 응답 '+j.searchresult);const rows=parseSolarTrade(j);if(rows.length<20)throw Error('관세청 태양광 행 부족: '+rows.length);return rows;}catch(e){err=e;await new Promise(r=>setTimeout(r,3000));}}throw err;}
