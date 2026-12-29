import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const dir=mkdtempSync(join(tmpdir(),'chaser-history-'));
const child=spawn(process.execPath,['server.mjs'],{env:{...process.env,CHASER_FAKE:'1',CHASER_DATA:join(dir,'cases.json'),PORT:'18788'},stdio:['ignore','pipe','pipe']});
let browser;
try{
 for(let i=0;i<60;i++){try{if((await fetch('http://127.0.0.1:18788/api/status')).ok)break}catch{}await new Promise(r=>setTimeout(r,100))}
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 for(const viewport of [{width:1440,height:900},{width:390,height:844}]){
 const page=await browser.newPage({viewport});const errors=[],posts=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(r.method()!=='GET')posts.push(r.url())});
 await page.goto('http://127.0.0.1:18788/history.html');
 await page.getByText('₹5,300.00',{exact:true}).first().waitFor();
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await page.screenshot({path:join(dir,'history-'+viewport.width+'.png'),fullPage:true});
 await page.getByRole('button',{name:'Review action',exact:true}).first().click();
 await page.getByRole('button',{name:'Approve simulated call'}).click();
 await page.getByText('Reference SIM-P01-', {exact:false}).waitFor();
 await page.getByRole('button',{name:'Simulate linked principal credit'}).click();
 await page.getByText('Still open: ₹600.00.',{exact:false}).waitFor();
 await page.getByRole('button',{name:'Simulate linked compensation credit'}).click();
 await page.getByText('Simulated obligation reconciled from linked credits.',{exact:false}).waitFor();
 await page.locator('#bank').selectOption('1');
 await page.locator('#profile').selectOption('P15');
 await page.locator('#actions').getByText('No unresolved action candidates.',{exact:false}).waitFor();
 await page.locator('#consent').check();
 await page.locator('#file').setInputFiles({name:'redacted.csv',mimeType:'text/csv',buffer:Buffer.from('date,amount,direction,merchant,channel,status,reference\n2026-10-05,299,debit,Stream plan,card_merchant,success,1\n2026-11-05,299,debit,Stream plan,card_merchant,success,2\n2026-12-05,299,debit,Stream plan,card_merchant,success,3')});
 await page.getByText('LOCAL IMPORT · NO EXTERNAL ACCESS').waitFor();await page.getByText('Approximately monthly',{exact:false}).waitFor();
 await page.getByRole('button',{name:'Clear imported history'}).click(); await page.getByText('SIMULATION · NO REAL BANK CONNECTION').waitFor();
 assert.deepEqual(errors,[]);assert.deepEqual(posts,[]);
 console.log(viewport.width+'px: profile selection, permission, linked principal/compensation, import, recurring and no network writes PASS');
 await page.close();
 }
}finally{await browser?.close();child.kill();rmSync(dir,{recursive:true,force:true})}
