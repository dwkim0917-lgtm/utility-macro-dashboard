import test from 'node:test';import assert from 'node:assert/strict';
import {parseCmeCurve,parseCmeSettlements,jkmMinMonthIdx} from '../official-source.mjs';
test('CME curve returns front and second month after JKM expiry skip',()=>{const j={reportType:'Final',settlements:[{month:'JAN 27',settle:'26.189'},{month:'FEB 27',settle:'21.540'},{month:'MAR 27',settle:'20.945'}]};
 assert.deepEqual(parseCmeCurve(j,{minIdx:jkmMinMonthIdx('2026-12-15')}).map(x=>[x.month,x.settle]),[['JAN 27',26.189],['FEB 27',21.54]]);
 assert.deepEqual(parseCmeCurve(j,{minIdx:jkmMinMonthIdx('2026-12-16')}).map(x=>x.month),['FEB 27','MAR 27']);
 assert.equal(parseCmeSettlements(j).settle,26.189);});
