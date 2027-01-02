"""成组试折。每条从平纸重新开始。未完成的尝试单独报告。"""
from layers import *
from itertools import product
import traceback,argparse

# 尽可能精确地保留这些输入参数，便于改变网格重算。
RATES=dict(tau_s=3.e-4,tau_b=3.e-4)
SEQS=('inner','outer','all')

def tasks(which):
    if which=='base':
        for n,h in [(60,1),(72,2)]:
            for seq in SEQS:
                for label,rate in [('arc',{}),('mid',RATES)]:
                    yield f'{label}-{n}-{h}-{seq}',dict(n=n,h=h,seq=seq,**rate)
    if which=='coarse':
        for method,peak,seq in product(('add','park','pass','pulse'),(34,48,56,64,72),SEQS[:2]):
            yield f'screen-{method}-{peak}-{seq}',dict(method=method,n=60,h=1,seq=seq,peak=peak,order=2,step=.015)
    if which=='grid':
        for n,h,split in [(96,2,'check'),(120,2,'check'),(96,2,'forward'),(96,3,'check')]:
            for seq in SEQS[:2]:
                yield f'net-{n}-{h}-{split}-{seq}',dict(n=n,h=h,seq=seq,split=split,**RATES)
    if which=='time':
        for step in (.00375,.001875):
            for seq in SEQS[:2]:
                yield f'tick-{round(1.e6*step)}-{seq}',dict(seq=seq,step=step,**RATES)
    if which=='release':
        for method,seq in product(('pass','park','pulse'),SEQS[:2]):
            yield f'tools-{method}-{seq}',dict(seq=seq,method=method,**RATES)
    if which=='level':
        for peak,seq in product((44,52,56,60,68,72),SEQS[:2]):
            yield f'angle-{peak}-{seq}',dict(seq=seq,peak=peak,**RATES)


def check_one(name,plan,d):
    need(d.M.shape[0]==len(d.index)+len(json.loads(str(d.failures))))
    need(np.allclose(d.M[d.index,0],plan.step*np.arange(plan.N+1)))
    need(np.allclose(d.M[-1,0],plan.end))
    need(np.all(np.isfinite(d.M)))
    if plan.order==3:
        scale=abs(d.W).sum()
        need(abs(d.M[:,10]).sum()<2.e-6*max(1.,scale),'能量不符')
        need(np.min(d.M[:,[9,16,17,18]])>-1.e-12)
        need(np.max(d.M[:,5])<=2.01e-8)
    print('角变化',name,'折到',d.A[d.index[plan.nearest(plan.off)]].round(2),
          '松手后',d.A[-1].round(2),'动能',round(d.M[-1,2],8),'最大功差',abs(d.M[:,10]).max(),flush=True)


def batch(jobs,part=0,stride=1,resume=False,verbose=0):
    bad=[]
    for name,kw in list(jobs)[part::stride]:
        try:
            plan=Plan(**kw)
            if resume and Path(name+'.npz').is_file():
                d=load(name,False)
                need(plan.args==json.loads(str(d.meta)),'输入有变化')
            else:d=run(plan,name,verbose=verbose)
            check_one(name,plan,d)
            del d,plan
        except Exception:
            print('失败',name,flush=True)
            traceback.print_exc()
            bad.append(name)
    need(not bad,'未完成 '+str(bad))


if __name__=='__main__':
    c=argparse.ArgumentParser()
    c.add_argument('groups',nargs='+',choices=['base','coarse','grid','time','release','level'])
    c.add_argument('--part',type=int,default=0)
    c.add_argument('--stride',type=int,default=1)
    c.add_argument('--resume',action='store_true')
    c.add_argument('--verbose',type=int,default=0)
    cfg=c.parse_args()
    batch((j for key in cfg.groups for j in tasks(key)),cfg.part,cfg.stride,cfg.resume,cfg.verbose)
