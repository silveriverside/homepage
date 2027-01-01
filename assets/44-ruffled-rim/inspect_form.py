"""沿口与投影外轮廓。固定相机，以同一坐标和同一尺度核查每个时间点。"""
import numpy as np
from outline import project, silhouettes, rim, cameras
from sheet import norm


def sample(poly, n=768, closed=True):
    q = np.array(poly, float)
    if closed:
        q = np.vstack([q,q[0]])
    track = np.r_[0.,np.cumsum(norm(np.diff(q,axis=0)))]
    x = (np.arange(n)+.5)*track[-1]/n
    return np.column_stack([np.interp(x,track,y) for y in q.T])


def to_line(points, line, closed=True):
    c = np.array(line)
    if closed:
        c = np.vstack([c,c[0]])
    e = np.diff(c,axis=0)
    v = points[:,None]-c[None,:-1]
    t = np.clip((v*e).sum(2)/np.maximum((e*e).sum(1),1.e-16),0.,1.)
    return norm(v-t[:,:,None]*e).min(axis=1)


def line_error(target, test):
    a = to_line(sample(target),test)
    b = to_line(sample(test),target)
    return np.r_[(a.mean()+b.mean())*.5, np.quantile(np.r_[a,b],.95), max(a.max(),b.max())]


def edges(points, E, step):
    a,b=points[E].transpose(1,0,2)
    lo = np.ceil(np.minimum(a[:,1],b[:,1])/step-.5).astype(int)
    hi = np.ceil(np.maximum(a[:,1],b[:,1])/step-.5).astype(int)
    count = hi-lo
    first = np.cumsum(count)-count
    ind = np.repeat(np.arange(len(count)),count)
    row = lo[ind]+np.arange(len(ind))-first[ind]
    ha = ((row+.5)*step-a[ind,1])/(b[ind,1]-a[ind,1])
    x = a[ind,0]+ha*(b[ind,0]-a[ind,0])
    return ind, row, x


def segments(points, step=.5, tri=None):
    """按等距水平线求图形覆盖的区间。单一手描外形用奇偶规则，网格用所有三角形的并集。"""
    points = np.asarray(points,float)
    if tri is None:
        k = np.arange(len(points))
        ind,row,x=edges(points,np.column_stack([k,np.roll(k,-1)]),step)
        ix = np.lexsort((x,row))
    else:
        E = np.stack([tri,np.roll(tri,-1,axis=1)],axis=2).reshape(-1,2)
        ind,row,x=edges(points,E,step)
        ix = np.lexsort((x,ind//3,row))
    row,x=row[ix],x[ix]
    if not np.array_equal(row[::2],row[1::2]):
        raise ValueError("扫描线交点配对失败")
    if tri is not None:
        ids = ind[ix]//3
        if not np.array_equal(ids[::2],ids[1::2]):
            raise ValueError("局部投影不闭合")
    return row,x


def union_score(A,B,step=.5):
    ra,xa=A
    rb,xb=B
    r,x = np.r_[ra,rb], np.r_[xa,xb]
    da = np.r_[np.tile([1,-1],len(ra)//2),np.zeros(len(rb))]
    db = np.r_[np.zeros(len(ra)),np.tile([1,-1],len(rb)//2)]
    ix=np.lexsort((x,r))
    a,b=np.cumsum(da[ix])[:-1]>0,np.cumsum(db[ix])[:-1]>0
    dx=np.diff(x[ix])*step
    if np.any((a|b)&(np.diff(r[ix])!=0)):
        raise ValueError("扫描线之间漏出")
    return np.array([dx[a&b].sum()/dx[a|b].sum(),dx[a&~b].sum(),dx[b&~a].sum(),dx[a].sum(),dx[b].sum()])


def fit(j, z, T, border, step=.5):
    img = project(j,z)
    line = line_error(np.asarray(rim[j])[:,:2],img[border])
    ref = segments(silhouettes[j],step)
    test = segments(img,step,T)
    return np.r_[line,union_score(ref,test,step)]


def weighted(x,mass):
    return np.sqrt(np.sum(mass*norm(x)**2)/mass.sum())


def compare(j, A, B, p):
    """整体去掉平移或刚体配准前后的差异。口沿像素只对同一个材料点。"""
    mass = p.sheet.mass
    def center(x):
        return x-np.average(x,weights=mass,axis=0)
    a,b = center(A),center(B)
    U,D,V = np.linalg.svd((a*mass[:,None]).T@b)
    R = U@np.diag([1.,1.,np.linalg.det(U@V)])@V
    r=p.rim
    pr=norm(project(j,A[r])-project(j,B[r]))
    return np.r_[weighted(A-B,mass),weighted(a-b,mass),weighted(a@R-b,mass),pr.mean(),pr.max(),norm(A-B).max()]
