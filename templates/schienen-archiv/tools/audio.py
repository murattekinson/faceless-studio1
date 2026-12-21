import json,subprocess,numpy as np,sys
from scipy.signal import butter,sosfilt
from scipy.ndimage import uniform_filter1d
SR=44100
def load(p):
  raw=subprocess.run(['ffmpeg','-v','error','-i',p,'-f','f32le','-ac','1','-ar',str(SR),'-'],capture_output=True).stdout
  return np.frombuffer(raw,np.float32).astype(np.float64)
V=load('../voice.mp3');N=len(V)+SR*1;V=np.pad(V,(0,N-len(V)));T=N/SR
rng=np.random.default_rng(1)
def lp(x,f,o=2):return sosfilt(butter(o,f,'low',fs=SR,output='sos'),x)
def hp(x,f,o=2):return sosfilt(butter(o,f,'high',fs=SR,output='sos'),x)
def bp(x,a,b,o=2):return sosfilt(butter(o,[a,b],'band',fs=SR,output='sos'),x)
def env(n,a,d):t=np.arange(n)/SR;return np.minimum(1,t/max(a,1e-4))*np.exp(-np.maximum(0,t-a)/d)
def saw(f,t):return 2*((f*t)%1)-1
# ---------- SFX
def s_whoosh():
  n=int(.7*SR);x=rng.standard_normal(n);t=np.arange(n)/SR;e=np.sin(np.pi*np.clip(t/.7,0,1))**2
  lo=bp(x,250,1200);hi=bp(x,1200,5000);w=t/.7
  return (lo*(1-w)+hi*w)*e*.6
def s_hit():
  n=int(1.2*SR);t=np.arange(n)/SR;f=60*np.exp(-t*3)+40
  return np.sin(2*np.pi*np.cumsum(f)/SR)*env(n,.003,.35)+lp(rng.standard_normal(n),2000)*env(n,.001,.05)*.4
def s_boom():
  n=int(2.5*SR);t=np.arange(n)/SR;f=50*np.exp(-t*1.5)+32
  return np.sin(2*np.pi*np.cumsum(f)/SR)*env(n,.005,.9)+lp(rng.standard_normal(n),300)*env(n,.01,.5)*.5
def s_stamp():
  n=int(.5*SR);t=np.arange(n)/SR
  return lp(rng.standard_normal(n),1500)*env(n,.001,.06)+np.sin(2*np.pi*90*t)*env(n,.001,.12)*.8
def s_pop():
  n=int(.12*SR);t=np.arange(n)/SR;f=900*np.exp(-t*25)+300
  return np.sin(2*np.pi*np.cumsum(f)/SR)*env(n,.001,.03)*.5
def s_click():
  n=int(.08*SR);return hp(rng.standard_normal(n),2000)*env(n,.0005,.01)
def s_tick():
  n=int(.04*SR);t=np.arange(n)/SR;return np.sin(2*np.pi*2400*t)*env(n,.0005,.008)*.6
def s_riser():
  n=int(1.4*SR);t=np.arange(n)/SR;w=t/1.4;x=rng.standard_normal(n)
  y=bp(x,400,6000)*w**2*.5+np.sin(2*np.pi*np.cumsum(200+600*w**2)/SR)*w**2*.15
  return y*np.minimum(1,(1.4-t)/.05)
def s_shimmer():
  n=int(2.5*SR);t=np.arange(n)/SR;y=np.zeros(n)
  for f in [1318.5,1760,2637,3520]:y+=np.sin(2*np.pi*f*t+rng.random()*6)*.2
  return y*env(n,.05,.8)*(1+.3*np.sin(2*np.pi*6*t))
def s_scratch():
  n=int(.35*SR);return bp(rng.standard_normal(n),800,4000)*env(n,.01,.15)*(1+np.sin(2*np.pi*30*np.arange(n)/SR))*.6
def s_rip():
  n=int(.6*SR);x=rng.standard_normal(n);t=np.arange(n)/SR;g=(np.sin(2*np.pi*55*t)>0.2)
  return bp(x,1000,6000)*g*env(n,.01,.3)*.7
def s_rev():
  # idle->9000 in .6s, hold .3, fall 1s ; V10 firing freq rpm/60*5
  n=int(2.2*SR);t=np.arange(n)/SR
  def eio(p):return np.where(p<.5,4*p**3,1-(-2*p+2)**3/2)
  rpm=np.where(t<.6,900+8100*eio(np.clip(t/.6,0,1)),np.where(t<.9,9000,9000-8100*(1-(1-np.clip((t-.9)/1,0,1))**3)))
  f=rpm/60*5;ph=2*np.pi*np.cumsum(f)/SR
  y=np.sign(np.sin(ph))*.3+np.sin(2*ph)*.3+np.sin(3*ph)*.2+np.sin(.5*ph)*.4
  y=lp(y,2500)+bp(rng.standard_normal(n),200,1500)*.15*(rpm/9000)
  load_=np.clip((rpm-900)/8100,0,1);a=(.35+.65*load_)*np.minimum(1,(2.2-t)/.3)
  return y*a*.7
def s_spool():
  n=int(2.4*SR);t=np.arange(n)/SR;f=900+5200*(1-np.exp(-t/1.0))
  y=np.sin(2*np.pi*np.cumsum(f)/SR)*.25+bp(rng.standard_normal(n),2000,7000)*.12*(t/2.4)
  return y*np.minimum(1,t/.6)*np.minimum(1,(2.4-t)/.4)*.6
def s_whine():
  n=int(2.2*SR);t=np.arange(n)/SR;f=1400+1800*np.clip(t/1.2,0,1)
  y=np.sin(2*np.pi*np.cumsum(f)/SR)*.3+np.sin(2*np.pi*np.cumsum(f*2)/SR)*.12
  return y*np.minimum(1,t/.2)*np.minimum(1,(2.2-t)/.4)*.5
def s_bov():
  n=int(.8*SR);t=np.arange(n)/SR;x=rng.standard_normal(n)
  return (bp(x,1500,8000)*.7+bp(x,400,1500)*.3)*env(n,.005,.22)*.8
def s_rev():
  n=int(2.4*SR);t=np.arange(n)/SR
  def eio(p):return np.where(p<.5,4*p**3,1-(-2*p+2)**3/2)
  rpm=np.where(t<.7,800+5600*eio(np.clip(t/.7,0,1)),np.where(t<1.0,6400,6400-5600*(1-(1-np.clip((t-1.0)/1.2,0,1))**3)))
  f=rpm/60*4;ph=2*np.pi*np.cumsum(f)/SR
  y=np.sign(np.sin(ph))*.3+np.sin(2*ph)*.25+np.sin(.5*ph)*.5+np.sin(.25*ph)*.3
  y=lp(y,1800)+bp(rng.standard_normal(n),150,1200)*.2*(rpm/6400)
  a=(.4+.6*np.clip((rpm-800)/5600,0,1))*np.minimum(1,(2.4-t)/.3)
  return y*a*.7
GEN={'whoosh':s_whoosh,'hit':s_hit,'boom':s_boom,'stamp':s_stamp,'pop':s_pop,'click':s_click,'riser':s_riser,'shimmer':s_shimmer,'scratch':s_scratch,'rip':s_rip,'rev':s_rev,'tick':s_tick,'spool':s_spool,'whine':s_whine,'bov':s_bov}
CACHE={}
def get(k):
  if k not in CACHE:CACHE[k]=GEN[k]()
  return CACHE[k]
def build_fx(events):
  FX=np.zeros(N);lastpop=-9
  for e in sorted(events,key=lambda e:e['t']):
    k=e['k'];t=e['t'];g=e['g']
    if k=='pop':
      if t-lastpop<.4:continue
      lastpop=t;g=min(g,.25)
    if k=='count':
      d=e.get('d',1);m=max(3,int(d/0.07))
      for i in range(m):
        tt=t+d*(1-(1-i/m)**1.5);a=int(tt*SR);s=get('tick')*g*.7
        if 0<=a<N-len(s):FX[a:a+len(s)]+=s
      continue
    s=get(k)*g;a=int(t*SR)
    if a<0:s=s[-a:];a=0
    if a>=N:continue
    s=s[:N-a];FX[a:a+len(s)]+=s
  return FX
# ---------- MUSIC: dark drone + slow pulse
def music():
  t=np.arange(N)/SR;M=np.zeros(N)
  # chords (D minor-ish): Dm, Bb, F, C, Gm, Bb, Dm, A
  ch=[[146.83,174.61,220.0],[116.54,146.83,174.61],[174.61,220.0,261.63],[130.81,164.81,196.0],[98.0,116.54,146.83],[116.54,146.83,174.61],[146.83,174.61,220.0],[110.0,138.59,164.81]]
  L=8.0
  for i in range(int(T/L)+2):
    c=ch[i%len(ch)];a=int(i*L*SR);n=int((L+2)*SR)
    if a>=N:break
    n=min(n,N-a);tt=np.arange(n)/SR;e=np.minimum(1,tt/1.5)*np.minimum(1,np.maximum(0,(L+2-tt))/2)
    seg=np.zeros(n)
    for f in c:
      for det in (-.12,.0,.12):seg+=saw(f*(1+det/100),tt+rng.random())*.08
    seg+=np.sin(2*np.pi*c[0]/2*tt)*.35
    M[a:a+n]+=seg*e
  M=lp(M,900,2)
  # slow pulse 80 bpm: soft low thump + filtered hat on offbeat
  beat=60/80;k=s_hit()[:int(.5*SR)]*.25;hat=hp(rng.standard_normal(int(.05*SR)),6000)*env(int(.05*SR),.001,.015)*.12
  for i in range(int(T/beat)):
    a=int(i*beat*SR)
    if i%2==0 and a+len(k)<N:M[a:a+len(k)]+=k
    b=int((i+.5)*beat*SR)
    if b+len(hat)<N:M[b:b+len(hat)]+=hat
  # gentle fade in/out
  M*=np.minimum(1,t/3)*np.minimum(1,np.maximum(0,(T-t))/4)
  return M
def rms(x):return np.sqrt(np.mean(x[np.abs(x)>1e-4]**2)) if np.any(np.abs(x)>1e-4) else 1e-9
def main(out,events,a=0,b=None):
  FX=build_fx(events);M=music()
  # voice envelope ducking
  ve=np.sqrt(np.maximum(0,uniform_filter1d(V**2,int(.12*SR))));ve=ve/ (np.percentile(ve,95)+1e-9);ve=np.clip(ve,0,1);ve=uniform_filter1d(ve,int(.25*SR))
  duck=1-0.5*ve
  vr=rms(V);M=M*(vr*10**(-17.5/20)/rms(M))
  FX=FX*(vr/ (np.max(np.abs(FX))+1e-9))*1.6
  mix=V+M*duck*10**(-2/20)+FX*(0.3+0.7*duck)*0.32
  mix=mix/max(1,np.max(np.abs(mix))/0.98)
  mix.astype(np.float32).tofile('mix.f32')
  subprocess.run(['ffmpeg','-y','-v','error','-f','f32le','-ar',str(SR),'-ac','1','-i','mix.f32','-af','loudnorm=I=-14:TP=-1.5:LRA=11','-ar','48000','-ac','2','-c:a','aac','-b:a','256k',out],check=True)
  print('music rel dB',20*np.log10(rms(M)/vr),'fx peak',np.max(np.abs(FX)))
d=json.load(open('sfx.json'));main('mix.m4a',d['sfx'])
