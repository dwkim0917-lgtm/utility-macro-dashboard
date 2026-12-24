// 2026-12-24 EIA 주간 석유 통계(dnav 이력 표). FRED에는 WCESTUS1·WCRFPUS2·WPULEUS3 계열이 없어(HTTP 404) EIA 원천 표를 직접 읽는다.
// 표 한 행 = 한 달: [연-월, (주 종료일 MM/DD, 값) × 최대 5]. 날짜 = 주 종료일(금요일).
const UA={'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0 Safari/537.36'};
export const eiaUrl=code=>`https://www.eia.gov/dnav/pet/hist/LeafHandler.ashx?n=PET&s=${code}&f=W`;
export function parseEiaWeekly(html,id,code){const rows=[];const clean=s=>s.replace(/&nbsp;/g,'').replace(/<[^>]+>/g,'').trim();
 for(const tr of html.split(/<tr[^>]*>/i)){const m=/class='B6'>([^<]*)</.exec(tr);if(!m)continue;const ym=/(\d{4})-[A-Za-z]{3}/.exec(clean(m[1]));if(!ym)continue;
  const cells=[...tr.matchAll(/class='B5'>([^<]*)<\/td>\s*<td class='B3'>([^<]*)</g)];
  for(const c of cells){const d=/^(\d{2})\/(\d{2})$/.exec(clean(c[1])),v=Number(clean(c[2]).replace(/,/g,''));if(!d||!clean(c[2])||!Number.isFinite(v))continue;rows.push({id,date:`${ym[1]}-${d[1]}-${d[2]}`,value:v,source:`EIA · 주간 석유 통계 ${code}`,url:eiaUrl(code)});}}
 if(rows.length<50)throw Error('EIA 주간 표 형식 변경 '+code);return rows;}
// EIA 서버는 응답이 느릴 때가 있어(40초 초과) 90초 제한으로 2회 시도
export async function fetchEiaWeekly(id,code){let err;for(let i=0;i<2;i++){try{const r=await fetch(eiaUrl(code),{headers:UA,signal:AbortSignal.timeout(90000)});if(!r.ok)throw Error('EIA HTTP '+r.status+' '+code);return parseEiaWeekly(await r.text(),id,code);}catch(e){err=e;}}throw err;}
