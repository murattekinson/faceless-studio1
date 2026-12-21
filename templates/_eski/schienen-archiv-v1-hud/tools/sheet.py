import sys
from PIL import Image,ImageDraw
fs=sys.argv[2:];out=sys.argv[1];W,H=640,360;cols=3;rows=(len(fs)+cols-1)//cols
S=Image.new('RGB',(W*cols,H*rows));d=ImageDraw.Draw(S)
for i,f in enumerate(fs):
  im=Image.open(f).convert('RGB').resize((W,H));S.paste(im,((i%cols)*W,(i//cols)*H));d.text(((i%cols)*W+6,(i//cols)*H+4),f.split('/')[-1],fill='red')
S.save(out,quality=82)
