// Historical amount-score is not obligation-record exact match. Missing labels are NEVER passes.
import { readFileSync, writeFileSync } from 'node:fs';
export const fields=['responsibleCompany','commitmentType','amount','remedy','deadline','reference','evidence','outstanding'];
const normRef=v=>v==null?null:String(v).toUpperCase().replace(/[^A-Z0-9]/g,'');
const canonical=v=>v&&typeof v==='object'?JSON.stringify(Object.fromEntries(Object.entries(v).sort())):JSON.stringify(v);
export function evaluate(labels,predictions){
 const perField=Object.fromEntries(fields.map(f=>[f,{annotated:0,correct:0,missingPrediction:0}]));
 let complete=0,exact=0;
 for(const l of labels){
  const p=predictions.find(x=>x.id===l.id)?.record||{};
  let fully=true, correct=true;
  for(const f of fields){
   const v=l.record?.[f]; if(v===undefined){fully=false;continue;}
   const b=p[f],m=perField[f];m.annotated++;
   if(b===undefined){m.missingPrediction++;correct=false;continue;}
   const same=f==='reference'?normRef(v)===normRef(b):canonical(v)===canonical(b);
   if(same)m.correct++;else correct=false;
  }
  if(fully){complete++;if(correct)exact++;}
 }
 return {cases:labels.length,completeLabels:complete,recordExactMatches:exact,exactMatchRate:complete?exact/complete:null,perField};
}
if(process.argv[2]==='--historical'){
 const d=JSON.parse(readFileSync(new URL('../public/lab/results.json',import.meta.url)));
 const rows=d.scenarios.filter(x=>!x.blocked).map(x=>({id:x.id,workingDaysInOriginal:x.turns.some(([w,t])=>w==='B'&&/\b(working|business) days?\b/i.test(t)),expectedReference:x.label.reference??null,A:{reference:x.A.got?.reference??null,referenceMatch:normRef(x.A.got?.reference)===normRef(x.label.reference)},C:{reference:x.C.got?.reference??null,referenceMatch:normRef(x.C.got?.reference)===normRef(x.label.reference)}}));
 const audit={source:'Archived post-tuning lab, not rerun on this release',scope:'Reference string normalization (punctuation only); working-day statements flagged for reannotation. No full-record labels.',cases:rows.length,referenceMismatches:{A:rows.filter(r=>!r.A.referenceMatch).length,C:rows.filter(r=>!r.C.referenceMatch).length},workingDayCases:rows.filter(r=>r.workingDaysInOriginal).map(r=>r.id),fullRecordExactMatch:null,rows};
 writeFileSync(new URL('../public/lab/record-audit.json',import.meta.url),JSON.stringify(audit,null,2)); console.log(audit.referenceMismatches,audit.workingDayCases);
}else if(process.argv[2] && process.argv[3]){
 console.log(JSON.stringify(evaluate(JSON.parse(readFileSync(process.argv[2])),JSON.parse(readFileSync(process.argv[3]))),null,2));
}
