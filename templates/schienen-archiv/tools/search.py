import json,sys,re,urllib.request,urllib.parse,time
H={'User-Agent':'FacelessStudioBot/1.0 (documentary video tool)'}
def get(u):
  for k in range(6):
    try: return urllib.request.urlopen(urllib.request.Request(u,headers=H),timeout=60).read()
    except urllib.error.HTTPError as e:
      if e.code==429: time.sleep(8*(k+1)); continue
      raise
for q in sys.argv[1:]:
  u="https://commons.wikimedia.org/w/api.php?"+urllib.parse.urlencode(dict(action='query',generator='search',gsrnamespace=6,gsrsearch=q+' filetype:bitmap',gsrlimit=8,prop='imageinfo',iiprop='url|size|extmetadata',iiextmetadatafilter='LicenseShortName|Artist',format='json'))
  print('###',q)
  try:
    d=json.loads(get(u))
    for p in d.get('query',{}).get('pages',{}).values():
      ii=p['imageinfo'][0];m=ii.get('extmetadata',{})
      print(' ',p['title'][5:],ii['width'],ii['height'],m.get('LicenseShortName',{}).get('value'),'|',re.sub('<[^>]+>','',m.get('Artist',{}).get('value','')).strip()[:30].replace('\n',' '))
  except Exception as e: print('ERR',e)
  time.sleep(2)
