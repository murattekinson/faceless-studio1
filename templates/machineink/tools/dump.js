const puppeteer=require('puppeteer-core');const path=require('path');const fs=require('fs');
(async()=>{const br=await puppeteer.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:'new',args:['--allow-file-access-from-files']});
const pg=await br.newPage();await pg.setViewport({width:1920,height:1080});const errs=[];pg.on('pageerror',e=>errs.push(e.message));await pg.goto('file://'+path.resolve('index.html'));await pg.waitForFunction('window.READY',{timeout:120000});
const d=await pg.evaluate(()=>({sfx:window.SFX,scenes:window.SCN_INFO,chapters:CHAPTERS,diag:window.DIAG}));d.pageErrors=errs;fs.writeFileSync('sfx.json',JSON.stringify(d,null,0));
console.log(d.sfx.length,'sfx',d.scenes.length,'scenes',JSON.stringify(d.diag),errs.length?'PAGEERR '+errs.join(' | '):'');await br.close();process.exit(0)})();
