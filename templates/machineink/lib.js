// component library (machineink blueprint style)
const SV=(inner,extra='')=>`<svg width="1920" height="1080" viewBox="0 0 1920 1080" ${extra}>${inner}</svg>`;
const ST='fill="none" stroke="#E3DCC2" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"';
const STA='fill="none" stroke="#E3DC95" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"';
const ST2='fill="none" stroke="#A6A867" stroke-width="2" stroke-linecap="round" vector-effect="non-scaling-stroke"';
const STR='fill="none" stroke="#D2694A" stroke-width="5" stroke-linecap="round" vector-effect="non-scaling-stroke"';
function D(x,y,html,cls='',anim='',style=''){return `<div class="abs ${cls}" style="left:${x}px;top:${y}px;${style}"${anim}>${html}</div>`}
function DC(cx,y,html,cls='',anim='',style=''){return `<div class="abs ${cls}" style="left:${cx}px;top:${y}px;transform:translateX(-50%);text-align:center;${style}"${anim}>${html}</div>`}
function corners(x,y,w,h,anim=''){const s='position:absolute;width:34px;height:34px;border:0 solid #E3DC95;';return `<div class="abs" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px"${anim}>
<div style="${s}left:0;top:0;border-left-width:4px;border-top-width:4px"></div><div style="${s}right:0;top:0;border-right-width:4px;border-top-width:4px"></div>
<div style="${s}left:0;bottom:0;border-left-width:4px;border-bottom-width:4px"></div><div style="${s}right:0;bottom:0;border-right-width:4px;border-bottom-width:4px"></div></div>`}
const CREDIT_OVR={};
function credit(k){if(CREDIT_OVR[k])return CREDIT_OVR[k];const p=PHOTOS[k];let a=(p.art||'').replace(/ from .*/,'').replace(/Unknown author.*/,'Unknown author').trim();return `${a} / ${p.lic} / Wikimedia Commons`}
function kbSet(img,ph,fx,fy,z){const sc=Math.max(1920/ph.w,1080/ph.h)*z;const w=ph.w*sc,h=ph.h*sc;let x=960-fx*w,y=540-fy*h;x=clamp(x,1920-w,0);y=clamp(y,1080-h,0);img.style.transform=`translate(${x.toFixed(1)}px,${y.toFixed(1)}px) scale(${sc.toFixed(5)})`}
// full-frame photo with Ken Burns
function P(start,key,o={}){if(!PHOTOS[key]){MISSING.push('PHOTO '+key);return BP(start,Object.assign({name:'noP:'+key},o),s=>DC(960,380,o.label||'',  'ser',A('up',s.t0+.1,.5),'font-size:90px;width:1600px')+DC(960,560,o.sub||'','mono ac',A('fade',s.t0+.4,.4),'font-size:34px;letter-spacing:5px')+(o.extra?o.extra(s):''))}return SC(start,Object.assign({cls:'ph',nozoom:true,name:'P:'+key},o),s=>{
  const ph=PHOTOS[key];let h=`<img class="kb" src="photos/${key}.jpg"><div class="shade"></div>`;
  if(o.label)h+=D(56,112,o.label+(o.sub?`<small>${o.sub}</small>`:''),'lab',A('right',s.t0+.3,.5));
  h+=`<div class="cred">Photo: ${credit(key)}</div>`;
  if(o.extra)h+=o.extra(s);s.el.innerHTML=h;const img=s.el.querySelector('img.kb');
  const f=o.f||[.5,.5,1.03],g=o.to||[f[0],f[1],f[2]+.1];
  s.u(t=>{const p=pr(t,s.t0,s.t1);kbSet(img,ph,lerp(f[0],g[0],p),lerp(f[1],g[1],p),lerp(f[2],g[2],p))});
  if(o.after)o.after(s)})}
// framed print on blueprint
function PF(start,key,o={}){if(!PHOTOS[key]){MISSING.push('PHOTO '+key);return BP(start,Object.assign({name:'noPF:'+key},o),s=>o.text?o.text(s,700):'')}return SC(start,Object.assign({name:'PF:'+key},o),s=>{
  const ph=PHOTOS[key];const mw=o.w||760,mh=o.h||660;const k=Math.min(mw/ph.w,mh/ph.h);const w=Math.round(ph.w*k),h=Math.round(ph.h*k);
  const x=o.side==='left'?150:1920-150-w-28,y=Math.round((o.cy||470)-h/2-14);
  let html=`<div class="abs" style="left:${x}px;top:${y}px;padding:14px;background:#E3DCC2;box-shadow:0 30px 70px rgba(0,0,0,.65);rotate:${o.rot??-1.5}deg"${A('up',s.t0+.05,.6)}><img src="photos/${key}.jpg" style="display:block;width:${w}px;height:${h}px;object-fit:cover"></div>`;
  html+=`<div class="cred">Photo: ${credit(key)}</div>`;
  const tx=o.side==='left'?x+w+130:150;
  if(o.text)html+=o.text(s,tx);
  s.el.innerHTML=html;if(o.after)o.after(s)})}
// generic blueprint scene
function BP(start,o,html,after){return SC(start,o,s=>{s.el.innerHTML=typeof html==='function'?html(s):html;if(after)after(s)})}

// analog/digital gauge
function gauge(id,cx,cy,R,o={}){let g='';const t=o.t??0;
  g+=`<circle cx="${cx}" cy="${cy}" r="${R}" ${ST}${A('draw',t,1)}/><circle cx="${cx}" cy="${cy}" r="${R-16}" ${ST2}${A('draw',t+.1,1)}/>`;
  for(let i=0;i<=100;i++){const a=(135+270*i/100)*Math.PI/180;const maj=i%10===0;const r1=R-24,r2=R-(maj?62:40);
    g+=`<line x1="${(cx+r1*Math.cos(a)).toFixed(1)}" y1="${(cy+r1*Math.sin(a)).toFixed(1)}" x2="${(cx+r2*Math.cos(a)).toFixed(1)}" y2="${(cy+r2*Math.sin(a)).toFixed(1)}" stroke="${i>=90?'#D2694A':(maj?'#E3DCC2':'#A6A867')}" stroke-width="${maj?4:2}"${A('fade',t+.3+i*.006,.2)}/>`;
    if(maj){const r3=R-96;g+=`<text x="${(cx+r3*Math.cos(a)).toFixed(1)}" y="${(cy+r3*Math.sin(a)+12).toFixed(1)}" text-anchor="middle" font-family="JB" font-weight="700" font-size="${Math.round(R/8.5)}" fill="${i>=90?'#D2694A':'#E3DCC2'}"${A('fade',t+.4+i*.006,.3)}>${i/10}</text>`}}
  const a0=(135+270*.9)*Math.PI/180,a1=(135+270)*Math.PI/180,rr=R-8;
  g+=`<path d="M${cx+rr*Math.cos(a0)} ${cy+rr*Math.sin(a0)} A${rr} ${rr} 0 0 1 ${cx+rr*Math.cos(a1)} ${cy+rr*Math.sin(a1)}" ${STR} stroke-width="10"${A('draw',t+.5,.6)}/>`;
  if(o.ghost)g+=`<g id="${id}g" opacity="0"><line x1="${cx}" y1="${cy}" x2="${cx+R-40}" y2="${cy}" stroke="#E3DC95" stroke-width="8" stroke-linecap="round" opacity=".45"/></g>`;
  g+=`<g id="${id}n"><line x1="${cx-30}" y1="${cy}" x2="${cx+R-40}" y2="${cy}" stroke="${o.nc||'#E3DC95'}" stroke-width="8" stroke-linecap="round"/></g><circle cx="${cx}" cy="${cy}" r="18" fill="#1B2021" stroke="#E3DC95" stroke-width="4"/>`;
  if(o.lab)g+=`<text x="${cx}" y="${cy+R*0.36}" text-anchor="middle" font-family="JB" font-size="24" letter-spacing="3" fill="#A6A867">${o.lab}</text>`;
  return g}
function setNeedle(root,id,cx,cy,rpm,ghost){const n=root.querySelector('#'+id+'n');n.setAttribute('transform',`rotate(${(135+270*clamp(rpm,0,10000)/10000).toFixed(2)} ${cx} ${cy})`)}
function setGhost(root,id,cx,cy,rpm,op){const n=root.querySelector('#'+id+'g');n.setAttribute('transform',`rotate(${(135+270*clamp(rpm,0,10000)/10000).toFixed(2)} ${cx} ${cy})`);n.setAttribute('opacity',op)}
// rev profile: blip idle->9000 in 0.6 s, hold, fall
function revProfile(lt,starts){let r=900;for(const s0 of starts){const x=lt-s0;if(x<0)continue;if(x<.6)r=Math.max(r,900+8100*eio(x/.6));else if(x<.9)r=Math.max(r,9000);else if(x<1.9)r=Math.max(r,9000-8100*eo((x-.9)/1));}return r}
function lagSim(lt,f,tau){let y=f(0),dt=1/120;let v=0;for(let x=0;x<lt;x+=dt){const tg=f(x);const acc=(tg-y)/(tau*tau)-2*v/tau*0.55;v+=acc*dt;y+=v*dt}return y}
function personIcon(x,y,s,t,st=ST){return `<g transform="translate(${x},${y}) scale(${s})"><circle cx="50" cy="38" r="30" ${st}${A('draw',t,.6)}/><path d="M0 150 C0 95 25 78 50 78 C75 78 100 95 100 150" ${st}${A('draw',t+.2,.6)}/></g>`}
function dossier(x,y,name,role,t,o={}){return `<div class="abs box" style="left:${x}px;top:${y}px;width:${o.w||620}px;padding:28px 32px"${A('up',t,.5)}>
  <div class="mono ac2" style="font-size:20px;letter-spacing:4px">${o.tag||'PERSON FILE'}</div>
  <div style="display:flex;gap:28px;margin-top:18px;align-items:center"><div style="width:150px;height:180px;border:2px dashed #51513D;display:flex;align-items:center;justify-content:center;flex:none"><svg width="150" height="180" style="position:relative">${personIcon(25,22,1,t+.2,ST2)}</svg></div>
  <div><div class="ser" style="font-size:50px">${name}</div><div class="mono ac" style="font-size:22px;margin-top:12px;line-height:1.4">${role}</div></div></div></div>`}
function srcCard(x,y,pub,title,meta,t){return `<div class="abs box" style="left:${x}px;top:${y}px;width:1000px;padding:34px 40px"${A('up',t,.5)}>
  <div class="mono ac2" style="font-size:20px;letter-spacing:4px">SOURCE</div><div class="ser" style="font-size:58px;margin-top:14px">${pub}</div>
  <div class="ser" style="font-size:30px;font-style:italic;font-weight:400;margin-top:16px;color:rgba(227,220,194,.85)"${A('fade',t+.4,.5)}>${title}</div>
  <div class="mono ac" style="font-size:22px;margin-top:20px"${A('fade',t+.8,.4)}>${meta}</div></div>`}
// quote scene
function QUOTE(start,phrase,count,who,o={}){return SC(start,Object.assign({name:'Q'},o),s=>{const ws=syncWords(phrase,count);nocapsFor(ws);
  s.el.innerHTML=`<div class="abs ser" style="left:110px;top:${o.top||220}px;font-size:300px;color:#E3DC95;opacity:.5;line-height:1">“</div>
  <div class="abs ser" style="left:300px;top:${o.top?o.top+90:340}px;width:1420px;font-size:${o.size||88}px;line-height:1.15;font-style:italic">${syncHTML(ws)}</div>
  ${D(300,o.wy||740,'— '+who,'mono ac2','',`font-size:28px`)}${o.extra?o.extra(s):''}`;syncUpdate(s);if(o.after)o.after(s)})}
// timeline helper: points [{x,lab,sub,t}]
function timeline(y,x0,x1,pts,t,dur=1){let g=`<line x1="${x0}" y1="${y}" x2="${x1}" y2="${y}" ${ST}${A('draw',t,dur)}/>`;let h='';
  pts.forEach(p=>{g+=`<circle cx="${p.x}" cy="${y}" r="14" fill="#1B2021" stroke="${p.hl?'#E3DC95':'#E3DCC2'}" stroke-width="4"${A('pop',p.t,.4)}/>`;
    h+=DC(p.x,y-110,p.lab,'mono '+(p.hl?'ac':''),A('up',p.t,.4),'font-size:44px;font-weight:700');if(p.sub)h+=DC(p.x,y+40,p.sub,'mono ac2',A('up',p.t+.15,.4),'font-size:22px;letter-spacing:3px')});
  return {g,h}}
function bar(x,y,w,h,t,d=.8,col='#E3DC95'){return `<div class="abs" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px;background:${col};transform-origin:left center"${A('grow',t,d)}></div>`}
function barV(x,y,w,h,t,d=.8,col='#E3DC95'){return `<div class="abs" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px;background:${col};transform-origin:center bottom"${A('growy',t,d)}></div>`}
function counter(x,y,from,to,t,d,o={}){return `<div class="abs ${o.cls||'big'}" style="left:${x}px;top:${y}px;font-size:${o.size||200}px;${o.center?'transform:translateX(-50%);':''}${o.style||''}" data-from="${from}" data-to="${to}" data-pre="${o.pre||''}" data-suf="${o.suf||''}" data-dec="${o.dec||0}" data-y="${o.year?1:''}"${A('count',t,d,'fade',o.show??t-.15,.2)}>${o.pre||''}${o.year?from:fmt(from,o.dec||0)}${o.suf||''}</div>`}
function stamp(x,y,text,t,o={}){return `<div class="abs stamp" style="left:${x}px;top:${y}px;${o.style||''}"${A('stamp',t,.35)}>${text}</div>`}

// ================= turbo vs supercharger drawings =================
function rot(root,id,deg,cx,cy){const e=root.querySelector('#'+id);if(e)e.setAttribute('transform',`rotate(${deg.toFixed(1)} ${cx} ${cy})`)}
function wheel(id,cx,cy,r,n,st){let g=`<g id="${id}"><circle cx="${cx}" cy="${cy}" r="${r*.22}" ${st}/>`;
  for(let i=0;i<n;i++){const a=i/n*Math.PI*2,b=a+0.55;const x1=cx+r*.24*Math.cos(a),y1=cy+r*.24*Math.sin(a),xm=cx+r*.7*Math.cos(a+.2),ym=cy+r*.7*Math.sin(a+.2),x2=cx+r*Math.cos(b),y2=cy+r*Math.sin(b);
    g+=`<path d="M${x1.toFixed(1)} ${y1.toFixed(1)} Q${xm.toFixed(1)} ${ym.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}" ${st}/>`}
  return g+`<circle cx="${cx}" cy="${cy}" r="${r}" ${ST2} stroke-dasharray="6 10"/></g>`}
function volute(cx,cy,r0,r1,dir=1){let d='';for(let i=0;i<=40;i++){const a=dir*(i/40*Math.PI*1.75)-Math.PI/2;const r=r0+(r1-r0)*i/40;d+=(i?' L':'M')+(cx+r*Math.cos(a)).toFixed(1)+' '+(cy+r*Math.sin(a)).toFixed(1)}
  const aE=dir*Math.PI*1.75-Math.PI/2;const ex=cx+r1*Math.cos(aE),ey=cy+r1*Math.sin(aE);return d}
// turbo: compressor (left) + turbine (right) on a shaft. local box ~ -330..330 x -170..170
function turboG(id,x,y,s,t,o={}){const st=o.st||ST,sta=o.sta||STA;let g=`<g transform="translate(${x},${y}) scale(${s})">`;
  g+=`<path d="${volute(-190,0,120,165,1)}" ${st}${A('draw',t,1)}/><path d="${volute(190,0,120,160,-1)}" ${STR}${A('draw',t+.15,1)}/>`;
  g+=`<rect x="-80" y="-34" width="160" height="68" rx="10" ${ST2}${A('draw',t+.3,.7)}/><line x1="-190" y1="0" x2="190" y2="0" ${sta}${A('draw',t+.4,.6)}/>`;
  g+=`<g${A('fade',t+.5,.5)}>${wheel(id+'c',-190,0,95,8,sta)}${wheel(id+'t',190,0,95,10,STR)}</g>`;
  if(o.labels!==false){g+=`<text x="-190" y="215" text-anchor="middle" font-family="JB" font-weight="700" font-size="26" letter-spacing="3" fill="#E3DC95"${A('fade',t+.8,.4)}>COMPRESSOR</text><text x="190" y="215" text-anchor="middle" font-family="JB" font-weight="700" font-size="26" letter-spacing="3" fill="#D2694A"${A('fade',t+.9,.4)}>TURBINE</text>`}
  return g+'</g>'}
function turboSpin(s,id,x,y,s_,speed){s.u((t,lt)=>{const a=typeof speed==='function'?speed(lt):lt*speed;rot(s.el,id+'c',a,-190,0);rot(s.el,id+'t',a,190,0)})}
// roots rotor pair inside a casing; local box ~ -220..220 x -150..150
function lobe(cx,cy,a,b,lobes=2){let d='';for(let i=0;i<=72;i++){const th=i/72*Math.PI*2;const r=a+b*Math.cos(lobes*th);d+=(i?' L':'M')+(cx+r*Math.cos(th)).toFixed(1)+' '+(cy+r*Math.sin(th)).toFixed(1)}return d+'Z'}
function rootsG(id,x,y,s,t,o={}){let g=`<g transform="translate(${x},${y}) scale(${s})">`;
  g+=`<path d="M-90 -140 A140 140 0 0 0 -90 140 L90 140 A140 140 0 0 0 90 -140 Z" ${ST}${A('draw',t,1)}/>`;
  g+=`<g${A('fade',t+.4,.5)}><g id="${id}a"><path d="${lobe(-72,0,64,32,3)}" ${STA}/><circle cx="-72" cy="0" r="10" fill="#E3DC95"/></g><g id="${id}b"><path d="${lobe(72,0,64,32,3)}" ${STA}/><circle cx="72" cy="0" r="10" fill="#E3DC95"/></g></g>`;
  if(o.labels){g+=`<text x="0" y="-170" text-anchor="middle" font-family="JB" font-size="24" letter-spacing="3" fill="#A6A867"${A('fade',t+.7,.4)}>AIR IN ↓</text><text x="0" y="195" text-anchor="middle" font-family="JB" font-size="24" letter-spacing="3" fill="#E3DC95"${A('fade',t+.8,.4)}>↓ TO ENGINE</text>`}
  return g+'</g>'}
function rootsSpin(s,id,speed){s.u((t,lt)=>{const a=typeof speed==='function'?speed(lt):lt*speed;rot(s.el,id+'a',a,-72,0);rot(s.el,id+'b',-a,72,0)})}
// inline engine block with pistons, crank pulley at local (0,250)
function engineG(id,x,y,s,t,o={}){const n=o.cyl||4;let g=`<g transform="translate(${x},${y}) scale(${s})">`;const w=n*110+40;
  g+=`<rect x="${-w/2}" y="-60" width="${w}" height="260" rx="14" ${ST}${A('draw',t,1)}/><rect x="${-w/2+10}" y="-110" width="${w-20}" height="50" rx="8" ${ST2}${A('draw',t+.2,.8)}/>`;
  for(let i=0;i<n;i++){const cx=-w/2+75+i*110;g+=`<rect x="${cx-40}" y="-55" width="80" height="200" ${ST2}${A('draw',t+.3+i*.08,.6)}/><g id="${id}p${i}"${A('fade',t+.5,.4)}><rect x="${cx-36}" y="40" width="72" height="50" rx="4" ${STA}/><line x1="${cx}" y1="90" x2="${cx}" y2="190" ${ST2}/></g>`}
  if(o.pulley!==false)g+=`<g${A('fade',t+.6,.4)}><circle cx="${-w/2-10}" cy="230" r="46" ${ST}/><g id="${id}k"><line x1="${-w/2-10}" y1="230" x2="${-w/2+26}" y2="230" ${STA}/></g></g>`;
  if(o.label)g+=`<text x="0" y="250" text-anchor="middle" font-family="JB" font-size="24" letter-spacing="4" fill="#A6A867"${A('fade',t+.8,.4)}>${o.label}</text>`;
  return g+'</g>'}
function engineRun(s,id,n,rpmf,w){w=w||(n*110+40);s.u((t,lt)=>{const a=typeof rpmf==='function'?rpmf(lt):lt*rpmf;for(let i=0;i<n;i++){const ph=a*Math.PI/180+[0,Math.PI,Math.PI,0,0,Math.PI][i%6];const e=s.el.querySelector('#'+id+'p'+i);if(e)e.setAttribute('transform',`translate(0 ${(-38*Math.cos(ph)).toFixed(1)})`)}rot(s.el,id+'k',a,-w/2-10,230)})}
// moving particles along a path (path must be an element with id)
function dots(id,n,col,r=7){let g='';for(let i=0;i<n;i++)g+=`<circle id="${id}d${i}" r="${r}" fill="${col}" opacity="0"/>`;return g}
function flowRun(s,pid,id,n,speed,o={}){let P=null,L=0;s.u((t,lt)=>{if(!P){P=s.el.querySelector('#'+pid);L=P.getTotalLength()}
  const on=o.from!==undefined?clamp((t-o.from)/.4):1;const sp=typeof speed==='function'?speed(lt):speed;
  for(let i=0;i<n;i++){const e=s.el.querySelector('#'+id+'d'+i);let u=((i/n)+(o.phase?o.phase(lt):lt*sp))%1;if(u<0)u+=1;const p=P.getPointAtLength(u*L);e.setAttribute('cx',p.x.toFixed(1));e.setAttribute('cy',p.y.toFixed(1));e.setAttribute('opacity',(on*Math.min(1,u*8,(1-u)*8)*(o.op||1)).toFixed(2))}})}
// mountain silhouette
function mountain(x0,y0,w,h,t){const d=`M${x0} ${y0} L${x0+w*.18} ${y0-h*.35} L${x0+w*.3} ${y0-h*.28} L${x0+w*.47} ${y0-h*.86} L${x0+w*.52} ${y0-h} L${x0+w*.58} ${y0-h*.9} L${x0+w*.74} ${y0-h*.42} L${x0+w*.86} ${y0-h*.5} L${x0+w} ${y0}`;return `<path d="${d}" fill="rgba(227,220,194,.05)" ${ST}${A('draw',t,1.6)}/>`}
// simple top-view plane
function plane(x,y,s,t,st){st=st||ST;return `<g transform="translate(${x},${y}) scale(${s})"><path d="M0 -120 C12 -110 14 -70 14 -30 L150 10 L150 30 L14 10 L10 80 L50 105 L50 120 L0 108 L-50 120 L-50 105 L-10 80 L-14 10 L-150 30 L-150 10 L-14 -30 C-14 -70 -12 -110 0 -120 Z" ${st}${A('draw',t,1)}/></g>`}
// generic car side (sedan / muscle)
function carSide(x,y,s,t,st){st=st||ST;return `<g transform="translate(${x},${y}) scale(${s})"><path d="M20 150 L30 110 L150 95 L230 40 L430 35 L520 95 L640 110 L650 150 L560 150 A50 50 0 0 0 460 150 L200 150 A50 50 0 0 0 100 150 Z" ${st}${A('draw',t,1.2)}/><circle cx="150" cy="152" r="42" ${st}${A('draw',t+.3,.6)}/><circle cx="510" cy="152" r="42" ${st}${A('draw',t+.3,.6)}/><path d="M250 50 L300 95 M330 42 L330 95" ${ST2}${A('draw',t+.6,.5)}/></g>`}
function truck(x,y,s,t,st){st=st||ST;return `<g transform="translate(${x},${y}) scale(${s})"><path d="M10 150 L10 95 L300 95 L310 40 L430 40 L490 95 L560 105 L570 150 L500 150 A45 45 0 0 0 410 150 L170 150 A45 45 0 0 0 80 150 Z" ${st}${A('draw',t,1)}/><circle cx="125" cy="152" r="38" ${st}${A('draw',t+.3,.5)}/><circle cx="455" cy="152" r="38" ${st}${A('draw',t+.3,.5)}/><path d="M320 50 L320 95 M380 48 L380 95" ${ST2}${A('draw',t+.5,.4)}/></g>`}
function key(x,y,s,col,t){return `<g transform="translate(${x},${y}) scale(${s})"${A('pop',t,.5)}><rect x="-70" y="-110" width="140" height="190" rx="50" fill="${col}" stroke="#E3DCC2" stroke-width="4"/><circle cx="0" cy="-50" r="16" fill="#1B2021"/><rect x="-18" y="80" width="36" height="200" fill="#A6A867"/><rect x="18" y="200" width="30" height="20" fill="#A6A867"/><rect x="18" y="240" width="22" height="20" fill="#A6A867"/></g>`}
// axes + curve graph helper; pts in data coords; returns svg string
function graph(o){const {x,y,w,h,t}=o;let g=`<line x1="${x}" y1="${y+h}" x2="${x+w}" y2="${y+h}" ${ST}${A('draw',t,.6)}/><line x1="${x}" y1="${y+h}" x2="${x}" y2="${y}" ${ST}${A('draw',t,.6)}/>`;
  if(o.xl)g+=`<text x="${x+w}" y="${y+h+50}" text-anchor="end" font-family="JB" font-size="24" letter-spacing="3" fill="#A6A867"${A('fade',t+.3,.3)}>${o.xl}</text>`;
  if(o.yl)g+=`<text x="${x-20}" y="${y-20}" font-family="JB" font-size="24" letter-spacing="3" fill="#A6A867"${A('fade',t+.3,.3)}>${o.yl}</text>`;
  (o.curves||[]).forEach(c=>{const d=c.pts.map((p,i)=>(i?'L':'M')+(x+p[0]*w).toFixed(1)+' '+(y+h-p[1]*h).toFixed(1)).join(' ');g+=`<path d="${d}" fill="none" stroke="${c.col||'#E3DC95'}" stroke-width="${c.sw||7}" stroke-linecap="round" stroke-linejoin="round"${c.dash?` stroke-dasharray="${c.dash}"`:''}${A('draw',c.t,c.d||1.2)}/>`;
    if(c.lab)g+=`<text x="${x+c.lx*w}" y="${y+h-c.ly*h}" font-family="JB" font-weight="700" font-size="28" letter-spacing="3" fill="${c.col||'#E3DC95'}"${A('fade',c.t+(c.d||1.2)*.7,.3)}>${c.lab}</text>`});
  return g}
function fn2pts(f,n=60){const a=[];for(let i=0;i<=n;i++)a.push([i/n,f(i/n)]);return a}
function patent(x,y,head,title,meta,t,o={}){return `<div class="abs" style="left:${x}px;top:${y}px;width:${o.w||760}px;padding:40px 46px;background:#E3DCC2;color:#1B2021;box-shadow:0 30px 60px rgba(0,0,0,.6);rotate:${o.rot??-1.5}deg"${A('up',t,.5)}>
  <div style="font:700 24px JB;letter-spacing:5px;color:#51513D">${head}</div><div style="font:600 64px/1.08 Plex;margin-top:18px"${A('type',t+.3,.9)}>${title}</div>
  <div style="height:3px;background:#1B2021;margin:26px 0 20px"></div><div style="font:400 26px/1.5 JB;color:#3a3a2a">${meta}</div>${o.inner||''}</div>`}
function vs(t,ltxt='TURBO',rtxt='SUPERCHARGER'){return DC(520,760,ltxt,'mono ac',A('up',t+.3,.4),'font-size:40px;font-weight:700;letter-spacing:8px')+DC(1400,760,rtxt,'mono ac',A('up',t+.4,.4),'font-size:40px;font-weight:700;letter-spacing:8px')+DC(960,430,'VS','big',A('pop',t+.6,.4),'font-size:120px;color:#D2694A')}
function iconGrid(x,y,cols,rows,gap,hl,t,o={}){let h='';const n=cols*rows;for(let i=0;i<n;i++){const cx=x+(i%cols)*gap,cy=y+Math.floor(i/cols)*gap;const on=i<hl;h+=`<rect x="${cx}" y="${cy}" width="${gap*.72}" height="${gap*.72}" rx="${gap*.12}" fill="${on?'#E3DC95':'none'}" stroke="${on?'#E3DC95':'#51513D'}" stroke-width="2"${A('fade',t+(on?(o.hlT||0)+i*(o.step||.02):i*.004),.2)}/>`}return h}
function donut(cx,cy,r,frac,t,d=1.2,col='#E3DC95'){return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#51513D" stroke-width="44"/><circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${col}" stroke-width="44" pathLength="1" stroke-dasharray="${frac} 1" style="rotate:-90deg;transform-origin:${cx}px ${cy}px"${A('fade',t,.2)} data-dn="${t},${d},${frac}"/>`}
function wave(x,y,w,amp,freq,col,t,ph=0){let d='';for(let i=0;i<=120;i++){const u=i/120;d+=(i?' L':'M')+(x+u*w).toFixed(1)+' '+(y+amp*Math.sin(u*freq*Math.PI*2+ph)*Math.sin(u*Math.PI)).toFixed(1)}return `<path d="${d}" fill="none" stroke="${col}" stroke-width="5"${A('draw',t,1)}/>`}
function pill(x,y,txt,t,o={}){return D(x,y,txt,'chip',A(o.a||'pop',t,.4),o.style||'')}
