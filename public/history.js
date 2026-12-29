import {BANKS,profiles,analyze,money,importCSV,CSV_TEMPLATE,shift,SIM_DATE} from './history-engine.js';
const all=profiles(),$=id=>document.getElementById(id), fmt=money;
const E=(t,props={},...children)=>{const e=document.createElement(t);for(const[k,v]of Object.entries(props)){if(k.startsWith('on'))e.addEventListener(k.slice(2),v);else if(k==='class')e.className=v;else if(k==='text')e.textContent=v;else if(v!==null)e.setAttribute(k,v);}e.append(...children.filter(x=>x!=null));return e};
const btn=(text,click,secondary=false)=>E('button',{type:'button',class:secondary?'secondary':'',onclick:click},text);
const tag=s=>E('span',{class:'tag '+s},({actionable:'Actionable',ordinary:'No action',confirm:'Confirm first',monitor:'Monitor',matched:'Reconciled',review:'Needs review',urgent:'Urgent',credit:'Credit'})[s]||s);
let lastCSV='';let p=all[0],rows=[],answers={},selected='',call=null,clock=SIM_DATE,report,imported=false;
function load(profile){p=profile;rows=profile.rows.map(r=>({...r}));imported=!profile.synthetic;clock=p.asOf;answers={};call=null;selected=p.targetId||rows[0]?.id||'';$('search').value='';$('filter').value='all';render()}
function banks(){ $('bank').replaceChildren(...BANKS.map((name,i)=>E('option',{value:i},name)));chooseList()}
function chooseList(){const bank=BANKS[Number($('bank').value)];const options=all.filter(x=>x.bank===bank);$('profile').replaceChildren(...options.map(x=>E('option',{value:x.id},x.id+' · '+x.title)));load(options[0]);}
$('bank').onchange=chooseList;$('profile').onchange=()=>load(all.find(x=>x.id===$('profile').value));$('reset').onclick=()=>{if(imported){chooseList()}else load(all.find(x=>x.id===p.id)||all[0])};
$('consent').onchange=()=>{$('file').disabled=!$('consent').checked;if(!$('consent').checked&&imported)chooseList();};
$('clear').onclick=()=>{$('file').value='';$('consent').checked=false;$('file').disabled=true;chooseList()};
$('template').onclick=()=>{const u=URL.createObjectURL(new Blob([CSV_TEMPLATE],{type:'text/csv'}));const a=E('a',{href:u,download:'chaser-statement-template.csv'});a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)};
$('file').onchange=async()=>{try{const f=$('file').files[0];if(!f||!$('consent').checked)return;if(f.size>5000000)throw Error('Max 5 MB');let text;if(/\.pdf$/i.test(f.name)||f.type==='application/pdf'){$('importError').textContent='Reading the PDF with Sarvam Document AI…';const b64=await new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(String(r.result).split(',')[1]);r.onerror=no;r.readAsDataURL(f)});let o=localStorage.owner;if(!o){o=[...crypto.getRandomValues(new Uint8Array(16))].map(x=>x.toString(16).padStart(2,'0')).join('');localStorage.owner=o}const res=await fetch('/api/statement',{method:'POST',headers:{'content-type':'application/json','x-chaser-owner':o},body:JSON.stringify({data:b64,name:f.name})});const j=await res.json();if(!res.ok)throw Error(j.error||'Could not read the PDF');text=j.csv;lastCSV=j.csv;$('dlcsv').classList.remove('hidden')}else text=await f.text();if(!$('consent').checked)return;const data=importCSV(text);if(!data.length)throw Error('No rows to review');$('importError').textContent='';const date=new Date(Date.now()+330*60000).toISOString().slice(0,10);load({id:'local',bank:'Local imported history',title:'User export',synthetic:false,asOf:date,rows:data})}catch(e){$('importError').textContent=e.message}finally{$('file').value=''}};
$('search').oninput=renderTable;$('filter').onchange=renderTable;
function render(){
 report=analyze(rows,{asOf:clock,answers,trustedEvidence:!imported});
 $('mode').textContent=imported?'LOCAL IMPORT · NO EXTERNAL ACCESS':'SIMULATION · NO REAL BANK CONNECTION';
 $('profileMeta').textContent=imported?'Local file open. Choose a bank to return to simulation.':p.bank+' · fictional profile '+p.id+' · '+all.length+' profiles across five banks · simulated review date '+clock;
 $('clear').classList.toggle('hidden',!imported);
 $('asOf').textContent=clock;
 const actions=report.decisions.filter(d=>d.state==='actionable'), sum=actions.reduce((n,d)=>n+d.open+d.compensation,0);
 const ms=[[fmt(sum),imported?'Candidate amount (confirmed by you)':'Simulated open obligations'],[String(report.transactions.length),'Transactions reviewed'],[String(actions.length),'Actionable items'],[String(report.counts.confirm+report.counts.review),'Needs clarification']];
 $('metrics').replaceChildren(...ms.map(([a,b])=>E('div',{class:'metric'},E('strong',{},a),E('span',{},b))));
 renderActions();renderRecurring();renderTable();detail();
}
function renderActions(){
 const list=report.decisions.filter(d=>!['ordinary','matched'].includes(d.state)).sort((a,b)=>({urgent:0,actionable:1,confirm:2,review:3,monitor:4}[a.state]-({urgent:0,actionable:1,confirm:2,review:3,monitor:4}[b.state])));
 $('actions').replaceChildren(...(list.length?list.map(d=>{
 const e=E('article',{class:'action'},E('div',{class:'action-top'},E('div',{},E('b',{},d.transaction.merchant),E('strong',{},fmt(d.open+d.compensation))),tag(d.state)),E('p',{},d.reason));
 if(d.deadline)e.append(E('p',{},'Deadline: '+d.deadline+' · '+d.daysLate+' days overdue'));
 if(d.compensation)e.append(E('div',{class:'split'},E('div',{},E('span',{class:'muted'},'Principal open'),E('b',{},fmt(d.open))),E('div',{},E('span',{class:'muted'},'ATM compensation open'),E('b',{},fmt(d.compensation)))));
 if(d.state==='confirm')e.append(E('div',{class:'row'},btn('Yes, confirm',()=>{answers[d.id]='yes';selected=d.id;render()}),btn('No, not an issue',()=>{answers[d.id]='no';render()},true)));
 else if(d.state==='actionable')e.append(E('div',{class:'row'},btn(call?.id===d.id?'View resolution':'Review action',()=>{selected=d.id;if(!call||call.id!==d.id){call={id:d.id,status:'review',amount:d.open,comp:d.compensation}}render();$('detail').scrollIntoView({block:'nearest',behavior:'smooth'})})));
 else e.append(btn('Inspect evidence',()=>{selected=d.id;render();$('detail').scrollIntoView({block:'nearest'})},true));
 return e;
 }):[E('p',{class:'empty'},'No unresolved action candidates. Matching credits and normal purchases remain in history.')]));
}
function renderRecurring(){const d=report.recurring;$('recurring').replaceChildren(...(d.length?d.map(x=>E('div',{class:'rec'},E('div',{class:'pillrow'},E('b',{},x.merchant),E('b',{},fmt(x.amount))),E('p',{class:'muted'},x.cadence+' · '+x.ids.length+' occurrences · last '+x.last),btn('Inspect payments',()=>{$('search').value=x.merchant;$('filter').value='all';renderTable();},true))):[E('p',{class:'empty'},'No sufficiently regular three-payment pattern found.')]));}
function renderTable(){
 const q=$('search').value.toLowerCase(),f=$('filter').value, ds=new Map(report.decisions.map(d=>[d.id,d]));
 const tx=report.transactions.filter(t=>(!q||[t.merchant,t.reference,t.originalRef,t.id].some(v=>String(v).toLowerCase().includes(q)))&&(f==='all'||(t.direction==='credit'?f==='credit':ds.get(t.id)?.state===f))).sort((a,b)=>b.date.localeCompare(a.date)||b.id.localeCompare(a.id));
 $('count').textContent=tx.length+' / '+report.transactions.length;
 $('transactions').replaceChildren(...tx.map(t=>E('tr',{class:t.id===selected?'selected':''},E('td',{},t.date),E('td',{},E('button',{type:'button',onclick:()=>{selected=t.id;renderTable();detail()}},t.merchant),E('small',{},t.channel)),E('td',{class:t.direction==='credit'?'credit':''},(t.direction==='credit'?'+':'−')+fmt(t.amount)),E('td',{},tag(t.direction==='credit'?'credit':ds.get(t.id)?.state||'ordinary')))));
}
function detail(){
 const t=report.transactions.find(r=>r.id===selected)||report.transactions.find(r=>r.id===p.targetId)||report.transactions.at(0),box=$('detail');if(!t){box.textContent='No transactions';return}
 selected=t.id;const d=report.decisions.find(x=>x.id===t.id);
 box.replaceChildren(E('h3',{},t.merchant+' · '+fmt(t.amount)),E('div',{class:'row'},tag(d?.state||'credit'),E('span',{class:'muted'},t.id)));
 const facts=[['Date',t.date],['Source',t.source],['Payment status',t.status],['Failure evidence',imported?(answers[t.id]==='yes'?'Confirmed by you; not independently verified':'Not independently verified'):(t.proof||'No additional failure evidence')],['Reference',t.reference||'Not provided'],['Original reference',t.originalRef||'—']];
 if(d){facts.push(['Matched credits',d.matched.join(', ')||'None'],['Principal received',fmt(d.received)],['Debit not matched to reversal',fmt(d.open)],['Deadline',d.deadline||'Not established']);if(d.compensation||d.compReceived)facts.push(['ATM compensation open',fmt(d.compensation)],['Compensation matched',fmt(d.compReceived||0)],['Compensation credit IDs',(d.compMatched||[]).join(', ')||'None']);}
 box.append(E('dl',{},...facts.flatMap(([a,b])=>[E('dt',{},a),E('dd',{},b)])));
 if(d)box.append(E('p',{class:'muted'},d.reason));
 if(t.note)box.append(E('p',{class:'notice'},t.note));
 if(d?.state==='actionable'&&(!call||call.id!==t.id))box.append(btn('Review action',()=>{call={id:t.id,status:'review',amount:d.open,comp:d.compensation};detail()}));
 if(call?.id===t.id)showCall(box,d);
}
function showCall(box,d){
 const c=call;if(!d)return;
 const card=E('div',{class:'callbox'},E('b',{},imported?'Review locally — no call integration':'Simulated resolution'));
 const request='Request '+fmt(c.amount)+' outstanding principal'+(c.comp?' and '+fmt(c.comp)+' ATM compensation':'')+'. Ask for a firm credit date and a reference. Disclose AI representation; no OTPs, passwords or full account numbers.';
 if(c.status==='review'){
 card.append(E('p',{},request),E('p',{class:'muted'},imported?'Only copy this proposed action and review it independently. Your transaction is never transmitted.':'No real number is dialled. This is an illustrative company response, not the Sarvam recording or an actual bank commitment.'));
 if(imported){card.append(btn('Copy draft only',async()=>{try{await navigator.clipboard.writeText(request);card.append(E('p',{},'Draft copied. No call made.'))}catch{card.append(E('p',{},'Copy manually: '+request))}}))}
 else card.append(btn('Approve simulated call',()=>{c.status='promised';c.ref='SIM-'+p.id+'-'+(c.id.split('-').at(-1));c.due=shift(clock,3);c.history=[{ref:c.ref,due:c.due,amount:c.amount}];render()}));
 } else {
 card.append(E('p',{},'Reference '+c.ref+' · promised by '+c.due),E('blockquote',{},c.amount?'“We will credit '+fmt(c.amount)+' by '+c.due+'.”':'“We will review the remaining compensation.”'),c.comp?E('blockquote',{},'“We cannot confirm compensation at this stage.”'):null,E('p',{class:'muted'},'Scripted company response, no real voice call. A promise is not a credit.'));
 if(d.open||d.compensation){
 card.append(E('div',{class:'row'},d.open?btn('Simulate linked principal credit',()=>{clock=c.due>clock?c.due:clock;rows.push({id:c.id+'-receipt-'+rows.length,date:clock,direction:'credit',amount:d.open,merchant:'Simulated reversal',channel:'refund',status:'success',reference:c.ref+'-R',originalRef:d.transaction.reference,source:'synthetic credit event'});render()}):null,d.compensation?btn('Simulate linked compensation credit',()=>{rows.push({id:c.id+'-comp-'+rows.length,date:clock,direction:'credit',amount:d.compensation,merchant:'Simulated compensation',channel:'compensation',status:'success',reference:c.ref+'-C',originalRef:d.transaction.reference,source:'synthetic credit event'});render()},true):null));
 card.append(E('p',{class:'notice'},'Still open: '+fmt(d.open+d.compensation)+'. No closure on the promise alone.'));
 if(clock<=c.due)card.append(btn('Advance past promised date (no credit)',()=>{clock=shift(c.due,1);render()},true));
 else {card.append(E('p',{class:'notice'},'Promise date passed with an open obligation. No call made automatically.'),btn('Approve simulated follow-up',()=>{c.amount=d.open;c.comp=d.compensation;c.history.push({ref:c.ref+'-F'+c.history.length,due:shift(clock,3),amount:d.open});c.ref=c.history.at(-1).ref;c.due=c.history.at(-1).due;render()}));}
 if(c.history?.length>1)card.append(E('p',{class:'muted'},'Prior commitments retained: '+c.history.map(h=>h.ref+' due '+h.due).join(' · ')));
 }else card.append(E('p',{class:'notice'},'Simulated obligation reconciled from linked credits. No real money recovered.'));
 }
 box.append(card)
}
banks();

$('dlcsv').onclick=()=>{if(!lastCSV)return;const u=URL.createObjectURL(new Blob([lastCSV],{type:'text/csv'}));const a=document.createElement('a');a.href=u;a.download='statement-from-pdf.csv';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)};

// Demo statement: the synthetic Marigold Bank PDF, already turned into CSV by Sarvam Document AI + Chaser.
$('demoCsv').onclick=async()=>{try{const t=await (await fetch('demo-statement.csv',{cache:'no-store'})).text();const data=importCSV(t);$('importError').textContent='Loaded the demo statement (synthetic Marigold Bank PDF, converted by Document AI). Upload your own above to replace it.';load({id:'demo',bank:'Marigold Bank (synthetic demo statement)',title:'Demo PDF statement',synthetic:true,asOf:'2026-12-29',rows:data})}catch(e){$('importError').textContent=e.message}};
