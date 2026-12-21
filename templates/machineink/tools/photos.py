import json,os
from PIL import Image,ImageOps
meta=json.load(open('photos_raw/meta.json'));P={}
for k,m in meta.items():
  src=f'photos_raw/{k}.jpg'
  if not os.path.exists(src) or os.path.getsize(src)<1000: continue
  im=ImageOps.exif_transpose(Image.open(src)).convert('RGB')
  if im.width>2200: im=im.resize((2200,round(im.height*2200/im.width)),Image.LANCZOS)
  im.save(f'photos/{k}.jpg',quality=88);P[k]=dict(w=im.width,h=im.height,lic=m['license'],art=m['artist'])
open('photos.js','w').write('window.PHOTOS='+json.dumps(P)+';')
print(len(P),sorted(P))
