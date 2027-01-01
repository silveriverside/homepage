"""预计算媒体封装。定位使用二进制定点坐标，测量值从未量化的轨迹另算。"""
import base64
import json
import zlib
from pathlib import Path
import numpy as np
from audit import read, area_bound
from sheet import norm, dot, ensure
from outline import silhouettes, cameras, names, rim, project
from dynamics import schedule, smoothstep
from ribs import paths, ribs
from separate import scan

scale=131072


def b64(buf):
    return base64.b64encode(buf).decode('ascii')


def enc(a,fmt):
    return b64(np.ascontiguousarray(a,dtype=fmt).tobytes())


def scalar(arr,dec=7):
    return np.round(np.asarray(arr,float),dec).tolist()


def pack(arr):
    # 初值及前两阶差分各存一个量，其余记三阶时间差分。整数用 ZigZag 和字节面交错编码。
    X=np.rint(scale*arr).astype('<i4')
    for i in range(3):
        X[i+1:] -= X[i:-1]
    U=((X<<1)^(X>>31)).astype('<u4')
    data=U.view('u1').reshape(len(U),-1,3,4).transpose(3,2,0,1).copy().tobytes()
    return b64(zlib.compress(data,8))


def snapped(X):
    return np.rint(X*scale).astype("<i4").astype(float)/scale


def check(X,p):
    a=snapped(X)
    err=norm(a-X).max()
    at=1.
    for x,y in zip(a,a[1:]):
        at=min(at,area_bound(p.T,x,y,p.sheet.refA))
        ensure(len(scan(p.T,x,y,gap=.0049))==0,"量化后净距需复核")
    ensure(at>0.,"量化后退化")
    return [err,at]


def probes(p,count=180):
    """用初始片上的远点采样确定一组固定材料点。优先覆盖压褶线。"""
    priority=1.+.94*np.minimum(1.,abs(p.heights.sum(0))/.045)+.21*p.r
    seen=np.full(len(p.r),10.)
    result=[]
    i=0
    for k in range(count):
        result.append(i)
        seen=np.minimum(seen,norm(p.flat-p.flat[i]))
        i=np.argmax(priority*seen)
    return np.array(result)


def sample_load(p,X,sub,nodes,route):
    m=p.sheet.mass
    f=[np.zeros((len(nodes),3))]
    for k in range(1,56*sub+1):
        t=k/sub
        tool,w,axis,ctrl=schedule(p,t,route)
        guided=.092+.28*smoothstep(.84,1.,p.r)+.17*smoothstep(44.,50.,t)
        u=tool-X[k]
        full=(w*m)[:,None]*(guided[:,None]*u+((1.-guided)*dot(axis,u))[:,None]*axis)
        f.append(full[nodes])
    return np.array(f)


def packet(j,pre,out,verify=True):
    p,a,s=read(pre+'r0j%d.npz'%j,j,0)
    _,b,t=read(pre+'r1j%d.npz'%j,j,1)
    ensure(s==t==2 and p.m==34,"时间或空间格式不符")
    C=np.load(pre+'control%d.npz'%j)
    Q=np.load(pre+'measure%d.npz'%j)
    ensure(np.all((C['checks'][:,3]==0)&(C['checks'][:,1]>0.)),"对照未通过")
    X=[a["X"],b["X"],*C["X"]]
    labels=['A','B','AA','AB','BA','BB']
    info=np.array([Q["info%d"%r] for r in range(2)])
    forceid=probes(p)
    force=np.array([sample_load(p,X[r],s,forceid,r) for r in range(2)])
    peak=norm(force).max()
    fq=np.rint(32766.*force/peak).astype('<i2')
    fdisp=norm(force).ravel()
    fref=np.quantile(fdisp[fdisp>1.e-9],.975)
    probes0=[np.argmax(norm(project(j,x[-1,p.rim])-project(j,y[-1,p.rim]))) for x,y in
             [(X[i],X[k]) for i,k in [(0,1),(2,5),(2,4),(3,5),(2,3),(4,5)]]]
    errors=[check(x,p) for x in X] if verify else []
    data=dict(id=j,name=names[j],image=cameras[j],uv=enc(p.flat,'<f4'),faces=enc(p.T,'<u2'),
              rim=enc(p.rim,'<u2'),mark=enc(p.heights.sum(0)/[.04,.056,.065,.058,.058][j],'<f4'),
              reference=[v[:2] for v in rim[j]],outline=silhouettes[j],paths=paths[j],
              sets=[row[0] for row in ribs[j]],count=len(p.flat),scale=scale,tracks=labels,
              info=scalar(info,8),strain=scalar(np.array([Q['attr0'],Q['attr1']]),6),
              shape=scalar(np.array([Q['score0'],Q['score1']]),6),
              check0=scalar(np.array([Q['check0'],Q['check1']]),16),
              pair=scalar(Q["pair"],8),restart=scalar(C["diff"],8),spot=[int(p.rim[i]) for i in probes0],
              checks=scalar(errors,10),forceIds=forceid.tolist(),peak=float(peak),ref=float(fref),
              force=b64(zlib.compress(fq.tobytes(),7)),x=[pack(x) for x in X])
    js="window.rimEntry("+json.dumps(data,ensure_ascii=False,separators=(',',':'),allow_nan=False)+");\n"
    file=Path(out)/('plate%d.js'%j)
    file.write_text(js,encoding='utf8',newline='\n')
    print(file.name,len(js),np.max(errors,axis=0) if errors else "未核验",flush=True)


if __name__=="__main__":
    import sys
    packet(int(sys.argv[1]),sys.argv[2],sys.argv[3])
