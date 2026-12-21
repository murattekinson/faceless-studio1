// node tools/render.js page.html out.mp4 a b  (env SCALE=0.6667 CRF=18 Q=?query)
const puppeteer=require('puppeteer-core');const path=require('path');const {spawn}=require('child_process');
(async()=>{const [pg0,out,a,b]=process.argv.slice(2);const FPS=30,i0=Math.round(+a*FPS),i1=Math.round(+b*FPS);const sc=+(process.env.SCALE||1);
const W=+process.env.W||1920,H=+process.env.H||1080;
const ff=spawn('ffmpeg',['-y','-loglevel','error','-f','image2pipe','-framerate',String(FPS),'-c:v','mjpeg','-i','-','-c:v','libx264','-preset',process.env.PRESET||'medium','-crf',process.env.CRF||'18','-pix_fmt','yuv420p',out],{stdio:['pipe','inherit','inherit']});
const br=await puppeteer.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:'new',args:['--allow-file-access-from-files','--disable-web-security']});
const pg=await br.newPage();await pg.setViewport({width:W,height:H,deviceScaleFactor:sc});
pg.on('pageerror',e=>console.log('PAGEERR',e.message));
await pg.goto('file://'+path.resolve(pg0)+(process.env.Q||''));await pg.waitForFunction('window.READY',{timeout:180000});
const cdp=await pg.target().createCDPSession();const t0=Date.now();
for(let i=i0;i<i1;i++){await pg.evaluate(`${process.env.FN||"render"}(${i/FPS})`);const {data}=await cdp.send('Page.captureScreenshot',{format:'jpeg',quality:92,optimizeForSpeed:true});
  const buf=Buffer.from(data,'base64');if(!ff.stdin.write(buf))await new Promise(r=>ff.stdin.once('drain',r));
  if((i-i0)%300===0)console.log(out,i-i0,'/',i1-i0,Math.round((Date.now()-t0)/1000)+'s');}
await br.close();ff.stdin.end();ff.on('close',c=>{console.log('done',out,c,Math.round((Date.now()-t0)/1000)+'s');process.exit(c?1:0)})})();
