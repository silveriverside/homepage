"""比较求解坐标与回放的二波转角。每个时间区间另取四分点，与求解节点间的直线插值比较。"""
from spinoff import *


def join(key):
    a=load(SPINS[key])
    if key not in ('xe','xf','xh'):return a
    b=load(SPINS['xb'])
    need(np.array_equal(a.X[0],b.X[-1]))
    need(np.array_equal(a.P[0],b.P[-1]))
    t=a.M.copy()
    t[:,0]+=b.M[-1,0]
    a.M=np.vstack((b.M[:-1],t))
    for n in ['X','P','C']:setattr(a,n,np.concatenate((getattr(b,n)[:-1],getattr(a,n)),axis=0))
    return a


def read(key):
    d=join(key)
    p=rebuild_plan(d).P
    index=p.indices[:,-1]
    u=np.arange((len(d.X)-1)*4+1)/4
    j=np.minimum(len(d.X)-2,u.astype(int))
    v=(u-j)[:,None,None]
    Y=d.X[:,index]
    V=Y[j]*(1.-v)+Y[j+1]*v
    V-=V.mean(axis=1,keepdims=True)
    axis=np.linalg.eigh(np.swapaxes(V,1,2)@V)[1][:,:,0]
    axis*=np.where(axis[:,2:]<0.,-1.,1.)
    h=np.sum(V*axis[:,None,:],axis=2)
    f=np.fft.rfft(h,axis=1)[:,2]*(2./p.n)
    raw=np.fromfile(key+'-wave.bin',dtype='<f8').reshape(-1,6)
    need(len(raw)==len(f) and abs(d.M[:,0]-raw[::4,0]).max()<1.e-9)
    phase=-np.unwrap(np.angle(f/f[0]))*90./np.pi
    err=abs(phase-raw[:,1])
    amp=abs(abs(f)-raw[:,2])
    P=np.rad2deg(abs(d.P-d.P[0]).max(axis=(1,2)))
    q=np.rad2deg(abs(d.C-d.P).max(axis=(1,2)))
    pm=abs(P-raw[::4,3]).max()
    qe=abs(q-raw[::4,4]).max()
    his=abs(raw[:,1]-raw[:,5])
    need(np.max(err)<.09 and amp.max()<.00019)
    need(pm<5.01e-6 and qe<5.01e-6)
    row=[key,len(d.M),len(f),err[::4].max(),err.max(),amp.max(),his.max(),pm,qe,phase.min(),phase[-1],phase.max()]
    print(key,len(d.M),*['%.6g'%a for a in row[3:7]],flush=True)
    return row


if __name__=='__main__':
    from curvature import write
    table='二波复读'
    if 'fork' in sys.argv[1:]:
        from divide import PATHS
        SPINS.clear()
        SPINS.update(PATHS)
        table='两侧复读'
    if 'made' in sys.argv[1:]:
        from made import AFTER
        SPINS.clear()
        SPINS.update(AFTER)
        table='再推复读'
    rows=[read(k) for k in SPINS]
    write(table,'路径 求解时刻数 含帧间读数 节点最大角差 包含四分点的最大角差 波幅最大差 与端点角插值差 记忆变化读数差 偏离角读数差 最小转角 末转角 最大转角',rows)
