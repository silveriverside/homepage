"""核对两份同源记录，用存档中十个点复算离散事件。对齐用独立的 3×3 奇异值分解。"""
from argparse import ArgumentParser
from base64 import b64encode, b64decode
from pathlib import Path
from zipfile import ZipFile
from tempfile import TemporaryDirectory
from shutil import copyfileobj
import csv
import json
import re
import sys

import numpy as np

HERE = Path(__file__).resolve().parent
IND = np.array([4, 25, 46, 66, 72, 87, 101, 108, 122, 146], np.int32)


def check(ok, reason):
    if not ok:
        raise ValueError(reason)


def pdb(filename):
    rows = []
    for line in filename.read_text("ascii").splitlines():
        if (line.startswith("ATOM  ") and line[12:16].strip() == "CA"
                and line[16] in " A" and line[21] == "A"):
            xyz = [round(1000 * float(line[j:j+8])) for j in (30, 38, 46)]
            rows.append((int(line[22:26]), line[17:20], xyz))
    num = 1 if filename.stem.upper() == "5AWL" else 20
    check(len(rows) == num * 10, "模型点数有误")
    names = [x[1] for x in rows[:10]]
    models = []
    for k in range(num):
        r = rows[10*k:10*k+10]
        check([a for a, b, _ in r] == list(range(1, 11)), "编号不连续")
        check([b for a, b, _ in r] == names, "各模型点序不同")
        models.append([v for a, b, p in r for v in p])
    return names, models


def gro(z, k, names):
    lines = z.read(f"Chignolin/gro/{k}.gro").decode("ascii").splitlines()
    check(len(lines) == 96 * 1501, "gro 轨迹长度异常")
    allpoints = []
    for step in range(1501):
        index = 96*step
        title = lines[index]
        check(int(lines[index+1]) == 93, "单帧点数异常")
        t = float(re.search(r"t=\s*([.0-9]+)", title)[1])
        check(t == step * 200 and int(title.split("step=")[1]) == 100000 * step,
              "保存时间或序号错误")
        rows = [l for l in lines[index+2:index+95] if l[10:15].strip() == "CA"]
        ids = [int(l[:5]) for l in rows]
        check(len(rows) == 10 and ids == list(range(ids[0], ids[0]+10)), "轨迹点序异常")
        check([l[5:10].strip() for l in rows] == names, "轨迹与参照的点名不同")
        allpoints.append([[float(l[j:j+8]) for j in (20, 28, 36)] for l in rows])
    return np.array(allpoints)


def centered(p):
    return p - p.mean(axis=-2, keepdims=True)


def length(x):
    return np.linalg.norm(x, axis=-1)


def error(x, q):
    a, b = centered(x), centered(q)
    u, s, v = np.linalg.svd(a.swapaxes(-1, -2) @ b)
    u[..., -1] *= np.sign(np.linalg.det(u @ v))[..., None]
    r = u @ v
    check(np.abs(np.linalg.det(r)-1).max() < 2e-13, "刚体旋转错误")
    return np.sqrt(np.mean(length(a @ r - b)**2, axis=-1))


def features(x, ref):
    d = length(x[:, 0] - x[:, -1])
    g = np.sqrt(np.mean(length(centered(x))**2, axis=1))
    r = error(x, ref)
    return d, g, r


def code_pair(dx,fixed):
    lookup={}
    table=[]
    use=[]
    for i, v in fixed:
        a = tuple(v)
        if a not in lookup:
            lookup[a] = len(table)
            table.append(v)
        use.append([i,lookup[a]])
    return [dx, use, table]


def unpack(pair):
    a = np.frombuffer(b64decode(pair[0]), "<i2").reshape(10001, 9, 3).astype(np.float64)
    a = np.concatenate([np.zeros((10001, 1, 3)), a*.001], axis=1)
    for i, offset in pair[1]:
        a[i] -= np.array(pair[2][offset]).reshape(10, 3)
    return a


def extract(archive, other, folder):
    from mdtraj.formats import XTCTrajectoryFile
    names, xtal = pdb(folder / "5AWL.pdb")
    labels, nmr = pdb(folder / "2RVD.pdb")
    check(labels == names, "不同参照的点序有异")
    ref = np.array(xtal[0]).reshape(10, 3)*.0001
    tracks = []
    changed = [["轨迹","指标","时间(ns)","gro(nm)","xtc(nm)","门槛(nm)","gro合格","xtc合格"]]
    timing = [["轨迹","指标","连续点数","gro起点(ns)","xtc起点(ns)","要求全部点都在0.2ns采样上"]]
    def first(a, u, n):
        ok = a<=u+1e-12
        p = np.flatnonzero(np.convolve(ok.astype(int),np.ones(n,dtype=int),mode="valid")==n)
        return float(p[0]/5) if len(p) else ""
    rows = [["编号", "前段比较帧数", "跨盒帧数", "相邻最短(nm)", "相邻最长(nm)", "任一配对差最大(nm)",
             "匹配RMSD最大(nm)", "端距差最大(nm)", "半径差最大(nm)", "偏差差最大(nm)", "端距分类变动帧数", "偏差分类变动帧数"]]
    with ZipFile(archive) as src, ZipFile(other or archive) as movies, TemporaryDirectory() as loc:
        for k in range(1, 6):
            g = gro(movies, k, names)
            path = Path(loc)/f"part{k}.xtc"
            with src.open(f"Chignolin/xtc/nvt_prod_{k}.xtc") as inp, path.open("wb") as out:
                copyfileobj(inp, out, 2**22)
            # 只用首帧寻找 gro 指定的十个位置，余下 1,500 帧用相同的编号验证。
            with XTCTrajectoryFile(str(path)) as f:
                p, t0, n0, h0 = f.read(n_frames=1)
                check(p.shape == (1, 12295, 3), "xtc 首帧点数异常")
                delta = length(p[0, :, None, :] - g[0][None, :, :])
                check(np.array_equal(delta.argmin(axis=0), IND) and delta.min(axis=0).max()<.002,
                      "首帧编号不一致，需另查点对应")
                check((np.sort(delta, axis=0)[1]>.002).all(), "首帧点不唯一")
            parts = []
            with XTCTrajectoryFile(str(path)) as f:
                for i in range(0, 10001, 250):
                    parts.append(f.read(n_frames=min(250, 10001-i), atom_indices=IND))
                check(len(f.read(n_frames=1)[0]) == 0, "还有未读取的帧")
            p, t, n, h = [np.concatenate(a) for a in zip(*parts)]
            path.unlink()
            check(p.shape == (10001, 10, 3) and h.shape == (10001, 3, 3), "xtc 尺寸有异")
            check(np.array_equal(t, 100*np.arange(10001)) and
                  np.array_equal(n, 50000*np.arange(10001)), "xtc 时间或序号错误")
            iv = np.rint(p.astype(float)*1000).astype(np.int64)
            check(np.abs(iv*.001-p).max()<.00001, "坐标精度需要另查")
            dx = iv - iv[:, :1]
            check(np.abs(dx).max()<32767, "偏移超出编码范围")
            # 先还原记录的整数坐标。只对实际跨盒的相邻点应用原盒向量。
            h = h.astype(np.float64)
            step = np.rint(np.diff(dx*.001,axis=1) @ np.linalg.inv(h))
            shift = np.cumsum(step, axis=1) @ h
            fixed = []
            for i in np.where(np.any(shift != 0, axis=(1, 2)))[0]:
                fixed.append([int(i), [0., 0., 0.] + shift[i].reshape(-1).tolist()])
            pair = code_pair(b64encode(dx[:, 1:].astype("<i2").tobytes()).decode("ascii"), fixed)
            x = unpack(pair)
            bond = length(np.diff(x, axis=1))
            check(.25 < bond.min() <= bond.max() < .5, "相邻点距异常")
            overlap = x[:3001:2]
            i, j = np.triu_indices(10, 1)
            pairerr = np.abs(length(overlap[:,i]-overlap[:,j])-length(g[:,i]-g[:,j])).max()
            same = error(overlap, g).max()
            va, vb = features(overlap, ref), features(g, ref)
            row = [k, len(g), len(fixed), bond.min(), bond.max(), pairerr, same]
            row += [np.abs(a-b).max() for a,b in zip(va, vb)]
            for l, u in [(0,.8), (2,.15)]:
                where = np.flatnonzero((va[l]<=u+1e-12) != (vb[l]<=u+1e-12))
                row.append(len(where))
                name="r" if l==2 else "d"
                for j in where:
                    changed.append([k,name,float(j/5),vb[l][j],va[l][j],u,
                                    int(vb[l][j]<=u+1e-12),int(va[l][j]<=u+1e-12)])
                for count in [1,6,26]:
                    timing.append([k,name,count,first(vb[l],u,count),first(va[l],u,count),1])
            print("源坐标核对", *row, flush=True)
            check(pairerr < .005 and same < .005, "不宜串接这两份数据")
            rows.append(row)
            tracks.append(pair)
    return {"ref": xtal+nmr, "paths": tracks}, [("记录对应",rows),("分类变动",changed),("同间隔对照",timing)]


def embedded():
    s = (HERE/"index.html").read_text("utf-8")
    data = json.loads(s.split("const readings=")[1].split(";")[0])
    # 网页可直接按帧取到完整的偏移数组。复核器的源文件读取路径用查表格式。
    # 统一到复核器格式后，逐条检查还原的帧号和全部偏移值。
    packed = []
    for dx, fixes in data["paths"]:
        pair = code_pair(dx, fixes)
        check([[i, pair[2][v]] for i, v in pair[1]] == fixes, "偏移表还原失败")
        packed.append(pair)
    data["paths"] = packed
    return data


def write_table(filename, rows, change):
    text = ""
    for row in rows:
        text += ",".join(f"{v:.10g}" if isinstance(v, float) and abs(v)>1e-12
                         else "0" if isinstance(v, float) else str(v) for v in row)+"\n"
    if change:
        filename.write_bytes(text.encode("utf-8"))
    else:
        check(filename.read_text("utf-8")==text, f"不一致 {filename.name}")


def main():
    ap = ArgumentParser()
    ap.add_argument("--archive", type=Path)
    ap.add_argument("--gro", type=Path)
    ap.add_argument("--save", type=Path)
    ap.add_argument("--full",action="store_true")
    ap.add_argument("--write", action="store_true")
    args=ap.parse_args()
    if args.archive:
        data, table = extract(args.archive, args.gro, args.archive.parent)
        if args.save:
            args.save.write_text(json.dumps(data,separators=(",",":")), "utf8")
        else:
            check(data==embedded(), "已存坐标与来源不一致")
        for key, rows in table:
            write_table(HERE/(key+".csv"), rows, args.write)
    else:
        data=embedded()
    if not args.save:
        verify(data)


def load(name):
    with (HERE/f"{name}.csv").open(encoding="utf-8",newline="") as f:
        it=csv.reader(f)
        next(it)
        return list(it)


def scan(values, u, period, span, step, phase):
    # 参考方法只按各相位的连续区段计数，不遍历候选窗口内的点。
    low, high = (0, 3000) if period == 0 else (3001, 10000)
    start = low + (phase-low) % step
    vals = values[start:high+1:step]
    ok = vals <= u + 1e-12
    bounds = np.flatnonzero(np.diff(np.r_[False, ok, False])).reshape(-1,2)
    return set(start + j*step for i,k in bounds for j in range(i,k-span//step))


def verify(data):
    ref = np.array(data["ref"]).reshape(-1,10,3)*.0001
    coordinates = [unpack(t) for t in data["paths"]]
    h = [features(x,ref[0]) for x in coordinates]
    rows = np.array(load("逐点量值"), dtype=float)
    check(rows.shape==(50005,5),"量值数量异常")
    refset = {}
    for k, (d,g,r) in enumerate(h):
        a = rows[10001*k:10001*(k+1)]
        check(np.array_equal(a[:,0],np.full(10001,k+1)) and
              np.array_equal(a[:,1],np.arange(10001)/10), "轨迹编号或时间异常")
        discrepancy = np.abs(a[:,2:] - np.array([d,g,r]).T).max()
        check(discrepancy < 2e-12,"独立求解的均方根偏差不符")
        print("第",k+1,"条的最大量值差",discrepancy)
    def moment(v):
        return int(round(float(v)*10)) if v else -1

    def test(ok, name, row):
        if not ok:
            raise AssertionError((name,row))
    def starts(key, u, k, period, L, ref_id=0):
        idx=(key,u,k,period,L,ref_id)
        if idx not in refset:
            f=h[k][0 if key=="d" else 2] if not ref_id else error(coordinates[k],ref[ref_id])
            dense=scan(f,u,period,L,1,0)
            refset[idx]=(dense,f)
        return refset[idx]

    samples=load("相位起点")
    test(len(samples)==2160,"相位总数",len(samples))
    totals={}
    for row in samples:
        K,P,S,key,U,H,A,M,Q,L,T,D,E,X=row
        k,p,s,u,h0,a=int(K)-1,int(P),moment(S),float(U),moment(H),moment(A)
        dense,f=starts(key,u,k,p,s)
        seen=scan(f,u,p,s,h0,a)
        sid=(k,p,s,key,u,h0)
        totals.setdefault(sid,set()).update(seen)
        bad = seen-dense
        b0,b1=min(dense,default=-1),min(seen,default=-1)
        lo,hi=(0,3000) if p==0 else (3001,10000)
        test(all(i%h0!=a or i in seen for i in dense),"稀疏点未包括密集合格",row)
        test((hi-s-lo-(a-lo)%h0)//h0+1==int(M) and
             (int(Q),int(L),moment(T),moment(D),moment(X))==
             (len(seen),len(bad),b1,b0,min(bad,default=-1)) and
             (moment(E)==b0-b1 if b0>=0 and b1>=0 else E==""),"区间核查",row)
    print("逐相位核对",len(samples))
    for row in load("窗口汇总"):
        K,P,S,key,U,H,M,Q,L,R,T,X,*_=row
        k,p,s,u,h0=int(K)-1,int(P),moment(S),float(U),moment(H)
        dense,f=starts(key,u,k,p,s)
        seen=totals[(k,p,s,key,u,h0)]
        test(len(seen)==int(Q) and len(seen-dense)==int(L) and
             min(seen,default=-1)==moment(T) and min(seen-dense,default=-1)==moment(X),
             "不同相位合计",row)
    if "--full" in sys.argv:
        all_ref = load("不同参照")
        test(len(all_ref)==1760,"参照总数",len(all_ref))
        last=None
        for row in all_ref:
            ref_id,K,P,S,key,H,Q,L,T,B,I,W=row
            rid=0 if ref_id=="5AWL" else int(ref_id)
            k,p,s,h0=int(K)-1,int(P),moment(S),moment(H)
            if (rid,k)!=last:
                if rid:
                    err=error(coordinates[k],ref[rid])
                last=(rid,k)
            f = err if rid else h[k][0 if key=="d" else 2]
            u=.8 if key=="d" else .15
            dense=scan(f,u,p,s,1,0)
            views=[scan(f,u,p,s,h0,a) for a in range(h0)]
            seen=set.union(*views)
            v0=min(dense,default=-1)
            score=(len(seen),len(seen-dense),min(seen,default=-1),
                   sum(bool(v) and min(v)<=v0-50 for v in views),
                   sum(bool(v) and not dense for v in views),
                   sum(bool(dense) and not v for v in views))
            test(score==(int(Q),int(L),moment(T),int(B),int(I),int(W)),"各参照核查",row)
        print("各参照复核",len(all_ref))


if __name__=="__main__":
    main()
