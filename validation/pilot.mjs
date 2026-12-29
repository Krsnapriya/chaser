// No names, phone numbers, documents or payment details. Each row describes a consenting test participant.
import {readFileSync} from 'node:fs';
const rows=JSON.parse(readFileSync(process.argv[2]||new URL('./pilot-empty.json',import.meta.url),'utf8'));
if(!Array.isArray(rows))throw Error('Expected array');
const ids=new Set(); for(const r of rows){
 if(!/^P[0-9]{2,5}$/.test(r.id)||ids.has(r.id)||r.consent!==true)throw Error('Unique anonymous ID and consent required');ids.add(r.id);
 for(const k of ['actualCallMinutes','amountDisputed','actualPriceOffered','actualCostINR','daysAvoided'])if(r[k]!=null&&(!Number.isFinite(r[k])||r[k]<0))throw Error('Invalid '+k);
}
const fraction=(field,yes=true)=>{const known=rows.filter(r=>typeof r[field]==='boolean');return {yes:known.filter(r=>r[field]===yes).length,n:known.length,rate:known.length?known.filter(r=>r[field]===yes).length/known.length:null}};
const measured=rows.filter(r=>typeof r.actualCostINR==='number'&&typeof r.actualCallMinutes==='number');
const priced=rows.filter(r=>typeof r.actualPriceOffered==='number' && typeof r.priceAccepted==='boolean');
const realized=rows.filter(r=>typeof r.actualPricePaid==='number'&&typeof r.actualCostINR==='number');
console.log(JSON.stringify({participants:rows.length,scope:'Consenting pilot only; no simulated personas or synthetic recordings count',callSucceeded:fraction('connectedAndTranscriptPersisted'),consumerTrusted:fraction('approvedAfterReview'),authorityAccepted:fraction('companyAcceptedRepresentation'),priceAccepted:{yes:priced.filter(r=>r.priceAccepted).length,n:priced.length},actualCost:{n:measured.length,mean:measured.length?measured.reduce((s,r)=>s+r.actualCostINR,0)/measured.length:null,meanMinutes:measured.length?measured.reduce((s,r)=>s+r.actualCallMinutes,0)/measured.length:null},paidContribution:{n:realized.length,mean:realized.length?realized.reduce((s,r)=>s+r.actualPricePaid-r.actualCostINR,0)/realized.length:null},recovered:fraction('confirmedReceipt')},null,2));
