"""三种折速下分别改变算法、时间步、网格、起始扰动。失败的步长另记。"""
from workstep import *
import argparse
from pathlib import Path
from itertools import product
import csv

def jobs(group):
    ramps=(.35,.75,2.)
    if group=='time':
        for code,order,rates in [('bdf',2,(80,160,320,640,1280,2560)),('dg',3,(160,320,640,1280))]:
            for rate,t in product(rates,ramps):
                yield f'{code}-{rate}-{round(t*100)}',dict(n=72,nr=4),rate,t,dict(order=order)
    if group=='grid':
        for n,m,kind in ((72,4,'check'),(96,4,'forward'),(96,4,'check'),
                         (144,6,'forward'),(144,6,'check'),(192,8,'check')):
            for t in ramps:
                yield f'grid-{n}-{m}-{kind}-{round(t*100)}',dict(n=n,nr=m,split=kind),640,t,dict(order=3)
    if group=='small':
        for pat,seed,t in product(('family','noise'),range(31,43),ramps):
            yield f'small-{pat}-{seed}-{round(t*100)}',dict(n=72,nr=4),640,t,dict(order=3,pattern=pat,seed=seed)
    if group=='shape':
        for pat,t in product(('2','3','4','even'),ramps):
            yield f'shape-{pat}-{round(t*100)}',dict(n=72,nr=4),640,t,dict(order=3,pattern=pat)
    if group=='strength':
        for amp,t in product((.0002,.002,.01,.04,.10),ramps):
            yield f'strength-{amp}-{round(t*100)}',dict(n=72,nr=4),640,t,dict(order=3,amp=amp)


def compute(job):
    name,p,rate,t,options=job
    x=solve(Ring(**p,S=3.e5),name,ramp=t,dt=1./rate,rest=1.5,**options)
    m=x.M
    hit=[np.flatnonzero(m[:,4]>h) for h in (.01,.025,.05)]
    pick=[q[0] if len(q) else 0 for q in hit]+[round((t+1)*rate),-1]
    modes=x.F[pick,2:].argmax(axis=1)+2
    modes[np.array(pick)==0]=0
    print(name,modes,np.round(m[pick,5],5),
          '功差',abs(x.I[:,2]).sum()/x.I[:,0].sum(),flush=True)


if __name__=='__main__':
    a=argparse.ArgumentParser()
    a.add_argument('group',nargs='+',choices=('time','grid','small','shape','strength'))
    a.add_argument('--part',type=int,default=0)
    a.add_argument('--stride',type=int,default=1)
    a.add_argument('--resume',action='store_true')
    opts=a.parse_args()
    for group in opts.group:
        for job in list(jobs(group))[opts.part::opts.stride]:
            name=job[0]
            if opts.resume and Path(name+'.npz').exists():continue
            try:compute(job)
            except (ValueError,ArithmeticError,RuntimeError,np.linalg.LinAlgError) as e:
                print(name,'未完成',type(e).__name__,str(e),flush=True)
                Path(name+'.err').write_text(type(e).__name__+' '+str(e),encoding='utf-8')
