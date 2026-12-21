// node tools/still.js page.html t1 t2 ... -> prev/<t>.jpg
const puppeteer=require('puppeteer-core');const path=require('path');
(async()=>{const [pg0,...ts]=process.argv.slice(2);
const br=await puppeteer.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:'new',args:['--allow-file-access-from-files','--disable-web-security']});
const pg=await br.newPage();const W=+process.env.W||1920,H=+process.env.H||1080;await pg.setViewport({width:W,height:H});
const errs=[];pg.on('pageerror',e=>errs.push(e.message));pg.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
await pg.goto('file://'+path.resolve(pg0)+(process.env.Q||''));await pg.waitForFunction('window.READY',{timeout:120000});
for(const t of ts){await pg.evaluate(`${process.env.FN||"render"}(${t})`);await pg.screenshot({path:`prev/${process.env.PFX||''}${t}.jpg`,type:'jpeg',quality:80})}
console.log(JSON.stringify(await pg.evaluate('window.DIAG')));if(errs.length)console.log('ERR',errs.slice(0,8));await br.close()})();
