// 2026-12-24 공개 원천으로 BigFinance(로그인 필요) 월간 계열의 최근 달을 이어 붙인다. 같은 달에 BigFinance 값이 있으면 그 값이 우선(catalog sourceFamily 순서).
// - consumption(국내 전력 판매량) ← 전력통계월보 계약종별 판매량 합계 (2026-04~08 겹치는 달 전부 일치)
// - purchase(한전 평균 구입단가) ← 전력통계월보 평균 구입단가(RPS 제외) (겹치는 달 차이 0.3~1.4원)
// - dubai(월평균) ← 페트로넷 Dubai 일간의 월 단순평균(끝난 달, 관측 15일 이상)
export const BRIDGE_SRC={consumption:'자체 연결 · 한전 전력통계월보 계약종별 판매량 합계',purchase:'자체 연결 · 한전 전력통계월보 평균 구입단가(RPS 제외)',dubai:'자체 연결 · 페트로넷 Dubai 일간의 월평균'};
const last=rows=>{const m=new Map();for(const r of [...(rows||[])].sort((a,b)=>a.date.localeCompare(b.date)||String(a.collectedAt||'').localeCompare(String(b.collectedAt||''))))m.set(r.date,r);return [...m.values()];};
export function deriveBridges(db,{today=new Date().toISOString().slice(0,10),at=new Date().toISOString()}={}){const S=db.series,out=[];
 for(const r of last(S.kpm_sales_avg))out.push({id:'consumption',date:r.date,value:r.value,source:BRIDGE_SRC.consumption,url:r.url,collectedAt:at});
 for(const r of last(S.kpm_purchase_ex))out.push({id:'purchase',date:r.date,value:r.value,source:BRIDGE_SRC.purchase,url:r.url,collectedAt:at});
 const by=new Map();for(const r of last(S.dubai_d)){const k=r.date.slice(0,7);if(!by.has(k))by.set(k,[]);by.get(k).push(r.value);}
 for(const [k,v] of by)if(k<today.slice(0,7)&&v.length>=15)out.push({id:'dubai',date:k+'-01',value:Math.round(v.reduce((a,b)=>a+b,0)/v.length*100)/100,source:BRIDGE_SRC.dubai,url:'https://www.petronet.co.kr/',collectedAt:at});
 return out;}
