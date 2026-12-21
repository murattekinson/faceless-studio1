// node tools/thumbs.js -> thumbs/<id>.png  (thumbs.html: .t divs with ids, window.show(id), window.READY)
const puppeteer=require('puppeteer-core');const path=require('path');const fs=require('fs');
(async()=>{fs.mkdirSync('thumbs',{recursive:true});
const br=await puppeteer.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:'new',args:['--allow-file-access-from-files','--disable-web-security']});
const pg=await br.newPage();await pg.setViewport({width:1280,height:720});const errs=[];pg.on('pageerror',e=>errs.push(e.message));
await pg.goto('file://'+path.resolve('thumbs.html'));await pg.waitForFunction('window.READY',{timeout:120000});await new Promise(r=>setTimeout(r,800));
const ids=await pg.evaluate(()=>[...document.querySelectorAll('.t')].map(e=>e.id));
for(const k of ids){await pg.evaluate(`show('${k}')`);await new Promise(r=>setTimeout(r,300));await pg.screenshot({path:`thumbs/${k}.png`})}
console.log('thumbs',ids.join(','));if(errs.length)console.log('PAGEERR',errs.slice(0,5).join(' | '));await br.close();process.exit(0)})();
