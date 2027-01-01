"""翻转端部极小的起始速度，或交换三角剖分方向。另有无接触对照。"""
from workstep import *
from seam import Seam
import argparse
from pathlib import Path


def jobs():
    for split in ('check','forward','back','radial'):
        for pat,amp in [('rest',0.),('edge',.02),('edge',-.02),('edge',.10),('edge',-.10),('family',.02)]:
            yield 'seam-'+split+'-'+pat+'-'+str(amp),split,pat,amp,True
    for split in ('check','forward'):
        for amp in (.02,-.02):
            yield 'free-'+split+'-edge-'+str(amp),split,'edge',amp,False


if __name__=='__main__':
    a=argparse.ArgumentParser()
    a.add_argument('--resume',action='store_true')
    args=a.parse_args()
    for name,split,pat,amp,touch in jobs():
        if args.resume and Path(name+'.npz').exists():continue
        p=Ring(n=72,nr=4,S=3.e5,gap=1.6,split=split)
        c=Seam(p) if touch else None
        z=solve(p,name,contact=c,order=2,dt=1./160,peak=61.,pattern=pat,amp=amp)
        ends=z.X[:,p.center[[0,-1],0]]
        gap=ends[:,0]-ends[:,1]
        k=np.flatnonzero(gap[:,1]<0.)
        print(name,'接触',len(c.pivots) if c else '-','过中线',k[:1]/160,
              '高度',round(z.M[480,5],6),flush=True)
