"""从公开坐标核对网页内嵌的十点折线，并独立复算对齐误差。仅使用 Python 标准库。"""
from argparse import ArgumentParser
from base64 import b64encode, b64decode
from pathlib import Path
from zipfile import ZipFile
import csv
import json
import math
import re
import struct

HERE = Path(__file__).resolve().parent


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


def extract(folder, archive):
    names, xtal = pdb(folder / "5AWL.pdb")
    other, nmr = pdb(folder / "2RVD.pdb")
    check(names == other, "两份参照点序不同")
    all_tracks, atoms = [], []
    layout = None
    with ZipFile(archive) as z:
        for k in range(1, 6):
            lines = z.read(f"Chignolin/gro/{k}.gro").decode("ascii").splitlines()
            raw = bytearray()
            extra = bytearray()
            check(len(lines) == 96 * 1501, "轨迹长度异常")
            dist = []
            for step in range(1501):
                index = 96*step
                title = lines[index]
                check(int(lines[index+1]) == 93, "单帧点数异常")
                t = float(re.search(r"t=\s*([.0-9]+)", title)[1])
                check(t == step * 200 and int(title.split("step=")[1]) == 100000 * step,
                      "保存时间或序号错误")
                block = lines[index+2:index+95]
                tags = [(int(l[:5]),l[10:15].strip()) for l in block]
                if layout is None:
                    layout = tags
                check(tags==layout,"显示层的原子次序变化")
                rows = [l for l in block if l[10:15].strip() == "CA"]
                ids = [int(l[:5]) for l in rows]
                check(len(rows) == 10 and ids == list(range(ids[0], ids[0]+10)), "轨迹点序异常")
                check([l[5:10].strip() for l in rows] == names, "轨迹与参照的点名不同")
                points = [[round(1000 * float(l[j:j+8])) for j in (20, 28, 36)] for l in rows]
                dist.extend(math.dist(a,b)/1000 for a,b in zip(points, points[1:]))
                for line, (res, atom) in zip(block, tags):
                    base = points[res-ids[0]]
                    offset = [round(1000*float(line[j:j+8]))-base[h] for h,j in enumerate((20,28,36))]
                    extra.extend(struct.pack("<3h", *offset))
                for point in points[1:]:
                    raw.extend(struct.pack("<3h", *(a-b for a,b in zip(point, points[0]))))
            check(min(dist) > .25 and max(dist) < .5, "相邻点距离异常，先检查坐标是否跨盒")
            print(f"第 {k} 条，相邻点距 {min(dist):.7f} 至 {max(dist):.7f} nm")
            all_tracks.append(b64encode(raw).decode("ascii"))
            atoms.append(b64encode(extra).decode("ascii"))
    # 附加的球棍视图只显示记录内的非氢原子，十点指标不使用这一层。
    return {"ref": xtal + nmr, "paths": all_tracks, "atoms": atoms,
            "group": [a-layout[0][0] for a,b in layout],
            "types": "".join(b[0] for a,b in layout),
            "alpha": [i for i,(_,b) in enumerate(layout) if b=="CA"]}


def embedded():
    s = (HERE/"index.html").read_text("utf-8")
    return json.loads(s.split("const readings=",1)[1].split(";",1)[0])


def center(flat, unit):
    m = [sum(flat[k::3])/10 for k in range(3)]
    return [[(flat[3*j+i]-m[i])*unit for i in range(3)] for j in range(10)]


def det(A):
    x,y,z = A
    return (x[0]*(y[1]*z[2]-z[1]*y[2]) - x[1]*(y[0]*z[2]-z[0]*y[2])
            + x[2]*(y[0]*z[1]-z[0]*y[1]))


def norm(p):
    return sum(x*x for row in p for x in row)


def rmsd(X, Y):
    # 用 3×3 互协方差的奇异值求最小距离，对负行列式单独修正。与网页的 4×4 旋转算法独立。
    H = [[sum(x[a]*y[b] for x,y in zip(X,Y)) for b in range(3)] for a in range(3)]
    B = [[sum(x[i]*x[j] for x in H) for i in range(3)] for j in range(3)]
    m = sum(B[i][i] for i in range(3))/3
    C = [[B[i][j]-(m if i==j else 0) for j in range(3)] for i in range(3)]
    p = math.sqrt(norm(C)/6)
    if p == 0:
        s = [math.sqrt(m)]*3
    else:
        phi = math.acos(max(-1, min(1, det(C)/(2*p**3))))/3
        a = max(0, m+2*p*math.cos(phi))
        c = max(0, m+2*p*math.cos(phi+2*math.pi/3))
        a,b = math.sqrt(a), math.sqrt(max(0,3*m-a-c))
        c = det(H)/(a*b) if a*b > 1e-16 else 0
        s = [a,b,c]
    return math.sqrt(max(0,(norm(X)+norm(Y)-2*sum(s))/10))


def audit(data, deep):
    refs = [center(r,1e-4) for r in data["ref"]]
    check(len(refs)==21 and len(data["paths"])==5, "参照或轨迹数有误")
    with (HERE/"逐帧几何.csv").open(encoding="utf-8-sig") as f:
        rows = list(csv.reader(f))[1:]
    check(len(rows)==7505, "表格行数错误")
    errors = [0.,0.,0.,0.,0.]
    for k,track in enumerate(data["paths"]):
        raw = b64decode(track)
        check(len(raw)==1501*54, "缓存字节数错误")
        for i,vals in enumerate(struct.iter_unpack("<27h",raw)):
            row = list(map(float,rows[1501*k+i]))
            check(row[:3] == [k+1,i,i/5], "序号或时间不符")
            X = center((0,0,0)+vals,.001)
            out = [math.dist(X[0],X[9]),math.sqrt(norm(X)/10),rmsd(X,refs[0])]
            if deep or i%50==0:
                extra = [rmsd(X,Y) for Y in refs[1:]]
                out.extend([min(extra),max(extra)])
            for j,v in enumerate(out):
                errors[j] = max(errors[j],abs(v-row[j+3]))
    print("端距、回转半径、晶体偏差、核磁偏差上下界的独立计算最大差",errors)
    check(max(errors)<2e-8, "独立复算偏差较大")


if __name__ == "__main__":
    ap=ArgumentParser()
    ap.add_argument("--archive",type=Path,help="含五份 gro 的公开压缩包，参照文件放在同一个目录")
    ap.add_argument("--save",type=Path,help="从数据源重建供网页封存的记录")
    ap.add_argument("--full",action="store_true",help="逐帧复核二十份核磁模型")
    args=ap.parse_args()
    if args.archive:
        d=extract(args.archive.parent, args.archive)
        if args.save:
            args.save.write_text(json.dumps(d,separators=(",",":")),encoding="utf-8")
        else:
            check(d==embedded(),"内嵌坐标与源数据不同")
    else:
        d=embedded()
    if not args.save:
        audit(d,args.full)
