// Schienen Archiv component library (archive photos, maps, timelines, documents)
const SV=(inner,extra='')=>`<svg width="1920" height="1080" viewBox="0 0 1920 1080" ${extra}>${inner}</svg>`;
const ST='fill="none" stroke="#F2EDE1" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"';
const STA='fill="none" stroke="#C9B98F" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"';
const STG='fill="none" stroke="#2E5E45" stroke-width="3" stroke-linecap="round"';
function D(x,y,html,cls='',anim='',style=''){return `<div class="abs ${cls}" style="left:${x}px;top:${y}px;${style}"${anim}>${html}</div>`}
function DC(cx,y,html,cls='',anim='',style=''){return `<div class="abs ${cls}" style="left:${cx}px;top:${y}px;transform:translateX(-50%);text-align:center;${style}"${anim}>${html}</div>`}
function corners(x,y,w,h,anim=''){const s='position:absolute;width:34px;height:34px;border:0 solid #C9B98F;';return `<div class="abs" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px"${anim}>
<div style="${s}left:0;top:0;border-left-width:4px;border-top-width:4px"></div><div style="${s}right:0;top:0;border-right-width:4px;border-top-width:4px"></div>
<div style="${s}left:0;bottom:0;border-left-width:4px;border-bottom-width:4px"></div><div style="${s}right:0;bottom:0;border-right-width:4px;border-bottom-width:4px"></div></div>`}
const CREDIT_OVR={};
function credit(k){if(CREDIT_OVR[k])return CREDIT_OVR[k];const p=PHOTOS[k];let a=(p.art||'').replace(/ from .*/,'').replace(/Unknown author.*/,'Unbekannt').replace(/Unknown photographer.*/,'Unbekannt').trim();if(a.length>48)a=a.slice(0,46)+'…';return `${a} / ${p.lic} / Wikimedia Commons`}
function kbSet(img,ph,fx,fy,z){const sc=Math.max(1920/ph.w,1080/ph.h)*z;const w=ph.w*sc,h=ph.h*sc;let x=960-fx*w,y=540-fy*h;x=clamp(x,1920-w,0);y=clamp(y,1080-h,0);img.style.transform=`translate(${x.toFixed(1)}px,${y.toFixed(1)}px) scale(${sc.toFixed(5)})`}
const imgCls=o=>o.mod?'mod':'arch';
// full-frame archive photo with Ken Burns. o:{label,sub,f:[fx,fy,z],to:[..],mod,extra(s),after(s)}
function P(start,key,o={}){if(!PHOTOS[key]){MISSING.push('PHOTO '+key);return BP(start,Object.assign({name:'noP:'+key},o),s=>DC(960,420,o.label||'','ser',A('up',s.t0+.1,.5),'font-size:80px'))}
  return SC(start,Object.assign({cls:'ph',nozoom:true,name:'P:'+key},o),s=>{
  const ph=PHOTOS[key];let h=`<img class="kb ${imgCls(o)}" src="photos/${key}.jpg"${o.filt?` style="filter:${o.filt}"`:''}><div class="shade"></div>`;
  if(o.label)h+=D(56,118,o.label+(o.sub?`<small>${o.sub}</small>`:''),'lab',A('right',s.t0+.3,.5));
  h+=`<div class="cred">Foto: ${credit(key)}</div>`;
  if(o.extra)h+=o.extra(s);s.el.innerHTML=h;const img=s.el.querySelector('img.kb');
  const f=o.f||[.5,.5,1.03],g=o.to||[f[0],f[1],f[2]+.1];
  s.u(t=>{const p=pr(t,s.t0,s.t1);kbSet(img,ph,lerp(f[0],g[0],p),lerp(f[1],g[1],p),lerp(f[2],g[2],p))});
  if(o.after)o.after(s)})}
// framed print on dark ground. returns html; fits into box mw×mh centred at (cx,cy)
function frame(key,cx,cy,mw,mh,cap,anim='',rot=-1.5,o={}){const ph=PHOTOS[key];if(!ph){MISSING.push('PHOTO '+key);return ''}
  const k=Math.min(mw/ph.w,mh/ph.h);const w=Math.round(ph.w*k),h=Math.round(ph.h*k);const x=Math.round(cx-w/2-16),y=Math.round(cy-h/2-37);
  return `<div class="abs frame" style="left:${x}px;top:${y}px;width:${w}px;rotate:${rot}deg;${o.style||''}"${anim}><img class="${imgCls(o)}" src="photos/${key}.jpg" style="width:${w}px;height:${h}px;object-fit:cover"><div class="fc">${cap||''}</div>${o.nocred?'':`<div class="fcr">Foto: ${credit(key)}</div>`}</div>`}
// framed photo + text column. o:{side:'left'|'right',w,h,cap,text(s,tx)}
function PF(start,key,o={}){return SC(start,Object.assign({cls:'pa',name:'PF:'+key},o),s=>{
  const mw=o.w||820,mh=o.h||700;const ph=PHOTOS[key]||{w:4,h:3};const k=Math.min(mw/ph.w,mh/ph.h);const w=ph.w*k;
  const cx=o.side==='left'?140+w/2+16:1920-140-w/2-16;
  let h=frame(key,cx,o.cy||500,mw,mh,o.cap,A('up',s.t0+.05,.6),o.rot??-1.5,o);
  const tx=o.side==='left'?140+w+150:140;
  if(o.text)h+=o.text(s,tx);s.el.innerHTML=h;if(o.after)o.after(s)})}
function BP(start,o,html,after){return SC(start,Object.assign({cls:'ar'},o),s=>{s.el.innerHTML=typeof html==='function'?html(s):html;if(after)after(s)})}
// big synced statement
function SAY(start,phrase,count,o={}){return SC(start,Object.assign({name:'SAY',cls:'ar'},o),s=>{const ws=syncWords(phrase,count);nocapsFor(ws);
  let h=o.bg?o.bg(s):'';h+=`<div class="abs band" style="left:0;top:${(o.top||400)-40}px;width:1920px;height:${o.bh||250}px"${A('wipe',s.t0,.5)}></div>`;
  h+=DC(960,o.top||400,syncHTML(ws),'ser','',`font-size:${o.size||110}px;width:1700px`);if(o.extra)h+=o.extra(s);s.el.innerHTML=h;syncUpdate(s)})}
// timeline: pts [{x,lab,sub,t,hl}]
function timeline(y,x0,x1,pts,t,dur=1){let g=`<line x1="${x0}" y1="${y}" x2="${x1}" y2="${y}" ${ST} stroke-dasharray="1"${A('draw',t,dur)}/>`;
  for(let x=x0;x<=x1;x+=28)g+=`<line x1="${x}" y1="${y-9}" x2="${x}" y2="${y+9}" stroke="rgba(242,237,225,.35)" stroke-width="3"${A('fade',t+dur*(x-x0)/(x1-x0),.2)}/>`;
  let h='';pts.forEach(p=>{g+=`<circle cx="${p.x}" cy="${y}" r="16" fill="${p.hl?'#2E5E45':'#111'}" stroke="${p.hl?'#C9B98F':'#F2EDE1'}" stroke-width="4"${A('pop',p.t,.4)}/>`;
    h+=DC(p.x,y-104,p.lab,'mono '+(p.hl?'ac':''),A('up',p.t,.4),'font-size:48px;font-weight:700');if(p.sub)h+=DC(p.x,y+44,p.sub,'mono dim',A('up',p.t+.15,.4),'font-size:22px;letter-spacing:3px')});
  return {g,h}}
function bar(x,y,w,h,t,d=.8,col='#C9B98F'){return `<div class="abs" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px;background:${col};transform-origin:left center"${A('grow',t,d)}></div>`}
function counter(x,y,from,to,t,d,o={}){return `<div class="abs ${o.cls||'big'}" style="left:${x}px;top:${y}px;font-size:${o.size||200}px;${o.center?'transform:translateX(-50%);':''}${o.style||''}" data-from="${from}" data-to="${to}" data-pre="${o.pre||''}" data-suf="${o.suf||''}" data-dec="${o.dec||0}" data-y="${o.year?1:''}"${A('count',t,d,'fade',o.show??t-.15,.2)}>${o.pre||''}${o.year?from:fmt(from,o.dec||0)}${o.suf||''}</div>`}
function stamp(x,y,text,t,o={}){return `<div class="abs stamp" style="left:${x}px;top:${y}px;${o.style||''}"${A('stamp',t,.35)}>${text}</div>`}
// paper document card (treaty, deed). lines: array of widths
function docCard(x,y,w,h,title,sub,anim=''){const r=rng(w+h);let ln='';for(let i=0;i<9;i++)ln+=`<div style="height:12px;margin:0 0 18px;width:${(60+r()*38).toFixed(0)}%;background:rgba(17,17,17,.16)"></div>`;
  return `<div class="abs paper" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px;padding:56px 64px;box-sizing:border-box;rotate:1.2deg"${anim}>
  <div style="font:700 22px JB;letter-spacing:5px;color:#2E5E45;margin-bottom:18px">${sub}</div><div style="font:600 58px/1.08 Plex;color:#111;margin-bottom:34px">${title}</div>
  <div style="height:3px;background:#1F3A2E;margin-bottom:30px"></div>${ln}</div>`}

// ---------- maps (d3-geo + world-atlas via geo.js)
const MAP={};
function mapInit(){if(MAP.f||typeof GEO==='undefined'||typeof topojson==='undefined')return;MAP.f=topojson.feature(GEO,GEO.objects.countries).features}
// mapSVG(o): o.box=[[lon0,lat0],[lon1,lat1]] fitted to 1920×1080; o.hl={name:fill}; returns {h, P(lon,lat)->[x,y]}
function mapSVG(o){mapInit();const pj=d3.geoMercator().fitExtent([[o.pad||80,o.pad||80],[1920-(o.pad||80),1080-(o.pad||80)]],{type:'MultiPoint',coordinates:o.box});
  const path=d3.geoPath(pj);let g=`<rect width="1920" height="1080" fill="#111111"/>`;
  for(const f of (MAP.f||[])){const nm=f.properties.name;const fill=(o.hl&&o.hl[nm])||'#2c2b24';const d=path(f);if(d)g+=`<path d="${d}" fill="${fill}" stroke="rgba(201,185,143,.45)" stroke-width="1.4" data-n="${nm}"/>`}
  return {g,P:(lon,lat)=>pj([lon,lat])}}
// polyline path through lon/lat points
function routeD(P,pts){return pts.map((c,i)=>{const [x,y]=P(c[0],c[1]);return (i?'L':'M')+x.toFixed(1)+' '+y.toFixed(1)}).join(' ')}
function cityDot(P,c,t,o={}){const [x,y]=P(c[0],c[1]);const r=o.r||9;let g=`<circle cx="${x}" cy="${y}" r="${r}" fill="${o.fill||'#F2EDE1'}" stroke="#111" stroke-width="3"${A('pop',t,.35)}/>`;
  const dx=o.dx??18,dy=o.dy??-14;const lab=`<div class="abs mono" style="left:${(x+dx).toFixed(0)}px;top:${(y+dy-20).toFixed(0)}px;font-size:${o.fs||26}px;font-weight:700;color:${o.col||'#F2EDE1'};text-shadow:0 2px 6px #000,0 0 3px #000;${o.anchor==='r'?'transform:translateX(-100%);':''}"${A('fade',t+.1,.3)}>${c[2]}</div>`;
  return {g,h:lab}}
// camera zoom on a map scene: s.u with scale/translate of inner wrapper
function camera(s,sel,from,to,a,b){const el=s.el.querySelector(sel);el.style.transformOrigin='0 0';
  s.u(t=>{const p=eio(pr(t,a,b));const z=lerp(from[2],to[2],p),cx=lerp(from[0],to[0],p),cy=lerp(from[1],to[1],p);el.style.transform=`translate(${(960-cx*z).toFixed(1)}px,${(540-cy*z).toFixed(1)}px) scale(${z.toFixed(4)})`})}
