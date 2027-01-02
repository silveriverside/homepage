"""整场转 1/4 周的四组继续演化。沿用最后一步的位置、速度、记忆，工具始终停用。"""
from anglefield import *


def extend(x,n):
    name=f'anglefield-{x}-turn'
    d=load(name)
    for i in range(n):
        nextname=name+f'+{i+1}'
        p=rebuild_plan(d)
        check_one(name,p,d)
        if Path(nextname+'.npz').exists():
            a=load(nextname)
            need(p.args==json.loads(str(a.meta)))
        else:
            seed=(d.X[-1].copy(),d.V.copy(),d.P[-1].reshape(-1).copy())
            a=run(p,nextname,initial=seed,verbose=360)
        check_one(nextname,p,a)
        need(np.array_equal(a.X[0],d.X[-1]) and np.array_equal(a.V0,d.V))
        need(np.max(abs(a.P-d.P[-1][None]))<1.e-11 and abs(a.W).max()==0.)
        need(np.max(abs(a.M[0,1:3]-d.M[-1,1:3]))<1.e-9)
        print(nextname,'末动能',a.M[-1,2],'末一单位角差',np.ptp(a.A[a.M[:,0]>=4.4,5]),flush=True)
        d=a


if __name__=='__main__':
    for x in sys.argv[1] if len(sys.argv)>1 else 'BCAD':
        extend(x,int(sys.argv[2]) if len(sys.argv)>2 else 2)
