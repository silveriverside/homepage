"""横截面估读的 76° 只当一个方便的中间对照。只用折角误差选驱动，不用高度选。"""
import argparse
from workstep import *
from seam import Seam


def make(n,nr,gap,rate,target,name,base=None,ramp=2.4,hold=.85,pattern='family',amp=.02,order=2,w=.07):
    p=Ring(n,nr,S=3.e5,w=w,gap=gap,split='check')
    records=[]
    for j in range(6):
        if j==0:
            peak=target+(4.14 if gap else 7.48 if n>=144 else 8.94)
            if base is not None:peak=base
        elif j==1:peak-=err/(.971 if gap else .946)
        else:
            prev,after=records[-2:]
            peak-=err*(after[0]-prev[0])/(after[1]-prev[1])
        c=Seam(p,span=.29) if gap else None
        q=solve(p,None,order=order,dt=1./rate,peak=peak,ramp=ramp,hold=hold,release=.5,rest=1.25,
                pattern=pattern,amp=amp,contact=c)
        ix=round((ramp+hold)*rate)
        err=q.M[ix,1]-target
        records.append([peak,err])
        print(name,'试算',j,round(peak,8),round(err,7),'高度',np.round(q.M[ix,4:6],7),
              '功差',round(q.I[:,2].sum()/q.I[:,0].sum(),7),flush=True)
        if abs(err)<.002:
            np.savez(name,**vars(q),match=np.array(records))
            return
    raise ArithmeticError('未能配平折角')


if __name__=='__main__':
    a=argparse.ArgumentParser()
    a.add_argument('n',type=int)
    a.add_argument('nr',type=int)
    a.add_argument('rate',type=int)
    a.add_argument('gaps',type=float,nargs='+')
    a.add_argument('--angle',type=float,default=76.)
    a.add_argument('--order',type=int,default=2)
    c=a.parse_args()
    for g in c.gaps:
        name=f'match-{c.n}-{c.nr}-{c.rate}-{g:g}-{c.angle:g}-{c.order}'
        make(c.n,c.nr,g or None,c.rate,c.angle,name,order=c.order)
