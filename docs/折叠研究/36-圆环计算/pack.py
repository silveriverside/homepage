"""轨迹只做有误差界的抽帧。在求解节点上比较坐标，另查整段面积和分离。"""
from review import *
from pathlib import Path
import zlib
import base64
import sys

SCALE=2**18
TRACKS={
    'ring':'lens-76',
    'closed':'match-144-4-320-0-76-2',
    'cut':'match-144-4-320-1.6-76-2',
    'push':'seam-check-edge-0.02',
    'pull':'seam-check-edge--0.02',
    'fast':'dg-640-35',
    'four':'grid-72-4-check-35',
    'middle':'dg-640-75',
    'slow':'dg-640-200',
}


def decimate(X,rate,keys,bound):
    # 直线段的差在两端取得最大范数。递归检查每个求解节点即可控制插值位置偏差。
    samples=set(keys)|set(range(0,len(X),max(1,rate//32)))|{len(X)-1}
    start=sorted(samples)
    pairs=list(zip(start,start[1:]))
    while pairs:
        a,b=pairs.pop()
        if a+1>=b:continue
        t=np.arange(1,b-a)[:,None,None]/(b-a)
        err=norm(X[a+1:b]-((1.-t)*X[a]+t*X[b])).max(axis=1)
        j=err.argmax()
        if err[j]<=bound:continue
        k=a+1+j
        samples.add(k)
        pairs.extend(((a,k),(k,b)))
    return np.array(sorted(samples))


def pack(X):
    B=np.rint(X*SCALE).astype('<i4')
    for j in range(1,4):B[j:]-=B[j-1:-1]
    U=((B<<1)^(B>>31)).astype('<u4').transpose(2,0,1)
    raw=U.flatten().view('u1').reshape(-1,4).T.tobytes()
    return base64.b64encode(zlib.compress(raw,9)).decode('ascii')


def unpack(data,n):
    raw=zlib.decompress(base64.b64decode(data))
    A=np.frombuffer(raw,dtype='u1').reshape(4,-1).T.copy().view('<u4').reshape(3,-1,n)
    X=((A>>1)^(-(A&1))).astype('i').transpose(1,2,0)
    for j in (2,1,0):X[j:]=X[j:].cumsum(axis=0)
    return X/SCALE


def angles(p,X):
    a,b,c,d=X[:,p.H[p.crease]].transpose(2,0,1,3)
    e=b-a
    u=np.cross(e,c-a)
    v=np.cross(d-a,e)
    return np.arctan2(inner(e,np.cross(v,u)),norm(e)*inner(u,v))


def verify(p,X,idx,Y,C):
    err=0.
    local=mean=0.
    for u in range(0,len(X),128):
        j=np.arange(u,min(u+128,len(X)))
        k=np.clip(np.searchsorted(idx,j),1,len(idx)-1)
        t=((j-idx[k-1])/(idx[k]-idx[k-1]))[:,None,None]
        y=(1.-t)*Y[k-1]+t*Y[k]
        err=max(err,norm(X[j]-y).max())
        diff=np.rad2deg(angles(p,y)-C[j])
        local=max(local,abs(diff).max())
        mean=max(mean,abs(diff.mean(axis=1)).max())
    return err,local,mean


def build(key,directory):
    name=TRACKS[key]
    with np.load(name+'.npz') as d:
        p=rebuild(d['meta'])
        cfg=json.loads(str(d['meta']))
        # 工具角按小数书写，确保命令行的整数与浮点输入导出同一文件。
        cfg['peak']=float(cfg['peak'])
        X,M,C,P,F,A,I=(d[k] for k in ('X','M','C','P','F','A','I'))
        Z=d['Z'] if 'Z' in d else np.zeros((len(X),6))
    rate=round(1./cfg['dt'])
    pick=np.cumsum([0,cfg['ramp'],cfg['hold'],cfg['release'],cfg['rest']])
    keys=set(np.rint(pick*rate).astype(int))
    for mode in range(2,6):
        keys.add(F[:,mode].argmax())
    for h in (.01,.025,.05):
        k=np.flatnonzero(M[:,4]>h)
        if k.size:keys.add(k[0])
    contact=Z[:,2]>0
    switches=np.flatnonzero(np.diff(contact))
    keys.update(switches)
    keys.update(switches+1)
    keys.add(Z[:,1].argmax())
    if not p.closed:
        a,b=X[:,p.center[[0,-1],0]].transpose(1,0,2)
        dist=a-b
        swaps=np.flatnonzero(np.diff(dist[:,1]>0))
        keys.update(swaps)
        keys.update(swaps+1)
    bound=.00009
    idx=decimate(X,rate,keys,bound)
    data=pack(X[idx])
    Y=unpack(data,p.N)
    need(np.array_equal(Y*SCALE,np.rint(X[idx]*SCALE)),'解码不一致')
    err,local,mean=verify(p,X,idx,Y,C)
    need(err<bound+1.8/SCALE and local<1. and mean<.2,'抽帧误差过大 '+str((err,local,mean)))
    check=measure(p,Y)
    need(check[3]==0 and check[-2]>.98,'未排除碰撞或单元变形过大')
    # 逐节点物理数据。仅展示采样时刻。接触力额外保留全部原始步。
    record=np.column_stack((idx,M[idx,1:6],np.rad2deg(P[idx].mean(1)),F[idx,2:6],A[idx],
                            M[idx,6:8],M[:,9].cumsum()[idx],I[:,0].cumsum()[idx],I[:,1].cumsum()[idx],
                            M[idx,13:15],Z[idx,1:3]))
    history=np.column_stack([np.flatnonzero(contact),Z[contact,1:4]])
    doc=dict(meta=cfg,scale=SCALE,rate=rate,n=p.N,rows=record.round(7).tolist(),
             touch=history.round(8).tolist(),x=data)
    s='window.annulus_'+key+'='+json.dumps(doc,separators=(',',':'),allow_nan=False)+';\n'
    (directory/(key+'.js')).write_text(s,encoding='utf-8',newline='\n')
    return [key,name,len(X),len(idx),len(s),err,local,mean,*check]


if __name__=='__main__':
    directory=Path('viewer')
    directory.mkdir(exist_ok=True)
    with open('回放核验.csv','w',encoding='utf-8-sig',newline='') as f:
        out=csv.writer(f)
        out.writerow('片名 轨迹 求解点 回放点 字节 最大位移误差 局部角差度 平均角差度 检查间隙 首段编号 末段编号 未排除段数 未排除对段数 首面甲 首面乙 面积比下界 面积比上界'.split())
        for key in (sys.argv[1:] or list(TRACKS)):
            row=build(key,directory)
            print(*row,flush=True)
            out.writerow([format(x,'.12g') if not isinstance(x,str) else x for x in row])
            f.flush()
