// Shared browser/Node deterministic reconciliation. No balances, credentials, network or model calls.
export const BANKS=['Veyr Bank','Sunrise Bank','Kestrel Bank','Marigold Bank','Ondra Bank']; // fictional banks only
export const SIM_DATE='2027-01-02';
export const RBI_URL='https://rbi.org.in/scripts/NotificationUser.aspx?Id=13807&Mode=0';
const DAY=86400000;
export const day=(s)=>{if(!/^\d{4}-\d\d-\d\d$/.test(s||''))return NaN;const n=Date.parse(s+'T00:00:00Z');return Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===s?n:NaN};
export const shift=(s,n)=>new Date(day(s)+n*DAY).toISOString().slice(0,10);
const gap=(a,b)=>(day(b)-day(a))/DAY;
const validAmount=n=>Number.isSafeInteger(n)&&n>0&&n<=10000000000;
export const money=n=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:2}).format(n/100);
const clean=s=>String(s??'').trim().slice(0,180);
const norm=s=>clean(s).toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
export function normalizeRows(rows){
 if(!Array.isArray(rows)||rows.length>10000)throw Error('An import must contain at most 10,000 rows.');
 const seen=new Set();
 return rows.map((r,i)=>{
  const id=clean(r.id), date=clean(r.date), direction=clean(r.direction).toLowerCase(), amount=Number(r.amount);
  if(!id||seen.has(id)||!Number.isFinite(day(date))||!['debit','credit'].includes(direction)||!validAmount(amount))throw Error('Invalid or duplicate transaction on row '+(i+1));
  seen.add(id);
  return {id,date,direction,amount,merchant:clean(r.merchant)||'Unknown description',channel:clean(r.channel)||'unknown',status:clean(r.status)||'unknown',reference:clean(r.reference),originalRef:clean(r.originalRef),source:clean(r.source)||'statement',kind:clean(r.kind)||'',proof:clean(r.proof)||'',due:clean(r.due),note:clean(r.note)};
 });
}
// Original reference, same account, credit after debit; never amount-only. Overpayments and duplicate original refs abstain.
export function analyze(rows,{asOf=SIM_DATE,answers={},trustedEvidence=false}={}){
 if(!Number.isFinite(day(asOf)))throw Error('Invalid review date');
 const tx=normalizeRows(rows).filter(r=>r.date<=asOf);
 const debits=tx.filter(r=>r.direction==='debit'),credits=tx.filter(r=>r.direction==='credit');
 const refs=new Map();for(const r of debits)if(r.reference)refs.set(r.reference,(refs.get(r.reference)||0)+1);
 const decisions=debits.map(r=>{
  const possible=credits.filter(c=>r.reference&&c.originalRef===r.reference&&c.date>=r.date&&c.channel!=='compensation');
  const total=possible.reduce((a,c)=>a+c.amount,0);
  const ambiguous=possible.length>0&&(refs.get(r.reference)!==1||total>r.amount);
  const matched=ambiguous?[]:possible;
  const received=matched.reduce((a,c)=>a+c.amount,0),open=r.amount-received;
  const base={id:r.id,transaction:r,received,open,matched:matched.map(c=>c.id),compensation:0,deadline:null,daysLate:0,action:'none',reason:'No evidence of an unresolved obligation.',state:'ordinary'};
  const out=(state,reason,extra={})=>({...base,state,reason,...extra});
  if(r.status==='unauthorized'||answers[r.id]==='unauthorized')return out('urgent','Potential unauthorised payment. Contact the bank/payment app via its official fraud channel now; no ordinary recovery call.',{action:'fraud'});
  if(ambiguous)return out('review','Credit linkage is ambiguous or exceeds debit. Verify references before treating as a refund.');
  const type=r.kind||r.channel;
  const proof=trustedEvidence?r.proof:'';
  const confirmed=answers[r.id]==='yes'||proof==='failed' || proof==='refund_confirmed'||proof==='mandate_revoked';
  if(answers[r.id]==='no')return out('ordinary','Consumer confirmed that the intended transaction succeeded or no refund is due.');
  const isATM=type==='atm',isUPI=type==='upi_transfer'||type==='upi_merchant',isMandate=type==='mandate',isRefund=type==='merchant_refund';
  const hasClaim=isATM||isRefund||isMandate||r.status==='failed'||(isUPI&&proof==='failed');
  if(!hasClaim&&received===r.amount)return out('matched','Exact original-reference credit matches this debit. No recovery action.');
  if(!hasClaim)return out('ordinary','No evidence of failure; a debit alone is not an obligation.');
  if(!confirmed){
   if(received===r.amount)return out('matched','Exact original-reference credit matches this debit; no principal is open. No compensation inferred without failure evidence.');
   return out('confirm',isATM?'Did the ATM debit occur without cash being dispensed?':isRefund?'Was a refund actually approved, and is its due date supported?':isMandate?'Was the mandate revoked before this debit?':'Was this payment debited without the beneficiary or merchant receiving it?',{action:'confirm'});
  }
  // Imported claims require the separate confirmation above; dates supplied by statement are not treated as confirmed merchant deadlines.
  const allowed=isATM?5:type==='upi_transfer'?1:type==='upi_merchant'?5:isMandate?1:null;
  const deadline=allowed!==null?shift(r.date,allowed):isRefund&&Number.isFinite(day(r.due))&&r.due>=r.date?r.due:null;
  if(!deadline)return out('review','Refund due date is missing or invalid. No claim until the promised deadline is supported.');
  const settled=received===r.amount&&matched.length?matched.map(c=>c.date).sort().at(-1):asOf;
  const daysLate=Math.max(0,gap(deadline,settled));
  // Compensation only ATM, after failure confirmed, using date of full linked principal return or current date.
  const grossCompensation=isATM&&r.date>='2026-12-24'?daysLate*10000:0;
  const compCredits=credits.filter(c=>r.reference&&refs.get(r.reference)===1&&c.originalRef===r.reference&&c.date>=r.date&&c.channel==='compensation');
  const compReceived=compCredits.reduce((a,c)=>a+c.amount,0);
  if(compReceived>grossCompensation)return out('review','Compensation credit exceeds calculated amount; verify before closing.',{deadline,daysLate});
  const compensation=grossCompensation-compReceived;
  const details={deadline,daysLate,compensation,compReceived,compMatched:compCredits.map(c=>c.id)};
  if(!open&&!compensation)return out('matched','Exact linked credit reconciled. No outstanding principal or calculated ATM compensation.',details);
  if(open&&asOf<=deadline)return out('monitor','Within the documented resolution window. No call yet.',details);
  return out('actionable',open===0?'Principal reconciled; calculated ATM compensation still needs verification.':received?'Verified partial linked credit; pursue only what is still open.':'Failure or refund confirmed; documented deadline passed and no matching full credit found.',{...details,action:'review_call'});
 });
 return {transactions:tx,decisions,recurring:recurring(tx),counts:Object.fromEntries(['ordinary','actionable','confirm','monitor','matched','review','urgent'].map(s=>[s,decisions.filter(d=>d.state===s).length]))};
}
// Repeated merchant/direction/amount with regular consecutive intervals. Observations only, never evidence of a debt or mandate.
export function recurring(tx){
 const g=new Map();for(const r of tx){if(r.direction!=='debit'||r.status==='failed'||r.status==='unauthorized'||!norm(r.merchant)||norm(r.merchant)==='unknown description')continue;
 const key=norm(r.merchant)+'|'+r.amount; if(!g.has(key))g.set(key,[]);g.get(key).push(r);}
 return [...g.values()].flatMap(a=>{const s=a.sort((x,y)=>x.date.localeCompare(y.date));if(s.length<3)return [];
 const dif=s.slice(1).map((x,i)=>gap(s[i].date,x.date));const cadence=dif.every(d=>d>=25&&d<=35)?'Approximately monthly':dif.every(d=>d>=6&&d<=8)?'Approximately weekly':null;
 return cadence?[{merchant:s[0].merchant,amount:s[0].amount,cadence,ids:s.map(r=>r.id),last:s.at(-1).date}]:[];});
}
export const SCENARIOS=[
 ['ATM cash not dispensed','actionable'],['UPI beneficiary not credited','actionable'],['Merchant refund overdue','actionable'],['Partial refund outstanding','actionable'],['Refund already returned','matched'],['Legitimate repeated purchase','ordinary'],['Within reversal window','monitor'],['Same amount, unrelated credit','actionable'],['Debit after revoked mandate','actionable'],['ATM outcome unknown','confirm']
];
export function profiles(){
 return BANKS.flatMap((bank,b)=>SCENARIOS.map(([title,expected],k)=>{
  const id='P'+String(b*10+k+1).padStart(2,'0');const rows=[];let seq=0;const add=(r)=>{const n=++seq;const x={id:id+'-'+n,date:'2026-12-28',direction:'debit',amount:10000,merchant:'Daily essentials',channel:'upi_merchant',status:'success',reference:id+'R'+n,source:'synthetic statement',...r};rows.push(x);return x};
  // Ordinary varied everyday debits, salary and exact recurring examples, spread across three months.
  const merchants=['Groceries','Metro travel','Tea shop','Fuel station','Pharmacy','Campus canteen','Bookstore','Electricity','Local market','Mobile recharge','Restaurant','Rail ticket'];
  for(let j=0;j<48;j++)add({date:shift('2026-10-04',j*1.65|0),merchant:merchants[(j+k+b)%merchants.length],amount:(83+((j*137+k*19+b*73)%1800))*100});
  for(const date of ['2026-10-05','2026-11-05','2026-12-05'])add({date,merchant:'Stream plan',amount:29900,channel:'card_merchant'});
  for(const date of ['2026-10-01','2026-11-01','2026-12-01'])add({date,merchant:'Monthly salary',amount:4200000,direction:'credit',channel:'transfer'});
  const amt=k===0?500000:(700+b*180+k*150)*100;
  const target=add({date:k===6?'2027-01-01':'2026-12-25',amount:amt,merchant: ['ATM withdrawal','UPI transfer','Online order','Online order','Online order','Cafe purchase','UPI transfer','ATM withdrawal','Auto debit','ATM withdrawal'][k],
    kind:['atm','upi_transfer','merchant_refund','merchant_refund','merchant_refund','', 'upi_transfer','atm','mandate','atm'][k],
    channel:['atm','upi_transfer','card_merchant','card_merchant','card_merchant','upi_merchant','upi_transfer','atm','mandate','atm'][k],
    status:[0,1,6,7].includes(k)?'failed':k===9?'unknown':'success',
    proof:[0,1,6,7].includes(k)?'failed':[2,3,4].includes(k)?'refund_confirmed':k===8?'mandate_revoked':'',
    due:[2,3,4].includes(k)?'2026-12-29':'',note:k===9?'No cash-dispensation evidence available.':k===0?'Synthetic interview confirms no cash was dispensed.':''});
  if(k===3)add({date:'2026-12-30',merchant:'Merchant refund',amount:Math.floor(amt/2),direction:'credit',originalRef:target.reference});
  if(k===4)add({date:'2026-12-30',merchant:'Merchant refund',amount:amt,direction:'credit',originalRef:target.reference});
  if(k===5)add({date:target.date,merchant:target.merchant,amount:amt});
  if(k===7)add({date:'2026-12-29',merchant:'Friend transfer',amount:amt,direction:'credit',originalRef:id+'UNRELATED'});
  return {id,bank,title,expected,targetId:target.id,asOf:SIM_DATE,rows,synthetic:true};
 }));
}
// CSV parser: RFC-style quoted fields, explicit schema, imported amount in rupees; no network.
function csvCells(text){
 const out=[];let row=[],s='',quoted=false;
 for(let i=0;i<text.length;i++){const c=text[i];if(quoted){if(c==='"'&&text[i+1]==='"'){s+='"';i++;}else if(c==='"')quoted=false;else s+=c;}
 else if(c==='"'&&!s)quoted=true;else if(c===','){row.push(s);s='';}else if(c==='\n'){row.push(s.replace(/\r$/,''));out.push(row);row=[];s='';}else s+=c;}
 if(quoted)throw Error('Unclosed CSV quote');if(s||row.length){row.push(s.replace(/\r$/,''));out.push(row);}return out.filter(r=>r.some(x=>x.trim()));
}
export function importCSV(text){
 if(text.length>5_000_000)throw Error('CSV too large (5 MB limit).');
 const [headers,...rows]=csvCells(text.replace(/^\uFEFF/,''));
 if(!headers)throw Error('Empty CSV');
 const h=headers.map(x=>x.trim().toLowerCase().replace(/[^a-z0-9]/g,''));
 const pick=(row,...keys)=>{const k=keys.find(k=>h.includes(k));return k?row[h.indexOf(k)]||'':''};
 if(!['date','amount','direction'].every(x=>h.includes(x))||(!h.includes('merchant')&&!h.includes('description')))throw Error('Use the provided CSV template: date, amount, direction, merchant (or description). Dates YYYY-MM-DD; amount positive INR.');
 return normalizeRows(rows.map((v,i)=>{
 const raw=pick(v,'amount').trim().replace(/,/g,'');if(!/^\d+(\.\d{1,2})?$/.test(raw))throw Error('Invalid INR amount on row '+(i+2));
 const [whole,frac='']=raw.split('.');const amount=Number(whole)*100+Number(frac.padEnd(2,'0'));
 return {id:'I'+(i+1),date:pick(v,'date').trim(),direction:pick(v,'direction'),amount,merchant:pick(v,'merchant','description'),channel:pick(v,'channel'),status:pick(v,'status'),reference:pick(v,'reference'),originalRef:pick(v,'originalref'),kind:pick(v,'kind'),due:pick(v,'due'),source:'user-imported CSV'};
 }));
}
export const CSV_TEMPLATE='date,amount,direction,merchant,channel,status,reference,originalRef,kind,due\n2026-12-25,5000,debit,ATM withdrawal,atm,unknown,EXAMPLE-1,,atm,\n2026-12-05,299,debit,Stream plan,card_merchant,success,EXAMPLE-2,,,\n';
