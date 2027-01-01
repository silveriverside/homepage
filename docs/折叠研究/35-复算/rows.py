"""汇集交叉表、局部替换、相同搜索对照与接触计算。"""
from pathlib import Path
import csv
import numpy as np
from transfer import source,basefile
from inspect_form import fit,compare
from sheet import ensure


def group(n):
    parts=n.split("-")
    a=parts[0]
    if a=="linear":return "交叉"
    if a in ("target","finish") or a=="both" and len(parts)>4:return "局部"
    if a=="sham":return "同算法去接触"
    if a=="sheet":return "受力接触"
    return {"guide":"制模接触","fixed":"制模保留裁片","both":"制模与受力","dual":"制模与受力保留裁片"}[a]


def table(fn):
    with open(fn,encoding='utf-8-sig') as f:return list(csv.DictReader(f))


def summaries(label):
    records=sorted(Path(".").glob("check-*.npz"))
    stamps={(r["计算"],r["事件"]):float(r["时刻"]) for r in table("出入位置.csv")}
    bounds={r["计算"]:r for r in table("最小间隙.csv")}
    for check in records:
        path=check.with_name(check.name[6:])
        n=path.stem
        act=group(n)
        if label and act!=label:continue
        d=np.load(path)
        t=np.load(check)
        r=int(d["route"]);s=int(d["steps"])
        m=int(d["receiver"]);a=int(d["source"])
        q=source(m)
        T=d["T"];R=d["R"]
        X=d["X"]
        ensure(len(X)==72*s+1,"缺少帧")
        ensure(np.array_equal(q.T,T),"拓扑变化")
        same=np.array_equal(q.flat,X[0])
        orig=np.load(basefile(m,r))
        frame=fit(1,X[-1],T,q.rim,.25)
        S=orig["X"]
        hits=int(t["total"])
        ensure(bool(hits)==((n,"进入") in stamps),"缺少时间")
        line=[n,act,a,m,"AB"[r],s,"是" if same else "否","相交" if hits else "通过",hits,
              stamps.get((n,"进入"),""),stamps.get((n,"离开"),""),float(t["low"]),
              np.max(R[:,2]),R[:,3].sum(),R[:,11].sum()/R[:,3].sum(),sum(abs(R[:,11]))/R[:,3].sum(),
              frame[0],frame[3]]
        V=[]
        for k in (50,72):
            if same:
                b=compare(1,X[s*k],S[2*k],q)
                V.extend([b[3],b[4],b[5]])
            else:V.extend([""]*3)
        line.extend(V)
        if same:
            delta=np.abs(d['P']-orig['P'])
            line.extend([*delta.max(0)])
        else:line.extend([""]*2)
        if act=="受力接触":
            H=d["H"]
            audit=np.load("audit-"+path.name)["err"]
            active=np.where(H[:,4]>0)[0]
            line.extend([*d["model"],active.size,(active[0]+1)/s,(active[-1]+1)/s,H[:,5].max(),H[:,4].max(),np.max(audit)])
        else:line.extend([""]*9)
        record=bounds.get(n,{})
        line.extend([record.get("间隙下界",""),record.get("间隙上界","")])
        yield [v if isinstance(v,str) else ("%.12g"%v if abs(v)>0 else "0") for v in line]


if __name__=="__main__":
    with open("成形记录.csv","w",encoding="utf-8-sig",newline="") as f:
        w=csv.writer(f)
        w.writerow(["计算","试验","来源圈","受力圈","工序","步每刻","与同圈原裁片相同","整片中面","未排除的面段对","首次穿入","最后分开","面积比下界",
                    "平衡残差峰","工具总功","相对功差","逐步绝对功差和除以总功","图上末帧口沿误差px","图上末帧外轮廓交并比",
                    "50刻相对原历史口沿点平均差px","50刻相对原历史口沿点最大差px","50刻对应顶点最大差",
                    "72刻相对原历史口沿点平均差px","72刻相对原历史口沿点最大差px","72刻对应顶点最大差",
                    "末帧伸缩记忆最大差","末帧弯曲记忆最大差",
                    "间隙要求","作用宽度","势刚度","接触步数","最早接触力","最晚接触力","成对反力和峰值","接触势峰值","独立核算最大差",
                    "非相邻面间隙下界","非相邻面间隙上界"])
        rows=list(summaries(None))
        w.writerows(rows)
        ensure(len(rows)==72 and all(len(q)==37 for q in rows),"表格行列数 "+str((len(rows),len(rows[0]))))
    for key in ["交叉","局部","同算法去接触","受力接触","制模接触","制模保留裁片","制模与受力","制模与受力保留裁片"]:
        items=[r for r in rows if r[1]==key]
        print(key,len(items),"相交",sum(r[7]=="相交" for r in items))
    for row in rows:
        if row[0].endswith("-2") and row[1] in ("受力接触","制模保留裁片","同算法去接触") and len(row[0].split("-"))==4:
            print(row[0],row[16:26])
