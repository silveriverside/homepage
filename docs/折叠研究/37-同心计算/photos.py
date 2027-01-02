"""用同一组几何量比较不同材料参数下的照片投影。"""
from lens import *
import traceback
from itertools import product

def candidates():
    # 以下是数值对照网格。没有从图中量得材料本构参数。
    for s in [1200000,600000,4800000,300000,19200000]:
        for b in [32,28,30,34,36]:
            yield f'photo-{s}-{b}',dict(peak=b,S=s,seq='all',step=.015,order=2,rest=0.)


def sample(lab,params):
    try:
        plan=Plan(**params)
        if Path(lab+'.npz').exists():z=load(lab)
        else:z=run(plan,lab)
        j=z.index[plan.nearest(plan.off)]
        X=z.X[j]
        for flip in [1,-1]:
            c=fit(plan.P,X,flip)
            print('对照',lab,flip,' '.join('%5.3f'%a for a in [c.train,c.test,c.inner,c.crease,c.nhole]),
                  np.round(c.v[1:4],4),flush=True)
    except Exception:
        traceback.print_exc()

if __name__=='__main__':
    for k,v in candidates():sample(k,v)
