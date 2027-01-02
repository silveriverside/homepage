from slices import *
from joints import Joint

def choose(j,n,counts=(96,)):
    g,i=picks[j];opts=show(g,i);m=opts['m']
    out=[]
    for edges in counts:
        for k in range(14):
            cfg=dict(opts,n=n,edges=edges,turn=(.03+.941*k/14)*360./edges)
            try:
                p=figure(**cfg)
                r=stats(p);chains(p)
                need(r[3]==0 and r[9]<176.)
                v,u=np.concatenate((p.H[:,:2],p.edge)).T
                L=norm(p.x[v]-p.x[u]).min()
                out.append([float(r[-1])*(L**.5),cfg,r[-1],L])
            except ArithmeticError:pass
    out.sort(key=lambda row:row[0],reverse=True)
    Path('rim-%d-%d.json'%(j,n)).write_text(json.dumps(out),encoding='utf8')
    print('选型',j,n,out[:1],flush=True)
    return out[0][1]


def smooth(j,n,tag=0,joint=False):
    label=('j' if joint else '')+'rim%d-%d-%d'%(j,n,tag)
    fn=Path('rim-%d-%d.json'%(j,n))
    if not fn.exists():choose(j,n,[96,120,144])
    cfg=json.loads(fn.read_text('utf8'))[tag][1]
    p=Sheet(figure(**cfg))
    p.report()
    a=Action(p)
    if Path(label+'.npz').exists():d=load_data(p,a,label)
    else:d=runpiece(a,label,verbose=90,solver=Joint if joint else Linked)
    examine(p,a,d)
    s=analysis(p,a,d)
    return release(p,cfg,a,d,'u%d_%d'%(j,n),label,s,dict(gamma=p.piece.c.gamma,originShape=picks[j]))


if __name__=='__main__':
    for arg in sys.argv[1:]:
        try:smooth(*map(int,arg.removeprefix('j').split(',')),joint=arg.startswith('j'))
        except Exception:traceback.print_exc(limit=5)
