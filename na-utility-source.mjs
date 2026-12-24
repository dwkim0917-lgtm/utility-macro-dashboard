// 2026-12-24 북미 유틸리티 탭: 자동 뉴스 헤드라인(Google 뉴스 RSS, 영문) → data/na-utility-news.json.
// 해석이 붙은 컨콜 요약·뉴스플로우·정책 변화·일정은 수기 파일 data/na-utility.json (정리 기준일 asOf).
import fs from 'node:fs/promises';
import path from 'node:path';
import {parseRss} from './nuclear-world-source.mjs';
const UA={'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0 Safari/537.36'};
const EN='hl=en-US&gl=US&ceid=US:en';
// [분류키, 검색어, 제목에 있어야 하는 패턴]
export const NA_Q=[
 ['VST','Vistra power',/Vistra/i],['CEG','Constellation Energy',/Constellation/i],['NRG','NRG Energy',/\bNRG\b/],['TLN','Talen Energy',/Talen/i],
 ['NEE','NextEra Energy',/NextEra|FPL\b|Florida Power/i],['SO','Southern Company utility',/Southern Co|Georgia Power|Alabama Power|Vogtle/i],['DUK','Duke Energy',/Duke Energy/i],['AEP','American Electric Power',/American Electric Power|\bAEP\b/],
 ['POLICY','Department of Energy power grid order',/DOE|Department of Energy|Energy Secretary|Wright/i],['POLICY','FERC large load interconnection',/FERC/i],['POLICY','PJM capacity auction',/PJM/i],['POLICY','ERCOT data center load',/ERCOT/i],
 ['POLICY','permitting reform bill Congress energy',/permitting|SPEED Act|Congress|Senate|House/i],['POLICY','NRC reactor license approval',/NRC|Nuclear Regulatory/i],['POLICY','electricity affordability bill utilities',/electricity|utility|utilities|power bills?/i]];
const NOISE=/price target|downgrad|upgrade[sd]? to|Zacks|Motley|MarketBeat|Seeking Alpha|TradingView|TIKR|class action|law firm|shares? (sold|bought|acquired)|stake in|holdings in|position in|Insider|\bETF\b|dividend (declared|announcement)|stock (is|to|a) (buy|watch)|should you buy|top stocks?|outage map|power outages? (in|after|leave)|customers without power|scam|jobs?\b|career|Share Price|Stock News|Rating on|Simply Wall St|GuruFocus|stock (rises|falls|jumps|drops|soars|slides)|Tree knocks|Kalkine|Traders Union|TechGraph|How Investors/i;
const TIER=/Reuters|Bloomberg|Utility Dive|POWER Magazine|S&P Global|RTO Insider|E&E News|Politico|Wall Street Journal|Financial Times|AP News|Associated Press|CNBC|Canary Media|Latitude Media|Heatmap|energy\.gov|ferc\.gov|PR Newswire|Business Wire|GlobeNewswire/i;
const grams=t=>{const s=t.toLowerCase().replace(/[^0-9a-z]/g,'');const o=new Set();for(let i=0;i<s.length-2;i++)o.add(s.slice(i,i+3));return o;};
const sim=(a,b)=>{let k=0;for(const g of a)if(b.has(g))k++;return k/Math.max(1,Math.min(a.size,b.size));};
// 같은 사건 기사 묶기(3일 이내·제목 3글자 조각 50% 이상 겹침). 분류별 최신순, cap건.
export function clusterNa(items,{keepDays=30,cap=14,today=new Date().toISOString().slice(0,10)}={}){const from=new Date(Date.parse(today)-keepDays*864e5).toISOString().slice(0,10);const seen=new Set(),out=[];
 const L=items.filter(i=>i.d>=from&&i.d<=today&&!NOISE.test(i.t+' '+i.p)&&!seen.has(i.k+i.u)&&seen.add(i.k+i.u)).sort((a,b)=>a.d<b.d?-1:a.d>b.d?1:(TIER.test(b.p)-TIER.test(a.p)));
 for(const i of L){const g=grams(i.t);const h=out.find(o=>o.k===i.k&&Math.abs(Date.parse(o.d)-Date.parse(i.d))<=3*864e5&&sim(o.g,g)>=.5);if(h){if(!h.ps.has(i.p)){h.ps.add(i.p);h.n++;}if(!TIER.test(h.p)&&TIER.test(i.p)){h.t=i.t;h.p=i.p;h.u=i.u;}}else out.push({k:i.k,t:i.t,p:i.p,u:i.u,d:i.d,n:1,g,ps:new Set([i.p])});}
 const r={};for(const {g,ps,...o} of out.sort((a,b)=>a.d<b.d?1:a.d>b.d?-1:(TIER.test(b.p)-TIER.test(a.p))||b.n-a.n))(r[o.k]??=[]).push(o);
 for(const k in r)if(r[k].length>cap){const keep=new Set(r[k].map((x,i)=>[x,Math.min(x.n,6)+(TIER.test(x.p)?5:0)-i*.12]).sort((a,b)=>b[1]-a[1]).slice(0,cap).map(x=>x[0]));r[k]=r[k].filter(x=>keep.has(x));}return r;}
export async function fetchNaNews(prev){const items=[],errors=[];
 await Promise.all(NA_Q.map(async([k,q,must])=>{try{const r=await fetch(`https://news.google.com/rss/search?q=${encodeURIComponent(q+' when:10d')}&${EN}`,{headers:UA,signal:AbortSignal.timeout(20000)});if(!r.ok)throw Error('HTTP '+r.status);items.push(...parseRss(await r.text(),'en').filter(i=>must.test(i.t)).map(i=>({...i,k})));}catch(e){errors.push(q+': '+e.message);}}));
 if(!items.length)throw Error('북미 유틸리티 뉴스 0건 · '+errors.slice(0,2).join(' / '));const old=Object.values(prev?.by||{}).flat();return {at:new Date().toISOString(),errors,by:clusterNa([...old,...items])};}
export async function collectNaNews(dataDir){const f=path.join(dataDir,'na-utility-news.json');let prev=null;try{prev=JSON.parse(await fs.readFile(f,'utf8'));}catch{}const n=await fetchNaNews(prev);await fs.writeFile(f,JSON.stringify(n));return Object.values(n.by).flat();}
