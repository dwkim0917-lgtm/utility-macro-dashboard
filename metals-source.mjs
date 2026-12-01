// 2026-12-01 철강·배터리 원재료: 중국 선물 일간(Sina 재게시: SHFE 열연 HC0, GFEX 탄산리튬 LC0) + InfoLink ESS 주간(리튬·각형 LFP 셀)
const SINA=s=>`https://stock2.finance.sina.com.cn/futures/api/jsonp.php/var%20_x=/InnerFuturesNewService.getDailyKLine?symbol=${s}`;
export const SINA_ITEMS={hrc_shfe:['HC0','SHFE 열연코일 연속(주력)월물 종가','https://finance.sina.com.cn/futures/quotes/HC0.shtml',[1500,9000]],lc_gfex:['LC0','GFEX 탄산리튬 연속(주력)월물 종가','https://finance.sina.com.cn/futures/quotes/LC0.shtml',[20000,800000]]};
export function parseSina(text,id){const [,name,url,[lo,hi]]=SINA_ITEMS[id];const m=text.match(/\(\s*(\[[\s\S]*\])\s*\)/);if(!m)throw Error('Sina 응답 형식 변경 '+id);const arr=JSON.parse(m[1]);const out=[];
 for(const r of arr){const v=Number(r.c);if(!/^\d{4}-\d{2}-\d{2}$/.test(r.d)||!Number.isFinite(v)||v<=0)continue;if(v<lo||v>hi)throw Error(`Sina 값 범위 이상 ${id} ${r.d} ${v}`);out.push({id,date:r.d,value:v,source:'Sina Finance · '+name,url});}
 if(out.length<100)throw Error('Sina 행 부족 '+id);return out;}
export async function fetchSina(id,ua='Mozilla/5.0'){const r=await fetch(SINA(SINA_ITEMS[id][0]),{headers:{'User-Agent':ua,Referer:'https://finance.sina.com.cn/'},signal:AbortSignal.timeout(30000)});if(!r.ok)throw Error('Sina HTTP '+r.status);return parseSina(await r.text(),id);}
export const ESS_URL='https://www.infolink-group.com/spot-price-energy-storage/';
// [id, 원문 항목명, 배율(원문 단위→저장 단위), 범위]
export const ESS_ITEMS=[['il_sc6','Spodumene concentrate (SC6) CIF (USD)',1,[200,10000]],['il_li2co3','Battery-grade lithium carbonate (RMB)',10000,[20000,800000]],
 ['il_lfp100','Prismatic LFP cell- 100Ah (RMB)',1,[0.1,2]],['il_lfp280','Prismatic LFP cell- 280Ah (RMB)',1,[0.1,2]],['il_lfp314','Prismatic LFP cell- 314Ah (RMB)',1,[0.1,2]]];
const MON={January:1,February:2,March:3,April:4,May:5,June:6,July:7,August:8,September:9,October:10,November:11,December:12};
export function parseInfolinkEss(html){const t=html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g,'').replace(/<[^>]+>/g,'|').replace(/&nbsp;/g,' ').replace(/\s+/g,' ').replace(/(\| ?)+/g,'|');
 const dm=t.match(/\|(January|February|March|April|May|June|July|August|September|October|November|December) (\d{1,2}), (20\d{2})\|/);if(!dm)throw Error('InfoLink ESS 발표일 없음');const date=`${dm[3]}-${String(MON[dm[1]]).padStart(2,'0')}-${dm[2].padStart(2,'0')}`;
 const out=[],miss=[];for(const [id,name,k,[lo,hi]] of ESS_ITEMS){const i=t.indexOf('|'+name+'|');if(i<0){miss.push(name);continue;}const c=t.slice(i+name.length+2).split('|');const avg=Number(c[2]);if(!Number.isFinite(avg))throw Error('InfoLink ESS 평균가 없음 '+id);const v=Math.round(avg*k*1e4)/1e4;if(v<lo||v>hi)throw Error(`InfoLink ESS 범위 이상 ${id} ${v}`);out.push({id,date,value:v,source:'InfoLink 에너지저장 주간 스팟가(평균가)',url:ESS_URL});}
 if(miss.length>2)throw Error('InfoLink ESS 표 형식 변경: '+miss.join(' / '));return out;}
export async function fetchInfolinkEss(ua='Mozilla/5.0'){const r=await fetch(ESS_URL,{headers:{'User-Agent':ua,'Accept-Language':'en'},signal:AbortSignal.timeout(30000)});if(!r.ok)throw Error('InfoLink ESS HTTP '+r.status);return parseInfolinkEss(await r.text());}
