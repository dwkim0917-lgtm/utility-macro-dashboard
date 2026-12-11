import test from 'node:test';
import assert from 'node:assert/strict';
import {parseSolarTrade} from '../solar-trade-source.mjs';
test('관세청 solar trade: HS2017/HS2022 codes merge into one item, 천달러→백만달러',()=>{
 const j={searchresult:'OK',items:[{priodTitle:'총계',expUsdAmt:'1'},{priodTitle:'2026.10',hsSgn:'8541420000',expTtwg:' 393.2',expUsdAmt:' 47,964',impTtwg:'1.0',impUsdAmt:'5,338'},{priodTitle:'2021.12',hsSgn:'8541409021',expTtwg:'33.2',expUsdAmt:'3,579',impTtwg:'0',impUsdAmt:'22,093'},{priodTitle:'2026.10',hsSgn:'3818001000',expUsdAmt:'100,193'}]};
 const r=parseSolarTrade(j);const g=(id,d)=>r.find(x=>x.id===id&&x.date===d)?.value;
 assert.equal(g('stx_cell','2026-10-01'),47.96);assert.equal(g('stx_cell_t','2026-10-01'),393.2);assert.equal(g('stm_cell','2026-10-01'),5.34);assert.equal(g('stx_cell','2021-12-01'),3.58);assert.equal(r.filter(x=>x.id.startsWith('stx_wafer')).length,0);});
