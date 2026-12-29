// Optional dev-only browser smoke test (Playwright + Chromium installed in QA environment).
// No real API or call. Uses a temporary ledger and fake Sarvam.
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
import {spawn} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const dir=mkdtempSync(join(tmpdir(),'chaser-ui-'));
const child=spawn(process.execPath,['server.mjs'],{env:{...process.env,CHASER_FAKE:'1',CHASER_DATA:join(dir,'cases.json'),PORT:'18787'},stdio:['ignore','pipe','pipe']});
const errors=[];
let browser;
try{
 for(let i=0;i<60;i++){try{if((await fetch('http://127.0.0.1:18787/api/status')).ok)break}catch{} await new Promise(r=>setTimeout(r,100));}
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 for(const size of [{width:1440,height:900},{width:390,height:844}]){
  const ctx=await browser.newContext({viewport:size}); const p=await ctx.newPage();p.on('pageerror',e=>errors.push(String(e)));
  await p.goto('http://127.0.0.1:18787/');
  const box=await p.locator('#quickSample').boundingBox(),mic=await p.locator('#mic').boundingBox();
  if(!box||box.y+box.height>size.height||!mic||mic.y+mic.height>size.height)throw Error('First-screen CTA missing '+JSON.stringify({size,box,mic}));
  if(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth))throw Error('Horizontal overflow');
  await p.locator('#quickSample').click();
  await p.getByRole('button',{name:'Allow',exact:true}).waitFor({timeout:15000});
  await p.getByRole('button',{name:'Allow',exact:true}).click();
  await p.getByText('Still owed to you',{exact:true}).waitFor({timeout:15000});
  await p.getByRole('button',{name:'Money received…'}).click();
  await p.locator('.recv input').first().fill('5000');
  await p.locator('.recv').getByRole('button',{name:'Save',exact:true}).click();
  await p.getByText('₹300 still owed',{exact:true}).waitFor({timeout:10000});
  await p.goto('http://127.0.0.1:18787/lab.html#MC02');
  await p.getByText('Reference mismatch:',{exact:false}).first().waitFor({timeout:10000});
  if(await p.locator('audio').count()!==1)throw Error('audio missing');
  const response=await p.request.get('http://127.0.0.1:18787/lab/MC02.mp3');if(!response.ok()||(await response.body()).length<1000)throw Error('audio unavailable');
  console.log(size.width+'px: entry CTAs, sample approval, partial receipt, lab reference warning and audio asset PASS');
  await ctx.close();
 }
 if(errors.length)throw Error(errors.join('\n'));
 console.log('No browser page errors.');
}finally{await browser?.close();child.kill();rmSync(dir,{recursive:true,force:true});}
