import sys,glob
from PIL import Image
fs=sorted(glob.glob(f'/tmp/horno-3d/v-{sys.argv[1]}-*.png')); c,w=int(sys.argv[2]),int(sys.argv[3])
a=[Image.open(f).convert('RGB') for f in fs]; h=round(a[0].height*w/a[0].width); o=Image.new('RGB',(c*(w+6),-(-len(a)//c)*(h+6)),'white')
for i,m in enumerate(a): o.paste(m.resize((w,h),Image.LANCZOS),(i%c*(w+6),i//c*(h+6)))
o.save(f'/tmp/horno-3d/v-{sys.argv[1]}.jpg',quality=88)
