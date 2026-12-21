import json,sys,re,urllib.request,urllib.parse,time,os
# usage: fetch.py key=File:Title ...
H={'User-Agent':'FacelessStudioBot/1.0 (documentary video tool)'}
meta=json.load(open('photos_raw/meta.json')) if os.path.exists('photos_raw/meta.json') else {}
def get(u):
  for k in range(3):
    try: return urllib.request.urlopen(urllib.request.Request(u,headers=H),timeout=40).read()
    except urllib.error.HTTPError as e:
      if e.code==429: time.sleep(6); continue
      raise
for a in sys.argv[1:]:
  key,title=a.split('=',1)
  if key in meta and os.path.exists(f'photos_raw/{key}.jpg'): continue
  u="https://commons.wikimedia.org/w/api.php?"+urllib.parse.urlencode(dict(action='query',titles=title,prop='imageinfo',iiprop='url|size|extmetadata',iiextmetadatafilter='LicenseShortName|Artist|UsageTerms',iiurlwidth=1920,format='json'))
  try:
    d=json.loads(get(u));p=list(d['query']['pages'].values())[0]
    if 'imageinfo' in p:
      W0=p['imageinfo'][0]['width'];ws=[w for w in (1920,1280,960,500,330,250) if w<W0] or [250]
      u2=u.replace('iiurlwidth=1920','iiurlwidth=%d'%ws[0]);d=json.loads(get(u2));p=list(d['query']['pages'].values())[0]
    if 'imageinfo' not in p: print('MISSING',title);continue
    ii=p['imageinfo'][0];m=ii['extmetadata'];lic=m.get('LicenseShortName',{}).get('value','')
    if not re.search(r'CC0|Public domain|PD|CC BY|No restrictions|Attribution',lic,re.I) or re.search(r'NC|ND',lic): print('SKIP license',title,lic);continue
    art=re.sub(r'<[^>]+>','',m.get('Artist',{}).get('value','')).strip()
    # Orijinal 1920 px veya daha küçükse (Bundesarchiv ~800 px) küçük önizleme yerine ORİJİNALİ indir.
    orig=ii['width']<=1920 and re.search(r'\.(jpe?g|png)(\?|$)',ii['url'],re.I)
    src=ii['url'] if orig else (ii.get('thumburl') or ii['url'])
    open(f'photos_raw/{key}.jpg','wb').write(get(src))
    meta[key]=dict(title=title,license=lic,artist=art,page=ii['descriptionurl'],w=ii['width'] if orig else ii.get('thumbwidth',ii['width']),h=ii['height'] if orig else ii.get('thumbheight',ii['height']))
    print('ok',key,lic,art[:50]);json.dump(meta,open('photos_raw/meta.json','w'),indent=1);time.sleep(1.5)
  except Exception as e: print('ERR',title,e)
