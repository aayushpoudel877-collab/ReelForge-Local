"""Local reference matching. Reference pixels are sampled for statistics only."""
import json, sys
from pathlib import Path
import numpy as np
import cv2 as cv
from PIL import Image, ImageOps

folder = Path(sys.argv[1])
job = json.loads((folder/'job.json').read_text(encoding='utf8'))
def read(file):
    with Image.open(file) as img:
        if img.width*img.height > 64000000:
            raise ValueError('Use an image under 64 megapixels')
        img = ImageOps.exif_transpose(img)
        img.thumbnail((4096,4096), Image.Resampling.LANCZOS)
        return np.array(img.convert('RGBA'))

def save(name, pixels):
    Image.fromarray(pixels).save(folder/name)

def transfer(src, ref, sm, rm, weight):
    # Estimate colour using only pixels in each region. Limit contrast amplification.
    if not weight or not sm.any() or not rm.any():
        return src.copy()
    a = cv.cvtColor(src,cv.COLOR_RGB2LAB)
    b = cv.cvtColor(ref,cv.COLOR_RGB2LAB)
    x,y = cv.meanStdDev(a,mask=sm),cv.meanStdDev(b,mask=rm)
    gain = np.clip((y[1]+6)/(x[1]+6),0.68,1.45)
    lut = np.arange(256)[:,None]
    table = (lut-x[0].T)*gain.T+y[0].T
    graded = cv.LUT(a,np.clip(table,0,255).astype('uint8').reshape(256,1,3))
    return cv.addWeighted(src,1-weight,cv.cvtColor(graded,cv.COLOR_LAB2RGB),weight,0)

def extract(image, side, index):
    h,w = image.shape[:2]
    alpha = image[:,:,3]
    parts = []
    if job['pairs']:
        for pair in job['pairs']:
            x,y,ww,hh = pair[index]
            l,t = int(x*w),int(y*h)
            r,b = min(w,round((x+ww)*w)),min(h,round((y+hh)*h))
            if r-l<2 or b-t<2:
                raise ValueError('Draw a larger selection')
            parts.append((l,t,r,b,alpha[t:b,l:r].copy()))
    else:
        mask = cv.resize(read(job[side+'Mask'])[:,:,3],(w,h))
        mask = np.minimum(mask,alpha)
        # Group small gaps in subject masks, then rank independent regions by area.
        scale = min(1,900/max(w,h))
        small = cv.resize(mask,None,fx=scale,fy=scale)
        binary = cv.dilate((small>75).astype('uint8'),np.ones((7,7),np.uint8))
        count,labels,stats,_ = cv.connectedComponentsWithStats(binary)
        for i in sorted(range(1,count),key=lambda i:-int(stats[i,4]))[:8]:
            x,y,ww,hh,area = map(int,stats[i])
            if area < small.size*.002 or area>small.size*.985:
                continue
            l,t,r,b = int(x/scale),int(y/scale),min(w,round((x+ww)/scale)),min(h,round((y+hh)/scale))
            component = cv.resize((labels[y:y+hh,x:x+ww]==i).astype('uint8'),(r-l,b-t),interpolation=cv.INTER_NEAREST)
            parts.append((l,t,r,b,component*mask[t:b,l:r]))
    union = np.zeros((h,w),np.uint8)
    for l,t,r,b,m in parts:
        union[t:b,l:r] |= m
    return parts,union

src,ref = read(job['source']),read(job['reference'])
parts,mask = extract(src,'source',0)
targets,other = extract(ref,'reference',1)
h,w=mask.shape
rh,rw=other.shape
weight = job['strength']
rgb = src[:,:,:3].copy()
base = transfer(rgb,ref[:,:,:3],(mask<32).astype('uint8'),(other<32).astype('uint8'),weight)
if mask.any():
    f = min(1,1024/max(h,w))
    hole = cv.dilate((mask>24).astype('uint8'),np.ones((5,5),np.uint8))
    small = cv.resize(base,None,fx=f,fy=f)
    missing = cv.resize(hole,small.shape[1::-1],interpolation=cv.INTER_NEAREST)
    fill = cv.resize(cv.inpaint(small,missing,4,cv.INPAINT_TELEA),(w,h))
    base[hole>0] = fill[hole>0]
save('background.png',base)
layers=[]
for i,(l,t,r,b,alpha) in enumerate(parts):
    patch = rgb[t:b,l:r]
    if i<len(targets):
        a,c,d,e,m = targets[i]
        target=ref[c:e,a:d,:3]
        patch=transfer(patch,target,alpha,m,weight*.7)
        x,y,width,height=(a+d)/2/rw,(c+e)/2/rh,(d-a)/rw,(e-c)/rh
    else:
        x,y,width,height=(l+r)/2/w,(t+b)/2/h,(r-l)/w,(b-t)/h
    name='element-'+str(i+1)+'.png'
    save(name,np.dstack((patch,alpha)))
    layers.append(dict(file=name,x=x,y=y,width=width,height=height))
print(json.dumps(dict(layers=layers,targets=len(targets))))
