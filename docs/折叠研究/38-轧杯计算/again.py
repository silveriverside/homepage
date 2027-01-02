"""二次干预。盲测时只向测量程序提供有序几何坐标和时间。"""
from replay import *

AIM=(.43806822931148753,.8581307461681413)
TOOLS=dict(first=(.46745706758102906,1.0770116322792245),
           together=(.5842463001742295,.9777122154303586),
           second=(.5826452480955296,.9756962006676172))

def history(name,step):
    d,H=solve('inverse-'+name+'-'+str(round(1.e6*step)),dict(task=name,step=step,goal=TOOLS[name]))
    return d,H


def probe(name,H,step,p,q,rest=.9):
    d=Device(task='together',step=step,goal=(AIM[0]+p,AIM[1]+q),probe=AIM,hold=.25,rest=rest)
    path=Path('again-'+name+'-'+str(round(1.e6*step))+'-'+str(round(p*1000))+'-'+str(round(q*1000))+'.npz')
    seed=(H.q[-1],H.mom[-1],H.p[-1])
    if path.exists():
        with np.load(path) as T:
            check(str(T['meta'])==json.dumps(d.meta,sort_keys=True))
            Z=Bag(**{k:T[k] for k in T.files if k!='meta'})
    else:
        Z=d.trial(seed)
        np.savez_compressed(path,meta=json.dumps(d.meta,sort_keys=True),**vars(Z))
    for x,k in zip(seed,('q','mom','p')):check(abs(x-getattr(Z,k)[0]).max()<1.e-10)
    check(abs(Z.error).sum()<1.e-7 and Z.residual.max()<2.1e-9)
    check(np.min(Z.q[:,0])>.20)
    check(abs(Z.U[0]-H.U[-1])+abs(Z.T[0]-H.T[-1])<1.e-12)
    return d,Z


def run(name,step):
    d,H=history(name,step)
    print(name,step,'初始',H.q[-1],H.U[-1],H.W.sum(),H.T[-1],flush=True)
    for p,q in [(0.,0.),(.05,0.),(.14,0.),(-.14,0.),(0.,.2)]:
        r,Z=probe(name,H,step,p,q)
        print(name,step,p,q,'坐标',Z.q[-1], '角度', np.rad2deg(Z.e[-1,:2]),'塑性',Z.loss.sum(),'动能',Z.T[-1],flush=True)


if __name__=='__main__':
    i=int(sys.argv[1]) if len(sys.argv)>1 else 0
    n=int(sys.argv[2]) if len(sys.argv)>2 else 1
    for name in list(TOOLS)[i::n]:
        for h in [.005,.0025,.01,.00125]:run(name,h)
