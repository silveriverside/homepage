"""只打包离线阅览数据。源坐标量化后另作逐段核查。"""
from __future__ import annotations
import numpy as np
from pathlib import Path
import csv,zlib,json,base64
from transfer import source
from support import Contact,window,features
from meeting import proof
from sheet import norm,ensure
from separate import scan
from timeline import intervals
from rows import group


def b64(data):
    return base64.b64encode(data).decode("ascii")


def fixed(X,precision):
    return np.rint(X*precision).astype("<i4")


def compress(U,order=3):
    q=U.copy()
    for j in range(order):
        q[j+1:]-=q[j:-1]
    u=((q<<1)^(q>>31)).astype("<u4")
    fields=u.view("u1").reshape(len(U),-1,3,4)
    return b64(zlib.compress(fields.transpose(3,2,0,1).copy().tobytes(),7))


def shape(m):
    p=source(m)
    I=window(p,low=.809,span=16.,center=133.)
    V=np.unique(p.T[I])
    T=np.searchsorted(V,p.T[I])
    return p,V,I,T


def files():
    with open("成形记录.csv",encoding="utf-8-sig") as f:
        for row in csv.DictReader(f):yield row["计算"],row



framescale=524288
wholeScale=131072
focus={26:[1711,1857,2007,2008],28:[1857,2010,2329,2330],
       34:[3240,3049,3440,3441],42:[4534,4771,5258,5259]}


def js(fname,global_name,value):
    txt=json.dumps(value,ensure_ascii=False,separators=(',',':'),allow_nan=False)
    Path(fname).write_text('"use strict";\nwindow.'+global_name+'='+txt+';\n',encoding='utf-8')


def geom(m):
    p,V,I,T=shape(m)
    ids=np.array(focus[m])
    anchor=np.searchsorted(V,ids)
    ensure(np.array_equal(V[anchor],ids),"锚点缺失")
    return dict(v=V.tolist(),i=I.tolist(),t=T.ravel().tolist(),e=anchor.tolist(),
                r=np.round(p.r[V],8).tolist(),a=np.round(np.degrees(p.t[V]),7).tolist())


def compact(p):
    return np.round(p.astype(float),8).tolist()


def local_data(stem,row,sub,V,I,T):
    d=np.load(stem+".npz")
    X=d["X"][:,V]
    Y=fixed(X,framescale)
    z=Y.astype(float)/framescale
    t=intervals(T,z,sub,gap=1.e-9,full=False)
    a=np.load("check-"+stem+".npz")["events"]
    b=t["events"]
    ensure(len(a)==len(b) and len(a)<=1,"局部量化检查 "+stem)
    times=float(np.max(abs((a-b)[:,:4]))) if len(a) else 0.
    ensure(times<.002,"局部时间偏移 "+str(times))
    force=None
    if "H" in d and d["H"].shape[1]>=9:
        H=d["H"]
        force=compact(np.r_[0,H[:,5]])
    # 发散部分只画一次。表格证据始终保留未量化值。
    m=int(row["受力圈"])
    main=lambda k: None if row[k]=='' else float(row[k])
    info=dict(m=m,src=int(row["来源圈"]),sub=sub,route=row["工序"],name=stem,
              input=np.round(d["flat"][V,:2],7).ravel().tolist(),x=compress(Y),
              enters=[main("首次穿入"),main("最后分开")] if row["首次穿入"] else [],
              close=main("非相邻面间隙上界"),h=main("间隙要求"),k=main("势刚度"),w=main("作用宽度"),
              shift=main("72刻相对原历史口沿点最大差px"),fit=main("图上末帧口沿误差px"),force=force)
    return info,[stem,float(norm(z-X).max()),times,int(t["total"]),float(t["low"])]


def part(r):
    out={}
    logs=[]
    for m in (26,28,34,42):
        p,V,I,T=shape(m)
        for stem,row in files():
            if r!=row["工序"] or int(row["受力圈"])!=m:continue
            info,log=local_data(stem,row,int(row["步每刻"]),V,I,T)
            out[stem]=info
            logs.append(log)
        print("局部",r,m,len(out),flush=True)
    ensure(len(out)==36,"轨迹数")
    js("patch"+r+".js","lipPatch"+r,out)
    np.savez("error"+r+".npz",data=np.array(logs))
    print(r,np.max(np.array([v[1:] for v in logs]),0),flush=True)

def whole(r):
    p,V,I,T=shape(26)
    key=f"linear-26-26-{r}-2"
    X0=fixed(np.load(key+".npz")["X"],wholeScale)
    all0=dict(t=p.T.ravel().tolist(),rim=p.rim.tolist(),count=len(p.r),n=len(X0))
    logs=[]
    for item in (key,f"sheet-26-{r}-2",f"fixed-26-{r}-2"):
        d=np.load(item+".npz")
        X=d["X"]
        U=fixed(X,wholeScale)
        Y=U.astype(float)/wholeScale
        Y[:,V]=fixed(X[:,V],framescale).astype(float)/framescale
        t=intervals(p.T,Y,2,gap=1.e-9,full=False)
        a=np.load("check-"+item+".npz")["events"]
        b=t["events"]
        ensure(len(a)==len(b),"整片局部替换后时段 "+item)
        times=float(np.max(abs((a-b)[:,:4]))) if len(a) else 0.
        ensure(times<.002,"时间偏移 "+str(times))
        all0[item]=compress(U if item==key else U-X0)
        logs.append([item,float(norm(Y-X).max()),times,float(t["low"])])
        print(item,logs[-1],flush=True)
    js("vessel"+r+".js","lipWide"+r,all0)
    np.savez("wideErr"+r+".npz",data=np.array(logs))


def save_topology():
    js("shape.js","lipMesh",dict(scale=framescale,large=wholeScale,
            nets={m:geom(m) for m in (26,28,34,42)}))


if __name__=="__main__":
    import sys
    mode=sys.argv[1] if len(sys.argv)>1 else "all"
    if mode in ("all","shape"):save_topology()
    for index in "AB":
        if mode in ("all","local"+index):part(index)
        if mode in ("all","wide"+index):whole(index)
