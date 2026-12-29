import test from 'node:test';
import assert from 'node:assert/strict';
import {profiles,analyze,importCSV,recurring,SIM_DATE,shift} from '../public/history-engine.js';
const ps=profiles(),target=(p,opts={})=>analyze(p.rows,{trustedEvidence:true,...opts}).decisions.find(d=>d.id===p.targetId);
test('50 profiles, five bank labels, >2500 synthetic rows and 50 scenario expectations',()=>{
 assert.equal(ps.length,50);assert.equal(new Set(ps.map(p=>p.bank)).size,5);assert.ok(ps.reduce((a,p)=>a+p.rows.length,0)>2500);
 for(const p of ps){assert.equal(target(p).state,p.expected,p.id);const r=analyze(p.rows,{trustedEvidence:true});assert.equal(r.decisions.filter(d=>d.state==='actionable').length,p.expected==='actionable'?1:0,p.id);}
});
test('same amount, different reference never reconciles',()=>{const d=target(ps[7]);assert.equal(d.received,0);assert.ok(d.open>0)});
test('exact original reference reconciles and partial remains open',()=>{assert.equal(target(ps[4]).open,0);assert.equal(target(ps[3]).open,Math.ceil(target(ps[3]).transaction.amount/2))});
test('ATM compensation calculated once and freezes on full credit; separate compensation credit',()=>{
 const p=structuredClone(ps[0]);let d=target(p);assert.equal(d.compensation,30000);assert.equal(d.open,500000);
 const originalRef=d.transaction.reference;
 p.rows.push({id:'receipt',date:'2027-01-03',amount:500000,direction:'credit',merchant:'Reversal',originalRef});
 d=target(p,{asOf:'2027-01-08'});assert.equal(d.open,0);assert.equal(d.compensation,40000);
 p.rows.push({id:'comp',date:'2027-01-08',amount:40000,direction:'credit',merchant:'Compensation',channel:'compensation',originalRef});
 d=target(p,{asOf:'2027-01-08'});assert.equal(d.state,'matched');assert.equal(d.compensation,0);assert.equal(d.compReceived,40000);
});
test('exact deadline is monitoring, not overdue; UPI no compensation claim',()=>{let d=target(ps[0],{asOf:'2026-12-30'});assert.equal(d.state,'monitor');assert.equal(d.compensation,0);d=target(ps[1]);assert.equal(d.compensation,0)});
test('imported evidence never trusted by default; confirmation required for debit failure',()=>{const p=ps[0];assert.equal(analyze(p.rows).decisions.find(d=>d.id===p.targetId).state,'confirm');assert.equal(analyze(p.rows,{answers:{[p.targetId]:'yes'}}).decisions.find(d=>d.id===p.targetId).state,'actionable');});
test('successful ATM confirmed by user is not a dispute',()=>{const p=ps[9];assert.equal(target(p,{answers:{[p.targetId]:'no'}}).state,'ordinary')});
test('ambiguous reference, overcredit, future credit never close a debt',()=>{const p=structuredClone(ps[0]);const d=target(p);p.rows.push({...d.transaction,id:'dup'});p.rows.push({id:'credit',date:SIM_DATE,direction:'credit',amount:d.open,merchant:'refund',originalRef:d.transaction.reference});assert.equal(target(p).state,'review');p.rows=p.rows.filter(r=>r.id!=='dup');p.rows.at(-1).amount=d.open+1;assert.equal(target(p).state,'review');p.rows.at(-1).date=shift(SIM_DATE,1);assert.equal(target(p).open,d.open);});
test('repeated payment is pattern only; normal purchases remain ordinary',()=>{let r=analyze(ps[0].rows,{trustedEvidence:true});assert.ok(r.recurring.some(x=>x.merchant==='Stream plan'&&x.cadence==='Approximately monthly'));assert.ok(r.decisions.filter(d=>d.transaction.merchant==='Stream plan').every(d=>d.state==='ordinary'))});
test('CSV quoted description, exact paise, no trusted proof and validates data',()=>{const r=importCSV('date,amount,direction,description,proof\n2026-12-25,299.05,debit,"Stream, family",failed');assert.equal(r[0].amount,29905);assert.equal(r[0].merchant,'Stream, family');assert.equal(r[0].proof,'');assert.throws(()=>importCSV('date,amount,direction,merchant\n2026-02-30,1,debit,X'));assert.throws(()=>importCSV('date,amount,direction,merchant\n2026-12-25,-10,debit,X'));});
test('no merchant refund due without confirmed date; fraud routes to urgent, not call',()=>{const p=structuredClone(ps[2]);p.rows.find(r=>r.id===p.targetId).due='';assert.equal(target(p).state,'review');p.rows.find(r=>r.id===p.targetId).status='unauthorized';assert.equal(target(p).action,'fraud')});
