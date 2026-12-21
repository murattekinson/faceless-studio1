// Schienen Archiv engine — deterministic render(t)
const FPS=30;
const C={bg:'#111111',tx:'#F2EDE1',ac:'#C9B98F',g1:'#1F3A2E',g2:'#2E5E45',red:'#9E3B2C'};
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const lerp=(a,b,p)=>a+(b-a)*p;
const pr=(t,a,b)=>b<=a?(t>=a?1:0):clamp((t-a)/(b-a));
const eo=p=>1-Math.pow(1-p,3);
const eio=p=>p<.5?4*p*p*p:1-Math.pow(-2*p+2,3)/2;
const eback=p=>{const c1=1.70158,c3=c1+1;return 1+c3*Math.pow(p-1,3)+c1*Math.pow(p-1,2)};
function rng(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const fmt=(v,d=0)=>v.toLocaleString('de-DE',{minimumFractionDigits:d,maximumFractionDigits:d});

const WORDS=window.WORDS;
const norm=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ß/g,'ss').replace(/ı/g,'i').replace(/[^a-z0-9]/g,'');
const NW=WORDS.map(w=>norm(w.w));
const DUR=window.DUR||60;
const JOB=window.JOB||{brand:'SCHIENEN-ARCHIV',kicker:'SCHIENEN-ARCHIV',intro:''};
let CUR=0;const MISSING=[];const SFX=[];const NOCAPS=[];const CHAPTERS=[];const SCENES=[];
function findW(ph,after){const p=ph.split(/\s+/).map(norm).filter(Boolean);
  for(let i=0;i<WORDS.length;i++){if(WORDS[i].s<after-0.01)continue;let ok=true;
    for(let j=0;j<p.length;j++){if(NW[i+j]!==p[j]){ok=false;break}}if(ok)return [i,i+p.length-1];}
  MISSING.push(ph+' @'+after.toFixed(1));return null;}
function at(ph,after){const r=findW(ph,after??CUR);return r?WORDS[r[0]].s:(after??CUR)+1}
function atE(ph,after){const r=findW(ph,after??CUR);return r?WORDS[r[1]].e:(after??CUR)+1.5}
function sfx(k,t,g=.5,extra){SFX.push(Object.assign({k,t:+t.toFixed(3),g},extra||{}))}
function A(...a){const o=[];for(let i=0;i<a.length;i+=3)o.push(`${a[i]} ${(+a[i+1]).toFixed(3)} ${a[i+2]}`);return ` data-a="${o.join('|')}"`}

// ---------- scene registry
const stage=document.getElementById('stage');
function SC(start,o,build){o=o||{};let t0;
  if(typeof start==='number'){t0=start;CUR=start}
  else{const r=findW(start,CUR);const ws=r?WORDS[r[0]].s:CUR+3;CUR=ws;t0=Math.max(0,ws-(o.lead??0.2))}
  const el=document.createElement('div');el.className='sc '+(o.cls||'bp');el.style.display='none';stage.appendChild(el);
  const s={t0,t1:DUR,o,el,ups:[],cut:!!o.cut,year:o.year,u(f){this.ups.push(f)}};
  build&&build(s);
  s.anims=[...el.querySelectorAll('[data-a]')].map(e=>{const list=e.dataset.a.split('|').map(x=>{const [k,t,d]=x.split(' ');return {k,t:+t,d:+d}});
    if(list.some(x=>x.k==='draw')){e.setAttribute('pathLength','1');e.style.strokeDasharray='1';e.style.strokeDashoffset='1'}
    if(list.some(x=>x.k==='type'))e.dataset.full=e.textContent;
    if(e instanceof SVGElement&&list.some(x=>/pop|stamp|grow|up|down|left|right/.test(x.k))){e.style.transformBox='fill-box';if(!e.style.transformOrigin)e.style.transformOrigin='center'}
    for(const x of list){if(x.k==='stamp')sfx('stamp',x.t,.55);if(x.k==='count')sfx('count',x.t,.3,{d:x.d});if(x.k==='pop')sfx('pop',x.t,.25)}
    return {el:e,list}});
  SCENES.push(s);return s}
function CH(title,phrase){const r=findW(phrase,CUR);const t=r?WORDS[r[0]].s:CUR;CHAPTERS.push({title,t});sfx('riser',t-1.3,.45);sfx('boom',t-0.3,.6);sfx('shimmer',t-.25,.35)}

function applyAnims(s,t){for(const a of s.anims){let op=1,tx=0,ty=0,sc=1,sx=1,sy=1,clip=null;
  for(const x of a.list){const p=x.d>0?clamp((t-x.t)/x.d):(t>=x.t?1:0);const e=eo(p);
    switch(x.k){
      case 'draw':a.el.style.strokeDashoffset=1-e;break;
      case 'fade':op*=e;break;case 'out':op*=1-e;break;
      case 'up':op*=e;ty+=(1-e)*40;break;case 'down':op*=e;ty-=(1-e)*40;break;
      case 'left':op*=e;tx+=(1-e)*80;break;case 'right':op*=e;tx-=(1-e)*80;break;
      case 'pop':op*=clamp(p*3);sc*=p>=1?1:lerp(.4,1,eback(p));break;
      case 'stamp':op*=clamp(p*4);sc*=lerp(2.4,1,eo(p));break;
      case 'grow':sx*=e;break;case 'growy':sy*=e;break;
      case 'wipe':clip=`inset(0 ${((1-e)*100).toFixed(2)}% 0 0)`;break;
      case 'type':{const f=a.el.dataset.full;a.el.textContent=f.slice(0,Math.round(f.length*p));break}
      case 'count':{const d=a.el.dataset,v=lerp(+d.from,+d.to,e);a.el.textContent=(d.pre||'')+(d.y?String(Math.round(v)):fmt(v,+(d.dec||0)))+(d.suf||'');break}
      case 'blink':op*=t<x.t?1:(Math.floor((t-x.t)*4)%2?0.25:1);break;
    }}
  a.el.style.opacity=op;a.el.style.translate=(tx||ty)?`${tx.toFixed(1)}px ${ty.toFixed(1)}px`:'';
  a.el.style.scale=(sx!==1||sy!==1)?`${(sx*sc).toFixed(4)} ${(sy*sc).toFixed(4)}`:(sc!==1?sc.toFixed(4):'');
  if(clip!==null)a.el.style.clipPath=clip;}}

// ---------- captions
const PHR=[];(function(){let cur=[];for(let i=0;i<WORDS.length;i++){const w=WORDS[i],n=WORDS[i+1];cur.push(Object.assign({i},w));
  if(cur.length>=7||/[.,;:!?]["”]?$/.test(w.w)||!n||n.s-w.e>.35){PHR.push(cur);cur=[]}}})();
PHR.forEach((p,k)=>{p.s=p[0].s;const nx=PHR[k+1];p.e=Math.min(nx?nx[0].s-0.04:1e9,p[p.length-1].e+0.6)});
const capEl=document.getElementById('caps');let capCur=-1;
const clean=w=>w.replace(/["“”]/g,'');
function renderCaps(t){let k=-1;for(let i=0;i<PHR.length;i++){if(PHR[i].s-0.08<=t&&t<PHR[i].e){k=i;break}}
  if(NOCAPS.some(r=>t>=r[0]&&t<r[1]))k=-1;
  if(k!==capCur){capCur=k;capEl.innerHTML=k<0?'':'<div class="cl">'+PHR[k].map(w=>`<span>${clean(w.w)}</span>`).join(' ')+'</div>'}
  if(k<0)return;const sp=capEl.querySelectorAll('span');PHR[k].forEach((w,j)=>{const nx=PHR[k][j+1];const on=t>=w.s-0.03&&(!nx||t<nx.s-0.03);sp[j].className=on?'on':(t>=w.s?'past':'fut')})}

// ---------- quote sync helper (big on-screen text synced word by word)
function syncWords(phrase,count,after){const r=findW(phrase,after??CUR);if(!r)return [];return WORDS.slice(r[0],r[0]+count)}
function syncHTML(ws,cls){return ws.map(w=>`<span class="sw ${cls||''}" data-s="${w.s}">${clean(w.w)}</span>`).join(' ')}
function syncUpdate(s){const sp=[...s.el.querySelectorAll('.sw')];s.u(t=>{sp.forEach((e,j)=>{const st=+e.dataset.s,nx=sp[j+1]?+sp[j+1].dataset.s:st+.6;e.classList.toggle('on',t>=st-.03&&t<nx-.03);e.classList.toggle('past',t>=nx-.03);})})}
function nocapsFor(ws,pad=.25){if(ws.length)NOCAPS.push([ws[0].s-pad,ws[ws.length-1].e+.5])}

// ---------- HUD, card, grain
const hud=document.getElementById('hud'),card=document.getElementById('card');
hud.innerHTML='<div class="brand"><b>'+JOB.brand+'</b><i></i><span id="hch">'+JOB.intro+'</span></div><div id="yr"></div>';
card.innerHTML='<div class="ck">'+JOB.kicker+'</div><div class="cband"><div class="ct"></div></div><svg width="900" height="20" class="cu"><line x1="0" y1="10" x2="900" y2="10" stroke="#C9B98F" stroke-width="4" pathLength="1" stroke-dasharray="1"/></svg>';
const gc=document.getElementById('grain'),gx=gc.getContext('2d');const GR=[];
(function(){const r=rng(7);for(let f=0;f<6;f++){const im=gx.createImageData(gc.width,gc.height);for(let i=0;i<im.data.length;i+=4){const v=r()*255;im.data[i]=im.data[i+1]=im.data[i+2]=v;im.data[i+3]=255}GR.push(im)}})();
let lastYear=null,yrT=0,hchCur='';
function renderHud(t,s){let ch=null;for(const c of CHAPTERS)if(t>=c.t+2.9)ch=c;
  const name=ch?ch.title.toUpperCase():JOB.intro;if(name!==hchCur){hchCur=name;document.getElementById('hch').textContent=name}
  const yr=document.getElementById('yr');const y=s&&s.year;yr.textContent=y||'';yr.style.opacity=y?1:0;
  let cOp=0,cc=null;for(const c of CHAPTERS){if(t>=c.t-0.3&&t<c.t+3.3){cc=c;cOp=pr(t,c.t-.3,c.t)*(1-pr(t,c.t+2.95,c.t+3.3))}}
  card.style.opacity=cOp;card.style.display=cOp>0?'flex':'none';
  if(cc){const ct=card.querySelector('.ct');if(ct.textContent!==cc.title)ct.textContent=cc.title;
    ct.style.letterSpacing=(lerp(14,2,eo(pr(t,cc.t-.3,cc.t+1.2)))).toFixed(1)+'px';
    card.querySelector('line').style.strokeDashoffset=1-eo(pr(t,cc.t,cc.t+1.1));
    card.style.scale=(1+0.03*pr(t,cc.t-.3,cc.t+3.3)).toFixed(4);card.querySelector('.cband').style.clipPath=`inset(0 ${(50*(1-eo(pr(t,cc.t-.3,cc.t+.5)))).toFixed(2)}% 0 ${(50*(1-eo(pr(t,cc.t-.3,cc.t+.5)))).toFixed(2)}%)`;}
  hud.style.opacity=1-cOp;}

// ---------- main render
let SCN=null;
function finalize(){SCENES.sort((a,b)=>a.t0-b.t0);SCENES.forEach((s,i)=>{s.t1=SCENES[i+1]?SCENES[i+1].t0:DUR;s.i=i});SCN=SCENES;
  let last=-9;SCENES.forEach((s,i)=>{if(i===0)return;if(CHAPTERS.some(c=>Math.abs(c.t-s.t0)<1.2))return;
    if(s.t0-last>=3.5){sfx(s.cut?'hit':'whoosh',s.cut?s.t0:s.t0-0.3,s.cut?.45:.32);last=s.t0}});
  window.SFX=SFX;window.SCN_INFO=SCENES.map(s=>({t0:+s.t0.toFixed(2),t1:+s.t1.toFixed(2),cls:s.o.cls||'bp',name:s.o.name||''}));
  window.DIAG={missing:MISSING,scenes:SCENES.length,long:SCENES.filter(s=>s.t1-s.t0>6.05&&!CHAPTERS.some(c=>c.t>=s.t0-.5&&c.t<s.t1)).map(s=>[s.t0.toFixed(2),(s.t1-s.t0).toFixed(2),s.o.name||s.o.cls])};}
const XF=0.3;let shown=new Set();
function render(t){if(!SCN)finalize();let i=0;for(let k=0;k<SCN.length;k++){if(SCN[k].t0<=t)i=k;else break}
  const cur=SCN[i],vis=new Set([i]);const inX=!cur.cut&&i>0&&t<cur.t0+XF;if(inX)vis.add(i-1);
  for(const k of shown)if(!vis.has(k))SCN[k].el.style.display='none';
  for(const k of vis){const s=SCN[k];s.el.style.display='block';s.el.style.zIndex=k===i?2:1;
    s.el.style.opacity=k===i&&inX?eo(pr(t,cur.t0,cur.t0+XF)):1;
    if(!s.o.nozoom)s.el.style.scale=(1+0.025*pr(t,s.t0,s.t1)).toFixed(4);
    applyAnims(s,t);for(const f of s.ups)f(t,t-s.t0,s);}
  shown=vis;renderCaps(t);renderHud(t,cur);
  gx.putImageData(GR[Math.floor(t*FPS)%6],0,0);}
window.render=render;
