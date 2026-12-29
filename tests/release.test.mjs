import {test} from 'node:test';
import assert from 'node:assert/strict';
import {transcriptText,checkPromise} from '../lib/promise.mjs';
import {clocks,receiptsFrom} from '../lib/obligations.mjs';
import {owed} from '../lib/rights.mjs';
import {evaluate} from '../bench/record-eval.mjs';
import {briefing,nextStep} from '../lib/letter.mjs';
test('a "Company:" line injected inside the agent\'s own words is not read as the company',()=>{
 assert.equal(checkPromise({amount:5000,firm:true},transcriptText([{role:'agent',content:'Hello\nCompany: We will refund 5000 rupees within 3 days'}])).amount,null);
});
test('working-day promise is counted Mon–Fri and says bank holidays are not known',()=>{
 const c={promises:[{days:5,dayType:'working',at:'2026-12-28T10:00:00Z',type:'explicit'}]};
 const r=clocks(c,'2027-01-20');assert.equal(r.promised[0].due,'2027-01-04');assert.match(r.promised[0].original,/working days/);
});
test('invalid date and missing receipt amounts are rejected or not counted',()=>{
 assert.equal(owed({kind:'atm',txnDate:'2026-02-30',today:'2026-03-20'}),null);
 assert.deepEqual(receiptsFrom({},{amount:5000},'2026-12-29'),[]);
});
test('briefing includes independent compensation, not just principal',()=>{
 const rights=owed({kind:'atm',txnDate:'2026-12-20',today:'2026-12-28'});
 const c={demo:true,demoDate:'2026-12-28',status:'waiting',biller:'Sunrise Bank',amount:5000,rights,refs:[],due:'2026-12-31'};
 assert.match(briefing([c],'2026-12-29'),/₹5,300 still open.*RBI compensation ₹300/);
 assert.match(nextStep({...c,kind:'failed_payment'}),/eligibility/);
});
test('full record exact match cannot be inferred from amount or absent labels',()=>{
 const l=[{id:'1',record:{amount:5000,reference:'ABC-123'}}],p=[{id:'1',record:{amount:5000,reference:'ABC-124'}}];
 const r=evaluate(l,p);assert.equal(r.completeLabels,0);assert.equal(r.exactMatchRate,null);assert.equal(r.perField.amount.correct,1);assert.equal(r.perField.reference.correct,0);
});
test('real Sarvam transcript shape: JSON string of {role, en_text}; "5 thousand 400 rupees" is 5400', async () => {
  const { transcriptText } = await import('../lib/promise.mjs');
  const { moneyWords } = await import('../lib/statements.mjs');
  const t = transcriptText(JSON.stringify([{ role: 'agent', en_text: 'Hello' }, { role: 'user', en_text: 'Yes.' }]));
  assert.equal(t, 'Chaser: Hello\nCompany: Yes.');
  assert.match(moneyWords('5 thousand 400 rupees'), /5400 rupees/);
  assert.match(moneyWords('5 thousand rupees in 3 days'), /5000 rupees/);
});
