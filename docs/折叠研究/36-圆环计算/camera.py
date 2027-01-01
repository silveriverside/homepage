"""用闭合纸环的一组纵向轮廓读数估计弱透视机位，保留另外的轮廓与内孔复查。"""
from workstep import *
from scipy.optimize import least_squares

# 论文图 1。位图坐标 y 向下。X、上缘、下缘、后方内缘、前方内缘。
REF=np.array([
 [135,42,143,0,0],[160,24,189,0,0],[180,28,213,72,137],
 [205,38,236,68,178],[240,56,261,80,211],[280,79,280,102,235],
 [320,105,294,130,252],[360,131,301,160,262],[400,155,305,186,266],
 [440,176,304,207,266],[480,196,299,223,260],[520,205,290,235,251],
 [560,215,276,0,0],[600,216,259,0,0],[640,205,241,0,0],
 [680,182,236,0,0],[720,155,226,182,198],[760,125,212,150,180],
 [800,96,189,116,159],[840,73,155,101,122],[860,65,132,0,0],[870,67,118,0,0]
],dtype=float)
XLO,XHI=124.,881.
TRAIN=np.arange(len(REF))%2==1


def coords(A,v):
    yaw,pitch,roll,focal=v[:4]
    c,s=np.cos(yaw),np.sin(yaw)
    right=np.array([c,s,0.])
    eye=np.array([s*np.cos(pitch),-c*np.cos(pitch),np.sin(pitch)])
    up=np.cross(eye,right)
    M=np.array([np.cos(roll)*right+np.sin(roll)*up,np.sin(roll)*right-np.cos(roll)*up,eye])
    z=A@M.T
    return z[:,:2]/(1-focal*z[:,2:])


def pixels(X,v):
    xy=coords(X,v)
    scale=(XHI-XLO)/np.ptp(xy[:,0])
    u=XLO-scale*xy[:,0].min()
    xy=scale*xy+np.array([u,v[4]])
    return xy,scale,u


def visible(points,edges,x):
    a=points[edges[:,0]]
    b=points[edges[:,1]]
    left=a[:,0]<x[:,None]
    right=b[:,0]<x[:,None]
    column,k=np.nonzero(left!=right)
    a=a[k]
    b=b[k]
    t=(x[column]-a[:,0])/(b[:,0]-a[:,0])
    y=(1.-t)*a[:,1]+t*b[:,1]
    top=np.full(len(x),np.inf)
    bottom=np.full(len(x),-np.inf)
    np.minimum.at(top,column,y)
    np.maximum.at(bottom,column,y)
    return np.column_stack([top,bottom])


def holes(pixels,tri,x):
    rows=[]
    for k in x:
        P=pixels[tri]
        Q=np.roll(P,-1,axis=1)
        valid=((P[:,:,0]<k)!=(Q[:,:,0]<k))
        p=P[valid]
        q=Q[valid]
        u=(k-p[:,0])/(q[:,0]-p[:,0])
        y=((1-u)*p[:,1]+u*q[:,1]).reshape(-1,2)
        seg=np.sort(y,axis=1)
        seg=seg[np.argsort(seg[:,0])]
        gaps=seg[1:,0]-np.maximum.accumulate(seg[:,1])[:-1]
        if not gaps.size or gaps.max()<4:rows.append([0.,0.])
        else:
            i=gaps.argmax()
            rows.append([seg[:i+1,1].max(),seg[i+1,0]])
    return np.array(rows)


def fit(p,X,flip,flat=False):
    X=X*np.array([1,1,flip])
    E=np.vstack([p.e,p.boundary])
    def error(v):
        t=pixels(X,v)[0]
        return (visible(t,E,REF[TRAIN,0])-REF[TRAIN,1:3]).ravel()
    best=None
    for yaw in np.arange(12)*TAU/12:
        a=least_squares(error,[yaw,.108,0.,0. if flat else .08,164.],bounds=(
        [-np.inf,-.4,-.13,0.,80.],[np.inf,.4,.13,1.e-12 if flat else .3,240.]),max_nfev=100)
        if best is None or a.cost<best.cost:best=a
    v=best.x
    t,scale,u=pixels(X,v)
    pred=visible(t,E,REF[:,0])
    valid=holes(t,p.T,REF[:,0])
    ok=(REF[:,3]!=0.)&(valid[:,0]!=0.)
    err=np.mean(abs(pred-REF[:,1:3]),axis=1)
    hole=np.mean(abs(REF[ok,3:]-valid[ok]),axis=1)
    return Bag(angles=v,flip=flip,scale=scale,u=u,pred=pred,inside=valid,
               train=np.mean(err[TRAIN]),test=np.mean(err[~TRAIN]),peak=err[~TRAIN].max(),
               hole=np.mean(hole),used=ok.sum(),matched=((REF[:,3]>0)==(valid[:,0]>0)).sum())


if __name__=='__main__':
    import sys
    for k in sys.argv[1:]:
        data=np.load(k+'.npz')
        p=rebuild(data['meta'])
        i=np.argmin(abs(data['M'][:,0]-3.25))
        x=data['X'][i]
        for flip in [1,-1]:
            res=fit(p,x,flip)
            print(k,flip,'训练、留出、内孔',np.round([res.train,res.test,res.peak,res.hole],3),
                  res.used,res.matched,'机位',np.round(np.rad2deg(res.angles[:3]),4),
                  np.round([*res.angles[3:],res.u,res.scale],6),flush=True)
