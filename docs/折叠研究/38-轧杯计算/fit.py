"""用 a 和 f 的一部分口沿与折脊端点估计同一几何。其余照片只准改观察方向与大小。
照片畸变未知。相机先按正投影，弱透视另试。只保留读数，原图不随素材分发。
"""
from shell import *
from readings import *
from scipy.optimize import least_squares
from pathlib import Path
import json,csv
from itertools import product
import sys

TRAIN='af'
TEST='bcde'
CASES=TRAIN+TEST

def start(key):
    a=photos[key]
    return np.r_[np.deg2rad(a['seed'][:3]),a['seed'][3],a['ctr']]

def pose_bounds(key):
    v=start(key)
    d=np.array([1.43,1.4,1.32,95.,14.,14.])
    lo,hi=v-d,v+d
    lo[3]=60.;hi[3]=335.
    return lo,hi

# 每个观察角度使用同一套折痕编号。
spec={
 'pyramid':[(3.0,.11),(1.12,-.72),(6.0,.72)],
 'cone':[(3.,),(1.12,),(6.,)],
 'arc':[(3.,.11,1.26),(1.12,-.72,-.75),(6.,.72,2.70)],
 'even':[(3.,.11,.03,1.41),(1.12,-.72,-1.,-.35),(6.,.72,1.1,2.45)],
 'round':[(2.9,.16,1.3,.05,0.),(1.12,-.72,-.75,-.18,-.18),(6.,.72,2.7,.22,.18)],
 'arch':[(2.9,.16,-.60,1.4,.30,.05),(1.12,-.72,-1.,-.35,-1.,-.18),(6.,.72,1.1,2.45,1.1,.22)],
 'slant':[(2.9,.16,-.60,1.4,.30,.0),(1.12,-.72,-1.,-.35,-1.,-.18),(6.,.72,1.1,2.45,1.1,.18)],
 'edge':[(2.9,.16,-.60,1.4,.30,.05,0.),(1.12,-.72,-1.,-.35,-1.,-.18,-.18),(6.,.72,1.1,2.45,1.1,.22,.18)],
 'lip':[(3.,.11,-.39,1.51,.43),(1.12,-.72,-1.00,-.35,-1.00),(6.,.72,1.1,2.45,1.1)]
}

def signed_distance(p,line):
    # 点到折线最近处。用有符号的法向距离并保留端点缺口。
    u=np.asarray(p)[:,None,:]-line[None,:-1,:]
    v=line[1:]-line[:-1]
    v2=dot(v,v)
    al=dot(u,v)/np.maximum(1.e-30,v2)
    w=u-np.clip(al,0.,1.)[:,:,None]*v
    norm=dot(w,w)
    i=np.argmin(norm,axis=1)
    j=np.arange(len(u))
    cross=(u[:,:,1]*v[:,0]-u[:,:,0]*v[:,1])[j,i]
    return np.where(cross>=0.,1.,-1.)*np.sqrt(norm[j,i]),(i+np.clip(al[j,i],0.,1.))/(len(v))


def coord(v,p):
    return np.r_[v[4:6][None],p[:,0]]


def observed(key,x):
    return observations(key)-x[[0]+[j+1 for j in photos[key]['rim']]]


def strokes(y,key,which):
    for i,p in photos[key]['arc'].items():
        if which=='all':q=p
        else:q=p[which::2]
        if q:yield signed_distance(q,y[i])[0]


def project(P,pose,perspective=0.):
    return camera(P,np.r_[pose,perspective])


def residual(y,pose,key,train_edges=False,parity=0):
    r=observed(key,coord(pose,y))
    # 同一折脊上首尾点分别读两列。杯尖定位较弱，不能单靠它改变杯沿形状。
    a=r.reshape(-1)*1.45
    if train_edges:
        d=np.concatenate(list(strokes(y,key,parity)))
        return np.r_[a,d]
    return a


def camera_only(case,w,perspective=0.,search=False):
    def f(v):
        return residual(project(w,v,perspective),v,case)
    lo,hi=pose_bounds(case)
    v=start(case)
    seeds=[v]
    if search:
        seeds+=[v+np.array([u,t,0.,0,0,0]) for u,t in ((.6,-.39),(-.5,.4))]
    scores=[least_squares(f,p,bounds=(lo,hi),x_scale='jac',max_nfev=240) for p in seeds]
    best=min(scores,key=lambda a:a.cost)
    return best.x


def fit_model(kind='lip',train=TRAIN,parity=0,n=32,perspective=0.,init=None,scale=None):
    shape,lo,hi=spec[kind]
    if init is not None:shape=init
    if scale is not None:
        shape=(scale,*shape[1:])
        lo=(scale-1.e-10,*lo[1:])
        hi=(scale+1.e-10,*hi[1:])
    b=len(shape)
    W=form(kind,shape,n)
    seed=np.concatenate([shape]+[camera_only(key,W,perspective,True) for key in train])
    bot=np.concatenate([lo]+[pose_bounds(key)[0] for key in train])
    top=np.concatenate([hi]+[pose_bounds(key)[1] for key in train])
    def f(v):
        w=form(kind,v[:b],n)
        return np.concatenate([residual(project(w,V,perspective),V,k,True,parity) for k,V in zip(train,v[b:].reshape(-1,6))])
    best=least_squares(f,seed,bounds=(bot,top),x_scale='jac',ftol=2.e-9,xtol=2.e-9,max_nfev=240)
    u=best.x[:b]
    pose={k:v for k,v in zip(train,best.x[b:].reshape(-1,6))}
    w=form(kind,u,n)
    for k in CASES:
        if k not in train:pose[k]=camera_only(k,w,perspective,True)
    return Bag(kind=kind,n=n,u=u,train=train,parity=parity,poses=pose,cost=best.cost,
               opt=best.optimality,evaluations=best.nfev,status=best.status,low=bot,high=top,perspective=perspective,w=w)


def measure(f,k):
    p=f.poses[k]
    a=photos[k]
    y=project(np.roll(f.w,2,axis=0) if getattr(f,"turn",{}).get(k,0) else f.w,p,f.perspective)
    endpoints=coord(p,y)
    off=observed(k,endpoints)
    dist=np.linalg.norm(off,axis=1)
    diff=np.concatenate(list(strokes(y,k,1-f.parity if k in f.train else 'all')))
    rim=abs(diff)
    pts=contour(k)
    ang=np.arange(72)*pi/36
    d=np.array([cos(ang),sin(ang)])
    env=abs(np.max(pts@d,axis=0)-np.max(np.vstack([p[4:6],y.reshape(-1,2)])@d,axis=0))
    seam=[]
    for i,t in a['seams'].items():
        z,_=signed_distance(t,np.array([p[4:6],y[i,0]]))
        seam.extend(abs(z))
    crease=np.asarray(seam)
    return Bag(key=k,y=y,xy=endpoints,dist=dist,rim=rim,env=env,seam=crease,
               stats=[len(dist),dist.mean(),dist.max(),len(rim),rim.mean(),rim.max(),env.mean(),env.max(),len(crease),crease.mean(),crease.max()])


def brief(f,details=True):
    print(f.kind, f.train, np.round(f.u,4), '残差',round(f.cost,3), '迭代', f.evaluations, f.status,flush=True)
    vals=[]
    P=form(f.kind,f.u,detail=True)
    print('折角',np.rad2deg(P.folds).round(2),'母线角',round(np.rad2deg(P.alpha),2))
    for k in CASES:
        r=measure(f,k)
        v=f.poses[k]
        s=np.r_[np.rad2deg(v[:3]),v[3:]]
        if details:print(k,s.round(1),'端口影痕',np.asarray(r.stats)[[1,4,6,9]].round(2))
        vals.append(np.asarray(r.stats)[[1,4,6,9]])
    a=np.asarray(vals)
    print('定形',a[:2].mean(0).round(2),'检验',a[2:].mean(0).round(2),flush=True)
    return a


def dump(f):
    data={}
    for k in CASES:
        y=measure(f,k)
        a=photos[k]
        data[k]=[['#44f9b0',2,'line',p.tolist()] for p in y.y]
        for p in y.xy[1:]:
            data[k].append(['#72caff',2,'line',[y.xy[0].tolist(),p.tolist()]])
        data[k].append(['#eeffcc',5,'dot',observations(k).tolist()])
        data[k].append(['#ffb13c',3,'dot',sum(list(a['arc'].values()),[])])
        data[k].append(['#ffffff',3,'dot',sum(list(a['seams'].values()),[])])
    return data


if __name__=='__main__':
    for kind in sys.argv[1:] or spec:
        z=fit_model(kind)
        brief(z)
        Path(kind+'.json').write_text(json.dumps(dump(z)),encoding='utf8')
