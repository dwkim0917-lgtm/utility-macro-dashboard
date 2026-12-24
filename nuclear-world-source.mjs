// 2026-12-24 원전 탭: ① 세계 원자로 현황(World Nuclear Association 원자로 DB·국가별 표, 매일) ② 뉴스 자동 수집(Google 뉴스 RSS·World Nuclear News RSS).
// 결과: data/nuclear-world.json, data/nuclear-news.json. 해석이 붙은 핵심 사건·일정·사업표는 수기 파일 data/nuclear-events.json.
import fs from 'node:fs/promises';import path from 'node:path';
const UA={'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0 Safari/537.36'};
const W='https://world-nuclear.org';
export const WNA_URLS={db:W+'/nuclear-reactor-database/getreactordata?pageSize=3000&pageNumber=1',plans:W+'/information-library/current-and-future-generation/plans-for-new-reactors-worldwide',req:W+'/information-library/facts-and-figures/world-nuclear-power-reactors-and-uranium-requireme'};
export const CC={'China':'중국','United States Of America':'미국','United States of America':'미국','USA':'미국','United States':'미국','France':'프랑스','Russia':'러시아','Russian Federation':'러시아','South Korea':'한국','Korea, Republic Of':'한국','Korea RO (South)':'한국','Japan':'일본','India':'인도','Canada':'캐나다','Ukraine':'우크라이나','United Kingdom':'영국','UK':'영국','Spain':'스페인','Sweden':'스웨덴','Turkey':'튀르키예','Egypt':'이집트','Bangladesh':'방글라데시','Pakistan':'파키스탄','Iran':'이란','Iran, Islamic Republic Of':'이란','Hungary':'헝가리','Slovakia':'슬로바키아','Argentina':'아르헨티나','Brazil':'브라질','Poland':'폴란드','Czech Republic':'체코','Romania':'루마니아','Bulgaria':'불가리아','Finland':'핀란드','Belgium':'벨기에','Switzerland':'스위스','Netherlands':'네덜란드','UAE':'UAE','United Arab Emirates':'UAE','Belarus':'벨라루스','South Africa':'남아공','Vietnam':'베트남','Uzbekistan':'우즈베키스탄','Kazakhstan':'카자흐스탄','Saudi Arabia':'사우디','Germany':'독일','Taiwan':'대만','Taiwan, China':'대만','Mexico':'멕시코','Slovenia':'슬로베니아','Armenia':'아르메니아','Indonesia':'인도네시아','Estonia':'에스토니아','Italy':'이탈리아','Lithuania':'리투아니아','Myanmar':'미얀마'};
const cc=s=>CC[s]||s;
const ent=s=>s.replace(/&nbsp;|&#160;/g,' ').replace(/&amp;/g,'&').replace(/&#39;|&apos;|&rsquo;/g,"'").replace(/&quot;/g,'"').replace(/&dagger;/g,'').replace(/&aacute;/g,'a').replace(/&lt;/g,'<').replace(/&gt;/g,'>');
const cell=s=>ent(s.replace(/<sup[\s\S]*?<\/sup>/g,'').replace(/<[^>]+>/g,' ')).replace(/\s+/g,' ').trim();
const num=s=>{const v=parseFloat(String(s).replace(/,/g,''));return Number.isFinite(v)?v:0;};
export const htmlTables=h=>[...h.matchAll(/<table[\s\S]*?<\/table>/g)].map(t=>[...t[0].matchAll(/<tr[\s\S]*?<\/tr>/g)].map(r=>[...r[0].matchAll(/<t[dh][\s\S]*?<\/t[dh]>/g)].map(c=>cell(c[0]))));
// 국가별 표: 국가 | TWh | % | 운영 기수 | 순MWe | 건설 | 총MWe | 계획 | 총MWe | 제안 | 총MWe | 우라늄
export function parseWnaCountries(html){const t=htmlTables(html).find(t=>/COUNTRY/i.test(t[0]?.[0]||'')&&t.some(r=>r.length>=11));if(!t)throw Error('WNA 국가별 표 형식 변경');
 const rows=t.filter(r=>r.length>=11&&/^[A-Z]/.test(r[0])&&!/COUNTRY/i.test(r[0])).map(r=>({c:cc(r[0].replace(/\*+$/,'').trim()),twh:num(r[1]),share:num(String(r[2]).replace(/^c\.\s*/,'')),op:[num(r[3]),num(r[4])],uc:[num(r[5]),num(r[6])],pl:[num(r[7]),num(r[8])],pr:[num(r[9]),num(r[10])]}));
 const world=rows.find(r=>/^WORLD/.test(r.c));if(!world||rows.length<30)throw Error('WNA 국가별 표 행 부족 '+rows.length);return {world,rows:rows.filter(r=>r!==world)};}
// 건설 중 원자로의 예상 가동(계통연결) 연도 표
export function parseWnaPlans(html){const t=htmlTables(html).find(t=>/Start/i.test(t[0]?.[0]||''));if(!t)throw Error('WNA 건설 목록 형식 변경');const out=t.filter(r=>r.length>=5&&/^(20\d\d|Suspended)$/.test(r[0])).map(r=>({y:/^\d/.test(r[0])?+r[0]:null,c:cc(r[1].split(',')[0].trim()),name:r[2],model:r[3],gross:num(r[4])}));if(out.length<30)throw Error('WNA 건설 목록 행 부족');return out;}
export const rkey=s=>s.toLowerCase().replace(/\bii\b/g,'2').replace(/nuclear power plant|cangnan|kalpakkam|seversk/g,'').replace(/roopur/g,'rooppur').replace(/[^a-z0-9]/g,'');
const yr=s=>s?+s.slice(0,4):null,day=s=>s?s.slice(0,10):null;const GRP=['중국','러시아','인도','한국','미국','프랑스','일본'];
export function deriveWorld(db,plans,ctry,{now=new Date()}={}){const thisY=now.getUTCFullYear();if(!(db?.length>600))throw Error('WNA DB 행 부족 '+db?.length);
 const cap=r=>r.referenceUnitPowerNetCapacity||r.designNetCapacity||0;const pm=new Map(plans.map(p=>[rkey(p.name),p]));
 const uc=db.filter(r=>r.status==='Under Construction').map(r=>{const p=pm.get(rkey(r.displayName));return {n:r.displayName.replace(/\s+/g,' ').replace(/�.*$/,''),c:cc(r.location),s:day(r.constructionStartDate),e:p?.y??null,sus:!!p&&p.y===null,mw:cap(r),m:(r.model||'').replace(/\s*\(.*$/,'').replace(/�.*$/,'')};}).sort((a,b)=>a.s<b.s?-1:1);
 const grp=c=>GRP.includes(c)?c:'기타';const years=[];
 for(let y=1955;y<=thisY;y++){const st={};let opN=0,opMw=0,ucN=0,ucMw=0,add=0,shut=0;
  for(const r of db){const s=yr(r.constructionStartDate),g=yr(r.firstGridConnection),x=yr(r.permanentShutdownDate),w=cap(r);if(s===y){const k=grp(cc(r.location));st[k]=(st[k]||0)+1;}
   if(g&&g<=y&&!(x&&x<=y)){opN++;opMw+=w;}if(s&&s<=y&&!(g&&g<=y)&&!(x&&x<=y)){ucN++;ucMw+=w;}if(g===y)add+=w;if(x===y)shut+=w;}
  years.push({y,st,opN,op:Math.round(opMw/100)/10,ucN,uc:Math.round(ucMw/100)/10,add:Math.round(add/100)/10,shut:Math.round(shut/100)/10});}
 // 건설기간(첫 콘크리트→첫 계통연결) — 2010년 이후 연결 호기. 중단 이력 포함이라 중앙값 사용
 const bt={};for(const r of db){if(yr(r.firstGridConnection)>=2010&&r.constructionStartDate&&cap(r)>=300){const k=cc(r.location);(bt[k]=bt[k]||[]).push((Date.parse(r.firstGridConnection)-Date.parse(r.constructionStartDate))/31557600000);}}
 const med=a=>{a=[...a].sort((x,y)=>x-y);const m=a.length>>1;return a.length%2?a[m]:(a[m-1]+a[m])/2;};
 const build=Object.entries(bt).map(([c,a])=>({c,n:a.length,med:Math.round(med(a)*10)/10,min:Math.round(Math.min(...a)*10)/10,max:Math.round(Math.max(...a)*10)/10})).sort((a,b)=>b.n-a.n);
 const add={};for(const p of plans)if(p.y){const k=grp(p.c);(add[p.y]=add[p.y]||{})[k]=Math.round(((add[p.y][k]||0)+p.gross/1000)*100)/100;}
 // 최근 변동: 첫 콘크리트·계통연결·영구정지(24개월)
 const from=new Date(now-730*864e5).toISOString().slice(0,10);const recent=[];for(const r of db){const b={n:r.displayName,c:cc(r.location),mw:cap(r)};if(day(r.constructionStartDate)>=from)recent.push({...b,d:day(r.constructionStartDate),k:'착공'});if(day(r.firstGridConnection)>=from)recent.push({...b,d:day(r.firstGridConnection),k:'계통연결'});if(day(r.permanentShutdownDate)>=from)recent.push({...b,d:day(r.permanentShutdownDate),k:'영구정지'});}recent.sort((a,b)=>a.d<b.d?1:-1);
 return {uc,years,build,add,recent,countries:ctry.rows,world:ctry.world,unmatched:uc.filter(u=>u.e==null&&!u.sus).map(u=>u.n)};}
async function getText(u,ms=45000){let err;for(let i=0;i<3;i++){try{const r=await fetch(u,{headers:UA,signal:AbortSignal.timeout(ms)});if(!r.ok)throw Error('HTTP '+r.status);return await r.text();}catch(e){err=e;await new Promise(s=>setTimeout(s,1500*(i+1)));}}throw err;}
export async function fetchNuclearWorld(){const [a,b,c]=await Promise.all([getText(WNA_URLS.db),getText(WNA_URLS.plans),getText(WNA_URLS.req)]);const w=deriveWorld(JSON.parse(a).data,parseWnaPlans(b),parseWnaCountries(c));const upd=c.match(/Updated\s+\w+,\s*(\d{1,2} \w+ \d{4})/);return {at:new Date().toISOString(),wnaUpdated:upd?upd[1]:null,...w};}

// ── 뉴스
const KO='hl=ko&gl=KR&ceid=KR:ko',EN='hl=en-US&gl=US&ceid=US:en';
export const NEWS_Q=[['ko','팀코리아 원전'],['ko','한수원 원전'],['ko','두코바니 원전'],['ko','신규 원전 전력수급기본계획'],['ko','원자력안전위원회 원전 허가'],['ko','두산에너빌리티 원전'],['ko','웨스팅하우스 한국 원전'],['ko','베트남 원전 한국'],['ko','대미투자 원전'],['ko','한전기술 OR 한전KPS 원전 수주'],['ko','SMR 두산에너빌리티'],['ko','i-SMR'],['ko','SMR 계약'],
 ['en','AP1000'],['en','nuclear reactor first concrete'],['en','nuclear plant final investment decision'],['en','new nuclear reactors government approves'],['en','KHNP nuclear'],['en','reactor grid connection nuclear unit'],['en','small modular reactor'],['en','NRC construction permit reactor'],['en','X-energy Xe-100'],['en','TerraPower Natrium'],['en','NuScale'],['en','BWRX-300'],['en','Rolls-Royce SMR']];
const SMR=/SMR|소형\s?모듈|소형원전|초소형|마이크로\s?원자로|small modular|microreactor|Xe-100|X-energy|엑스에너지|NuScale|뉴스케일|TerraPower|테라파워|Natrium|BWRX|Rolls-Royce|롤스로이스|Oklo|오클로|Kairos|RITM|ACP100|Linglong|Holtec|홀텍|newcleo|advanced reactor/i;
const NUC=/원전|원자력|원자로|원안위|한수원|두코바니|닌투언|SMR|nuclear|reactor|AP1000|EPR2?|Hualong|KHNP|Westinghouse|웨스팅하우스/i;
const NOISE=/특징주|목표가|목표주가|주가|주식|급등|급락|상한가|하한가|관련주|종목|수혜주|테마|수혜|원전주|대장주|강세|약세|\[株|투자노트|\(인사\)|ETF|증시|코스피|코스닥|마감시황|순매수|브리핑\]|블로그|브런치|프리미엄콘텐츠|네이버 카페|채용|인사\]|부고|칼럼|사설|기고|오피니언|\bstocks?\b|shares?\b|NASDAQ|NYSE|downgrad|upgrade[sd]? to|price target|earnings call|Zacks|Motley|class action|law firm|Wall St|TradingView|TIKR|Smart Money|Attractive Pick|Latest Attention|Dropped,|MarketBeat|Seeking Alpha|market (size|to reach)|jobs?\b|nuclear medicine|radiation oncology|weapon|warhead|missile|submarine|핵잠|핵무기|북한|Iran.*(deal|strike)/i;
const KR=/Korea|Saerul|KHNP|KEPCO|Doosan|Hyundai|Samsung|Daewoo|Dukovany|Ninh Thuan|Saeul|Hanul|Kori\b/i;
const TIER=/연합뉴스|뉴시스|뉴스1|한국경제|매일경제|조선|중앙일보|동아일보|한겨레|경향|머니투데이|파이낸셜뉴스|서울경제|이데일리|전자신문|전기신문|에너지경제|헤럴드|정책브리핑|KBS|MBC|SBS|YTN|Reuters|Bloomberg|World Nuclear News|NucNet|ANS|Nuclear Engineering|POWER|Utility Dive|Financial Times|AP News|Associated Press/;
export const newsCat=(t,lang)=>SMR.test(t)?'smr':lang==='ko'||KR.test(t)?'kr':'global';
const grams=t=>{const s=t.toLowerCase().replace(/[^0-9a-z가-힣]/g,'');const o=new Set();for(let i=0;i<s.length-1;i++)o.add(s.slice(i,i+2));return o;};
const sim=(a,b)=>{let k=0;for(const g of a)if(b.has(g))k++;return k/Math.max(1,Math.min(a.size,b.size));};
export function parseRss(xml,lang,wnn=false){return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(m=>{const g=k=>ent((m[1].match(new RegExp('<'+k+'[^>]*>([\\s\\S]*?)</'+k+'>'))||[])[1]?.replace(/<!\[CDATA\[|\]\]>/g,'')||'').trim();let t=g('title').replace(/\s+/g,' '),p=wnn?'World Nuclear News':g('source');if(p&&t.endsWith(' - '+p))t=t.slice(0,-(p.length+3));const dt=new Date(g('pubDate'));return {t,p,u:g('link'),d:isNaN(dt)?null:new Date(+dt+9*36e5).toISOString().slice(0,10),lang};}).filter(i=>i.t&&i.d&&/^https:\/\//.test(i.u));}
// 같은 사건 기사를 묶어 대표 1건 + 관련 건수(n). 3일 이내·제목 2글자 조각 겹침 45% 이상
export function clusterNews(items,{keepDays=45,cap=40,today=new Date().toISOString().slice(0,10)}={}){const from=new Date(Date.parse(today)-keepDays*864e5).toISOString().slice(0,10);const seen=new Set(),out=[];
 const L=items.filter(i=>i.d>=from&&NUC.test(i.t)&&!NOISE.test(i.t+' '+i.p)&&!seen.has(i.u)&&seen.add(i.u)).sort((a,b)=>a.d<b.d?-1:a.d>b.d?1:(TIER.test(b.p)-TIER.test(a.p)));
 for(const i of L){const g=grams(i.t);const h=out.find(o=>o.lang===i.lang&&Math.abs(Date.parse(o.d)-Date.parse(i.d))<=3*864e5&&sim(o.g,g)>=.45);if(h){if(!h.ps.has(i.p)){h.ps.add(i.p);h.n+=i.n||1;}else h.n=Math.max(h.n,i.n||1);if(!TIER.test(h.p)&&TIER.test(i.p)){h.t=i.t;h.p=i.p;h.u=i.u;}}else out.push({...i,n:i.n||1,g,ps:new Set([i.p])});}
 const r={kr:[],global:[],smr:[]};for(const {g,ps,...o} of out.sort((a,b)=>a.d<b.d?1:a.d>b.d?-1:b.n-a.n))r[newsCat(o.t,o.lang)].push(o);
 for(const k in r)if(r[k].length>cap){const keep=new Set([...r[k]].map((x,i)=>[x,Math.min(x.n,8)+(TIER.test(x.p)?6:0)-i*.06]).sort((a,b)=>b[1]-a[1]).slice(0,cap).map(x=>x[0]));r[k]=r[k].filter(x=>keep.has(x));}return r;}
export async function fetchNuclearNews(prev){const items=[],errors=[];const jobs=[...NEWS_Q.map(([l,q])=>['Google 뉴스 '+q,`https://news.google.com/rss/search?q=${encodeURIComponent(q+' when:10d')}&${l==='ko'?KO:EN}`,l]),['World Nuclear News','https://www.world-nuclear-news.org/rss','en',true]];
 for(let i=0;i<jobs.length;i+=9)await Promise.all(jobs.slice(i,i+9).map(async([n,u,l,w])=>{try{items.push(...parseRss(await getText(u,20000),l,w));}catch(e){errors.push(n+': '+e.message);}}));
 if(!items.length)throw Error('뉴스 0건 · '+errors.slice(0,2).join(' / '));const old=prev?['kr','global','smr'].flatMap(k=>prev[k]||[]):[];return {at:new Date().toISOString(),errors,...clusterNews([...old,...items])};}
export async function collectNuclear(dataDir){const rd=async f=>{try{return JSON.parse(await fs.readFile(path.join(dataDir,f),'utf8'));}catch{return null;}};const wr=(f,o)=>fs.writeFile(path.join(dataDir,f),JSON.stringify(o));
 return {world:async()=>{const w=await fetchNuclearWorld();await wr('nuclear-world.json',w);return w.uc;},news:async()=>{const n=await fetchNuclearNews(await rd('nuclear-news.json'));await wr('nuclear-news.json',n);return [...n.kr,...n.global,...n.smr];}};}
