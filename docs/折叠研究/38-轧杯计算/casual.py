"""角度关联有半转歧义。每张照片各试 0、180 度，全组同时翻转等价。"""
from fit import *
from curved import *

def flip(w,i):
    return w if i==0 else np.roll(w,2,axis=0)*np.array([-1.,-1.,1.])


def beginning(names=CASES):
    b=fit_model('round',names)
    return b,from_round(b.u)


def attach(seed,offset,n=32,parity=0,perspective=0.,train=CASES,reg=0.):
    label=''.join(str(d) for d in offset)
    turn=dict(zip(train,offset))
    cam,shape=seed
    bounds=([1.40,.26,-.8,-.8,-.8,-.8,-.18,-.18],[5.,.795,2.03,2.03,2.03,2.03,.22,.18])
    guess=np.concatenate([shape]+[cam.poses[k] for k in train])
    bot=np.concatenate([bounds[0]]+[pose_bounds(key)[0] for key in train])
    top=np.concatenate([bounds[1]]+[pose_bounds(key)[1] for key in train])
    def f(t):
        w=surface(t[:8],n)
        gaps=[residual(project(flip(w,turn[k]),p,perspective),p,k,True,parity) for k,p in zip(train,t[8:].reshape(-1,6))]
        if reg:gaps.append(reg*(t[2:6]-t[2:6].mean()))
        return np.concatenate(gaps)
    best=least_squares(f,np.clip(guess,bot,top),bounds=(bot,top),x_scale='jac',ftol=2.e-8,xtol=2.e-8,max_nfev=135)
    u=best.x[:8]
    pose={k:v for k,v in zip(train,best.x[8:].reshape(-1,6))}
    w=surface(u,n)
    for k in train:pose[k][0]+=pi*turn[k]
    for k in CASES:
        if k in train:continue
        choices=[]
        for bit in range(2):
            z=flip(w,bit)
            v=camera_only(k,z,perspective,True)
            dist=residual(project(z,v,perspective),v,k)
            choices.append((dist@dist,bit,v))
        _,bit,v=min(choices)
        v[0]+=pi*bit
        pose[k]=v
        turn[k]=bit
    return Bag(kind='free',n=n,u=u,train=train,parity=parity,poses=pose,cost=best.cost,
               opt=best.optimality,evaluations=best.nfev,status=best.status,low=bot,high=top,
               perspective=perspective,w=w,turn=turn,label=label)


def all_offsets(names):
    for flipset in product((0,1),repeat=len(names)-1):
        yield (0,)+flipset


def short(f):
    results=np.array([measure(f,k).stats for k in CASES])
    z=surface(f.u,64,True)
    print(f.label,round(f.cost,3),f.status,np.round(f.u,3),'折角',np.rad2deg(z.folds).round(1),'四项',results.mean(0)[[1,4,6,9]].round(3),flush=True)


def combinations(names=CASES,reg=0.,parity=0,perspective=0.,detail=False):
    seed=beginning(names)
    trials=[]
    for opt in all_offsets(names):
        f=attach(seed,opt,train=names,reg=reg,parity=parity,perspective=perspective)
        if detail:short(f)
        trials.append(f)
    trials.sort(key=lambda f:f.cost)
    return trials


if __name__=='__main__':
    trials=combinations(detail=True)
    for i,m in enumerate(trials[:3]):
        short(m)
        Path('free'+str(i)+'.json').write_text(json.dumps(dump(m)),encoding='utf8')
