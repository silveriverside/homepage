"""对未排除交叉的无接触反例，直接在固定时刻找线段穿入另一三角形腹部的证据。"""
from review import *
from pathlib import Path
from ends import jobs


def piercing(W,T,X):
    # 两个面的三条边互查。要求穿入边和面的内部，避开共面和擦边。
    best=None
    for a,b in np.vstack([W,W[:,::-1]]):
        A,B=X[T[a]],X[T[b]]
        e=B[1]-B[0]
        f=B[2]-B[0]
        n=unit(np.cross(e,f))
        for j in range(3):
            u=A[j]
            v=A[(j+1)%3]
            du=(u-B[0])@n
            dv=(v-B[0])@n
            if du*dv>=0.:continue
            t=du/(du-dv)
            Q=np.column_stack((e,f))
            h=(1.-t)*u+t*v
            rho=np.linalg.lstsq(Q,h-B[0],rcond=None)[0]
            alpha=np.r_[1.-rho.sum(),rho]
            margin=min(alpha.min(),t,1.-t)
            if margin<1.e-7 or min(abs(du),abs(dv))<1.e-8:continue
            err=norm(alpha@B-h)
            need(err<1.e-12)
            record=[margin,a,b,j,t,*alpha,du,dv,*h,err]
            if best is None or margin>best[0]:best=record
    return best


def witness(name):
    d=np.load(name+'.npz')
    p=rebuild(d['meta'])
    for i,x in enumerate(d['X']):
        W=scan(p.T,x)
        if not len(W):continue
        k=piercing(W,p.T,x)
        if k is not None:return [name,i,i/160.,*k]
    return [name,'未找到穿入']


def mirror(a,b):
    d=np.load(a+'.npz')
    e=np.load(b+'.npz')
    p=rebuild(d['meta'])
    X=d['X']
    Y=e['X'][:,p.indices[::-1].ravel()]*np.array([1.,-1.,1.])
    return [a,b,norm(X-Y).max(),abs(d['M'][:,5]-e['M'][:,5]).max(),
            abs(d['Z'][:,1]-e['Z'][:,1]).max()]


def endpoints(name):
    d=np.load(name+'.npz')
    p=rebuild(d['meta'])
    q=json.loads(str(d['meta']))
    X=d['X']
    t=d['M'][:,0]
    i=round((q['ramp']+q['hold'])/q['dt'])
    a,b=X[:,p.center[[0,-1],0]].transpose(1,0,2)
    j=np.flatnonzero(a[:,1]<b[:,1])
    if len(j):
        k=j[0]
        # 固定平纸坐标系。两端折痕中点在初始切线方向的次序首次交换。
        h=a-b
        x=h[k-1,1]/(h[k-1,1]-h[k,1])
        change=(1.-x)*t[k-1]+x*t[k]
        z=(1.-x)*h[k-1,2]+x*h[k,2]
    else:change=z='-'
    extra=['-']*7
    if 'Z' in d:
        Z=d['Z']
        f=Z[:,1]
        j=np.flatnonzero(f>0.)
        if len(j):
            extra=[len(j),len(d['Zpairs']),t[j[0]],t[j[-1]],np.nanmin(Z[:,3]),f.max(),t[f.argmax()]]
        else:extra=[0,0,'-','-','-',0,'-']
    M=d['M']
    I=d['I']
    return [name,change,z,*M[i,1:6],M[-1,1],M[-1,5],*extra,I[:,2].sum()/I[:,0].sum()]


def report(filename,header,rows):
    with open(filename+'.csv','w',encoding='utf-8-sig',newline='') as f:
        out=csv.writer(f)
        names=header.split()
        out.writerow(names)
        for d in rows:
            need(len(d)<=len(names))
            out.writerow([format(x,'.12g') if not isinstance(x,str) else x for x in d]+['']*(len(names)-len(d)))


if __name__=='__main__':
    match=sorted(f.stem for f in Path().glob('match-*.npz'))
    names=[job[0] for job in jobs()]
    report('两端', '轨迹 换位时刻 换位时高度差 保持平均角 保持极小角 保持极大角 保持均方根起伏 保持高差 末平均角 末高差 有力帧数 接触对帧数 首力时刻 末力时刻 有力时最小距离 反力标量和峰值 峰值时刻 相对净功差',
           (endpoints(n) for n in match+names))
    report('穿入证据','轨迹 帧 时刻 内部余量 面甲 面乙 甲的局部起点 边参数 乙权重甲 乙权重乙 乙权重丙 起点有向距 终点有向距 X Y Z 误差',
           (witness(n) for n in names if n.startswith('free-')))
    pairs=[]
    for a,b in [('check','check'),('forward','back'),('forward','forward'),('radial','radial')]:
        for amp in (.02,.10):
            pairs.append(mirror(f'seam-{a}-edge-{amp}',f'seam-{b}-edge-{-amp}'))
    report('镜面对照','运动甲 运动乙 镜射后最大点距 最大高差之差 最大合力读数差',pairs)
