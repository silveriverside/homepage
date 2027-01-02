from fitmesh import *
import traceback
from spcheck import *

def choices(j):
    g,i=picks[j]
    cfg=show(g,i)
    m=cfg['m']; base=cfg['n']
    out=[]
    for k in range(36):
        n=5+k%6
        opt=dict(cfg,n=n,edges=m*(3+k//6),turn=(k*.411+.25)*360/m)
        try:
            p=figure(**opt)
            r=stats(p)
            paths=chains(p)
            need(r[3]==0 and r[9]<172. and r[8]<1e-5)
            h=Sheet(p)
            quality=float(r[-1])
            out.append((quality,opt,list(map(float,r)),h.band))
        except (ValueError,ArithmeticError):pass
    out.sort(reverse=True,key=lambda x:x[0]/(1.+(x[3]/800.)**2)/(1.+(x[2][0]/900.)**2))
    print('序号',j,[(round(quality,4),kw['n'],kw['edges'],int(r[0]),w,round(r[7],2)) for quality,kw,r,w in out[:4]],flush=True)
    Path('wide-%d.json'%j).write_text(json.dumps(out),encoding='utf-8')


def apply(j,rank=0,tag='',**opt):
    name='wide%d-%d%s'%(j,rank,tag)
    _,cfg,metrics,_=json.loads(Path('wide-%d.json'%j).read_text(encoding='utf-8'))[rank]
    f=figure(**cfg)
    p=Sheet(f,S=opt.pop('S',1.e5))
    a=Action(p,**opt)
    print(name,cfg,opt,flush=True)
    p.report()
    if Path(name+'.npz').is_file():d=Bag(**dict(np.load(name+'.npz')))
    else:d=runpiece(a,name,verbose=60)
    examine(p,a,d)
    print('完成',name,flush=True)


if __name__=='__main__':
    for arg in sys.argv[1:]:
        if not ',' in arg:choices(int(arg))
        else:
            try:apply(*map(int,arg.split(',')))
            except Exception:traceback.print_exc(limit=4)
