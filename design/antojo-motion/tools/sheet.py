import sys,glob
from PIL import Image,ImageDraw
fs=sorted(glob.glob(sys.argv[2])); c=int(sys.argv[3]); w=int(sys.argv[4]); bg=sys.argv[5] if len(sys.argv)>5 else '#F7A8C4'
o=Image.new('RGB',(c*w,-(-len(fs)//c)*w),bg); d=ImageDraw.Draw(o)
for i,f in enumerate(fs):
    m=Image.open(f).convert('RGBA').resize((w,w)); t=Image.new('RGBA',(w,w),bg); t.alpha_composite(m); o.paste(t.convert('RGB'),(i%c*w,i//c*w)); d.text((i%c*w+5,i//c*w+4),f[-7:-4],fill='black')
o.save(sys.argv[1])
