from PIL import Image,ImageOps
import sys
o=sys.argv[1]
for n,f,b in (('foto-oreo','p3.jpg',(60,40,1060,840)),('foto-frutos','p2.jpg',(60,1500,3024,3871)),('foto-maracuya','p1.jpg',(20,440,914,1155))):
    im=ImageOps.exif_transpose(Image.open('/tmp/horno-hero/fotos/'+f)).convert('RGB').crop(b); im=ImageOps.fit(im,(1100,880),Image.LANCZOS); im=ImageOps.autocontrast(im,cutoff=0.5,preserve_tone=True); im.save(f'{o}/{n}.webp',quality=82,method=6); print(n,im.size)
