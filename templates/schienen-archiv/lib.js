// Schienen Archiv — Bausteine (kanalweit). Videospezifisches in lib2.js / scenes.js
const PHOTOS=window.PHOTOS||{};
function phSrc(k){return 'photos/'+k+'.jpg'}

// Vollbild-Archivfoto mit langsamem Ken Burns (Zoom 4–8 %, leichte Fahrt).
// o: {mode:'full'|'fit', z:[z0,z1], x:[px0,px1], y:[py0,py1], pos:'50% 50%', fitH, fitW, layer}
function photo(s,key,o={}){
  const P=PHOTOS[key];if(!P){MISSING.push('PHOTO '+key);return null}
  const mode=o.mode||(P.w>=1500&&P.w/P.h>1.3?'full':'fit');
  const z=o.z||[1.0,1.06],x=o.x||[0,0],y=o.y||[0,0];
  const box=document.createElement('div');box.className='ph';if(o.style)box.style.cssText=o.style;
  let mover;
  if(mode==='full'){
    box.innerHTML=`<img class="kb" src="${phSrc(key)}" style="object-position:${o.pos||'50% 50%'};">`;mover=box.firstChild;
  }else{
    const cr=o.crop||[0,0,0,0];const cw=1-cr[1]-cr[3],chh=1-cr[0]-cr[2];
    const ar=P.w*cw/(P.h*chh);let h=o.fitH||900,w=h*ar;const mw=o.fitW||1640;if(w>mw){w=mw;h=w/ar}
    const iw=w/cw,ih=h/chh,cy=o.cy||0;
    box.innerHTML=`<img class="bgb" src="${phSrc(key)}"><div class="fitw" style="width:${w.toFixed(0)}px;height:${h.toFixed(0)}px;margin-left:${(-w/2).toFixed(0)}px;margin-top:${(-h/2+cy).toFixed(0)}px;overflow:hidden;"><img src="${phSrc(key)}" style="width:${iw.toFixed(0)}px;height:${ih.toFixed(0)}px;margin-left:${(-cr[3]*iw).toFixed(0)}px;margin-top:${(-cr[0]*ih).toFixed(0)}px;"></div>`;
    mover=box.querySelector('.fitw');
  }
  (o.parent||s.el).appendChild(box);
  s.u((t)=>{const a=o.t0??s.t0,b=o.t1??(s.t1+XF);const p=eio(pr(t,a,b));
    mover.style.transform=`translate(${lerp(x[0],x[1],p).toFixed(2)}px,${lerp(y[0],y[1],p).toFixed(2)}px) scale(${lerp(z[0],z[1],p).toFixed(4)})`;});
  return box}

// Bauchbinde: nur beim ersten Auftauchen, Serif, feine Linie, ~3 s, Fade.
function lowerThird(s,a,b,t,o={}){const d=o.dur||3.2;
  const el=document.createElement('div');el.className='lt'+(o.right?' r':'');if(o.style)el.style.cssText=o.style;
  el.innerHTML=`<div class="l"></div><div class="a">${a}</div>`+(b?`<div class="b">${b}</div>`:'');
  const sc=document.createElement('div');sc.className='lts';if(o.scrim)sc.style.cssText=o.scrim;s.el.appendChild(sc);s.el.appendChild(el);
  const ln=el.firstChild;
  s.u((tt)=>{const op=eo(pr(tt,t,t+.6))*(1-pr(tt,t+d,t+d+.6));el.style.opacity=op.toFixed(3);sc.style.opacity=op.toFixed(3);
    ln.style.transform=`scaleX(${eo(pr(tt,t,t+.9)).toFixed(3)})`;el.style.translate=`0 ${((1-eo(pr(tt,t,t+.6)))*8).toFixed(1)}px`});
  return el}

// Kanal-Signatur: Streckenkarte. Linie wächst, Stationen erscheinen als schlichte Bahnhofsschilder.
// o: {route:[keys], draw:[ta,tb], signs:{key:'r'|'l'|'t'|'b'}, signT:{key:t}, cam:[[t,cx,cy,z],...], labels:[[name,lkey,cls,t]], extra:[keys], gap:{keys,t}, ghost}
function routeMap(s,o){const M=window.MAP;
  const wrap=document.createElement('div');wrap.className='map';s.el.appendChild(wrap);
  const inner=document.createElement('div');inner.style.cssText='position:absolute;left:0;top:0;width:1920px;height:1080px;transform-origin:0 0;';wrap.appendChild(inner);
  const pts=o.route.map(k=>M.S[k].p);
  const d='M'+pts.map(p=>p.join(' ')).join(' L');
  const seg=[0];for(let i=1;i<pts.length;i++)seg.push(seg[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]));const TL=seg[seg.length-1];
  let svg=`<svg viewBox="0 0 1920 1080"><rect width="1920" height="1080" fill="#111"/>`;
  svg+=M.land.map(l=>`<path d="${l.d}" fill="#1F3A2E" stroke="#2E5E45" stroke-width="1.4" stroke-linejoin="round"/>`).join('');
  if(o.ghost)svg+=`<path d="${d}" fill="none" stroke="#C9B98F" stroke-opacity=".28" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/>`;
  svg+=`<path class="rt" d="${d}" fill="none" stroke="#C9B98F" stroke-width="6" stroke-linejoin="round" stroke-linecap="round" pathLength="1" stroke-dasharray="1" stroke-dashoffset="1"/>`;
  if(o.extra)svg+=`<path d="M${o.extra.map(k=>M.S[k].p.join(' ')).join(' L')}" fill="none" stroke="#C9B98F" stroke-width="6" stroke-linejoin="round" stroke-linecap="round"/>`;
  let gapEl='';if(o.gap){gapEl=`<path class="gp" d="M${o.gap.keys.map(k=>M.S[k].p.join(' ')).join(' L')}" fill="none" stroke="#F2EDE1" stroke-width="6" stroke-dasharray="12 12" stroke-linecap="round" stroke-linejoin="round" opacity="0"/>`}
  svg+=gapEl+'</svg>';inner.innerHTML=svg;
  const rt=inner.querySelector('.rt'),gp=inner.querySelector('.gp');
  const signs=[];
  for(const [k,side] of Object.entries(o.signs||{})){const p=M.S[k].p;const i=o.route.indexOf(k);
    const dot=document.createElement('div');dot.className='dot';dot.style.left=p[0]+'px';dot.style.top=p[1]+'px';inner.appendChild(dot);
    const sg=document.createElement('div');sg.className='sign';sg.textContent=M.S[k].n;inner.appendChild(sg);
    const off={r:[22,-20,'0 50%'],l:[-22,-20,'100% 50%'],t:[0,-62,'50% 100%'],b:[0,24,'50% 0']}[side]||[22,-20,'0 50%'];
    sg.style.left=(p[0]+off[0])+'px';sg.style.top=(p[1]+off[1])+'px';sg.style.transformOrigin=off[2];
    if(side==='l')sg.style.translate='-100% 0';if(side==='t'||side==='b')sg.style.translate='-50% 0';
    const ft=o.signT&&o.signT[k]!=null?o.signT[k]:(i>=0?lerp(o.draw[0],o.draw[1],seg[i]/TL):o.draw[0]);
    signs.push({dot,sg,ft,side})}
  const labs=(o.labels||[]).map(([txt,lk,cls,t])=>{const p=M.L[lk];const e=document.createElement('div');e.className=cls||'rlab';e.textContent=txt;
    e.style.left=p[0]+'px';e.style.top=p[1]+'px';e.style.translate='-50% -50%';inner.appendChild(e);return {e,t}});
  const cam=o.cam||[[0,960,540,1]];
  s.u((t)=>{let c=cam[0];if(t>=cam[cam.length-1][0])c=cam[cam.length-1];else for(let i=0;i<cam.length-1;i++){const a=cam[i],b=cam[i+1];if(t>=a[0]&&t<b[0]){const p=eio(pr(t,a[0],b[0]));c=[t,lerp(a[1],b[1],p),lerp(a[2],b[2],p),lerp(a[3],b[3],p)];break}}
    const z=c[3];inner.style.transform=`translate(${(960-c[1]*z).toFixed(1)}px,${(540-c[2]*z).toFixed(1)}px) scale(${z.toFixed(4)})`;
    rt.style.strokeDashoffset=(1-eio(pr(t,o.draw[0],o.draw[1]))).toFixed(4);
    for(const g of signs){const p=pr(t,g.ft-.05,g.ft+.45);g.dot.style.opacity=eo(p);g.sg.style.opacity=eo(p).toFixed(3);g.sg.style.scale=(1/z).toFixed(4);g.dot.style.scale=(lerp(.4,1,eo(p))/z).toFixed(4)}
    for(const l of labs){l.e.style.opacity=eo(pr(t,l.t,l.t+.8)).toFixed(3);l.e.style.scale=(1/z).toFixed(4)}
    if(gp){const gt=o.gap.t;gp.setAttribute('opacity',(eo(pr(t,gt,gt+.4))*(0.55+0.45*Math.abs(Math.sin((t-gt)*2.4)))).toFixed(3))}
  });
  return {wrap,inner}}

// Schlichte Zeitleiste, eine Akzentfarbe. items:[{y,tx,t}], o:{hi:index, cut:index (Linie bricht danach ab), y0}
function timeline(s,items,o={}){const el=document.createElement('div');el.className='tl';s.el.appendChild(el);
  const n=items.length,x0=300,x1=1620,Y=o.y0||560;const xs=items.map((_,i)=>x0+(x1-x0)*i/(n-1));
  const cutX=o.cut!=null?(xs[o.cut]+xs[o.cut+1])/2:x1;
  let h=`<svg width="1920" height="1080" style="position:absolute;left:0;top:0"><line class="ln" x1="${x0-80}" y1="${Y}" x2="${cutX}" y2="${Y}" stroke="#C9B98F" stroke-width="3"/>`;
  if(o.cut!=null)h+=`<line class="ln2" x1="${cutX+40}" y1="${Y}" x2="${x1+80}" y2="${Y}" stroke="#C9B98F" stroke-width="3" stroke-dasharray="10 14" opacity=".6"/>`;
  h+='</svg>';
  items.forEach((it,i)=>{h+=`<div class="tk" style="left:${xs[i]}px;top:${Y-17}px"></div><div class="yr" style="left:${xs[i]}px;top:${Y-120}px">${it.y}</div><div class="tx" style="left:${xs[i]}px;top:${Y+40}px">${it.tx||''}</div>`});
  el.innerHTML=h;const ln=el.querySelector('.ln'),ln2=el.querySelector('.ln2');
  const parts=[...el.querySelectorAll('.tk')].map((tk,i)=>[tk,tk.nextSibling,tk.nextSibling.nextSibling,items[i].t]);
  ln.setAttribute('pathLength','1');ln.style.strokeDasharray='1';
  s.u((t)=>{ln.style.strokeDashoffset=(1-eio(pr(t,o.t0??s.t0,o.t1??(s.t0+2.2)))).toFixed(4);
    if(ln2)ln2.style.opacity=(eo(pr(t,o.cutT??s.t0+2,(o.cutT??s.t0+2)+.6))*.7).toFixed(3);
    parts.forEach(([tk,yr,tx,ti],i)=>{const p=eo(pr(t,ti,ti+.6));tk.style.opacity=p;yr.style.opacity=p;tx.style.opacity=p;yr.style.translate=`-50% ${((1-p)*14).toFixed(1)}px`;
      const hi=o.hi===i&&t>=(o.hiT??ti);yr.style.color=hi?'#F2EDE1':'#C9B98F';yr.style.opacity=(p*(o.hi==null||hi?1:.55)).toFixed(3);tx.style.color=hi?'#F2EDE1':'#C9B98F'})});
  return el}

// Zwei Archivfotos nebeneinander (Vergleich)
function splitPhotos(s,k1,k2,o={}){const L=document.createElement('div');L.className='split';L.style.cssText='left:0;width:956px;';
  const R=document.createElement('div');R.className='split';R.style.cssText='left:964px;width:956px;';s.el.appendChild(L);s.el.appendChild(R);
  photo(s,k1,Object.assign({mode:'full',parent:L},o.a||{}));photo(s,k2,Object.assign({mode:'full',parent:R},o.b||{}));return [L,R]}
