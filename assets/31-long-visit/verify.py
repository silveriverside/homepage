"""按每个起点直接检查，再归并同一采样相位内重叠的合格窗口。只读页内的教学记录。"""
from base64 import b64decode
from pathlib import Path
from itertools import product
from dataclasses import dataclass
from math import isclose, fsum
import csv
import json

import numpy as np

HERE = Path(__file__).resolve().parent
RANGES = ((0, 3000), (3001, 10000), (0, 10000))


def check(ok, reason):
    if not ok:
        raise ValueError(reason)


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


def unpack(pair):
    a = np.frombuffer(b64decode(pair[0]), "<i2").reshape(10001, 9, 3).astype(np.float64)
    a = np.concatenate([np.zeros((10001, 1, 3)), a*.001], axis=1)
    for i, offset in pair[1]:
        a[i] -= np.array(pair[2][offset]).reshape(10, 3)
    return a


def data():
    html = (HERE / "index.html").read_text("utf-8")
    source = json.loads(html.split("const readings=")[1].split(";")[0])
    ref = np.array(source["ref"][0]).reshape(10, 3)*.0001
    paths = []
    for line in source["paths"]:
        x = unpack(line)
        bond = length(np.diff(x, axis=1))
        check(.357 < bond.min() <= bond.max() < .412, "点序或单位异常")
        d, g, r = features(x, ref)
        paths.append(dict(d=d, r=r))
    check(len(paths) == 5, "记录条数不符")
    return paths


def table(name):
    with (HERE / (name+".csv")).open("r", encoding="utf-8", newline="") as f:
        return list(csv.reader(f))[1:]


def tick(x):
    return int(round(10*float(x))) if x != "" else -1


def close(a, b, ctx):
    if b is None:
        check(a == "", ctx)
    elif not isclose(float(a), float(b), rel_tol=3e-12, abs_tol=3e-12):
        raise ValueError((a, b, ctx))


def check_row(a, b):
    check(len(a) == len(b), ("列数", a, b))
    for x, y in zip(a, b):
        close(x, y, a)


def streaks(v):
    return np.flatnonzero(np.diff(np.r_[False, v, False])).reshape(-1, 2)


def time(t):
    return t/10 if t >= 0 else None


@dataclass
class Segment:
    k: int
    p: int
    a: int
    z: int
    n: int
    b: int
    out: int
    dense: int
    cut: int

    @property
    def f(self):
        return self.b / self.n

    @property
    def D(self):
        return self.z - self.a


def collect(paths, case, detail):
    period, key, u, L, h = case
    lo, hi = RANGES[period]
    records, short, tried = [], 0, 0
    for k, path in enumerate(paths):
        good = path[key] <= u + 1e-12
        views = np.lib.stride_tricks.sliding_window_view(good[lo:hi+1], L+1)
        # 逐窗取每 h 格一个点，稀疏窗与补看均要求窗口两端合格。
        keep = views[:, ::h].all(axis=1)
        dense = views.all(axis=1)
        tried += len(keep)
        check(not (dense & ~keep).any(), "密集通过但稀疏失败")
        for p in range(h):
            first = lo + (p-lo) % h
            samples = good[first:hi+1:h]
            short += sum(int((j-i-1)*h < L) for i, j in streaks(samples))
            # 同一相位上相邻的合格窗合为一段，末尾再加窗宽。
            for i, j in streaks(keep[first-lo::h]):
                a, z = int(first+i*h), int(first+(j-1)*h+L)
                n = int(j-i)
                hit = dense[a-lo:z-lo-L+1:h]
                check(len(hit) == n, "窗计数错误")
                b = int((~hit).sum())
                material = good[a:z+1]
                lost = np.flatnonzero(~material) + a
                runs = streaks(material)
                lengths = np.diff(runs).ravel()-1
                ds = int((lengths >= L).sum())
                longest = lengths.argmax()
                start = a + int(runs[longest, 0])
                peak = int(lost[path[key][lost].argmax()]) if b else -1
                non = int(lost[0]) if b else -1
                impact = sum(int(w <= non <= w+L) for w in range(a, z-L+1, h)) if b else 0
                pos = lambda mask: int(a+h*mask.argmax()) if mask.any() else -1
                row = detail.pop((k, p, a))
                check_row(row, (z/10, int(a-h < lo), int(z+h > hi), n, b, b/n, len(lost),
                                time(non), impact, time(pos(~hit)), time(pos(hit)), ds,
                                lengths[longest]/10, start/10, time(peak)))
                records.append(Segment(k, p, a, z, n, b, len(lost), ds, int(a-h < lo or z+h > hi)))
    check(not detail, "未核对的段")
    return records, short, tried


def weights(r):
    n, b = sum(e.n for e in r), sum(e.b for e in r)
    dur = sum(e.D for e in r)
    p = fsum(e.f for e in r) / len(r) if n else None
    w = b/n if n else None
    d = fsum(e.D * e.f for e in r) / dur if n else None
    return w, d, p, n, b, dur


def confirm(r, row, L, h):
    k, phase, trim = row[:3]
    R = [e for e in r if (not k or e.k+1 == int(k)) and (not phase or e.p == tick(phase))
         and (not int(trim) or not e.cut)]
    w, d, p, n, b, D = weights(R)
    pure = sum(v.b == 0 for v in R)
    lost = sum(v.b == v.n for v in R)
    check_row(row[3:], (len(R), n, b, D/10, pure, len(R)-pure-lost, lost, sum(e.cut for e in R),
                        sum(e.out for e in R), sum(e.dense >= 2 for e in R),
                        sum(e.b == e.n and e.dense > 0 for e in R), w, d, p, p-w if n else None,
                        max(e.n for e in R)/n if n else None, d))
    if n and h == L:
        check(isclose(d, w, abs_tol=1e-14), "相同窗宽与步距的恒等关系")
    if n and h == 1:
        check(b == 0, "没有跳过的点")


def split(r, key):
    # 把每条记录内的起点遗漏比例按该记录的段数重新加权。
    w, d, p, n, b, dur = weights(r)
    if not n:
        return (None, None)
    by = {getattr(v, key) for v in r}
    bridge = {}
    for value in by:
        bridge[value] = weights([e for e in r if getattr(e, key) == value])[0]
    avg = fsum(bridge[getattr(e, key)] for e in r)/len(r)
    return p - avg, avg - w


def check_examples(paths):
    events = {}
    for row in table("五段逐窗"):
        n, k, p, a, z, i, j, count, times = row
        k = int(k)-1
        start, end = tick(i), tick(j)
        u = .155 if int(n) == 5 else .15
        check(start % 5 == tick(p) and end == start+10, row)
        vals = paths[k]["r"]
        miss = [t for t in range(start, end+1) if vals[t] > u+1e-12]
        check(len(miss) == int(count), row)
        check(miss == ([tick(v) for v in times.split(" / ")] if times else []), row)
        events.setdefault(n, (k, tick(a), tick(z), u))
    anchors = table("锚点与相位")
    check(len(events) == 5 and len(anchors) == 25, "锚点数据数量")
    for row in anchors:
        n, k, start, at, phase, seen, label, a, z, number, missed = row
        idx, begin, end, u = events[n]
        ref = paths[idx]["r"][:3001] <= u + 1e-12
        j, p = tick(at), tick(phase)
        check(int(k) == idx+1 and tick(start) == begin, row)
        check(j == begin+int((~ref[begin:end+1]).argmax()) and not ref[j], row)
        check(int(seen) == int(j % 5 == p), row)
        found = [(p+int(c)*5, p+int(d-1)*5) for c, d in streaks(ref[p::5])
                 if p+c*5 <= j <= p+(d-1)*5]
        if found:
            x, y = found[0]
            check((x, y) == (tick(a), tick(z)), row)
            h = [not ref[t:t+11].all() for t in range(x, y-9, 5)]
            check(label == ("长段" if h else "短段"), row)
            check(len(h) == int(number) and sum(h) == int(missed), row)
        else:
            check(label == ("采到越界" if j % 5 == p else "无段覆盖"), row)
            check(not (a or z or number or missed), row)
    print("逐窗与各相位锚点", len(table("五段逐窗")), len(anchors))


def main():
    paths = data()
    def parse(r):
        return int(r[0]), r[1], float(r[2]), tick(r[3]), tick(r[4])
    groups = {parse(r): r[5:] for r in table("分组与长度")}
    cases = set((p, k, u, l, h) for p, (k, u), l, h in product(
        range(3), (("r", .145), ("r", .15), ("r", .155), ("d", .8)), (10, 50), (1, 2, 5, 10)))
    check(set(groups) == cases, "条件缺漏")
    details = {s: {} for s in cases}
    totals = {s: [] for s in cases}
    for r in table("每一段"):
        target = details[parse(r)]
        key = (int(r[5])-1, tick(r[6]), tick(r[7]))
        check(key not in target, "段号重复")
        target[key] = r[8:]
    for row in table("加权汇总"):
        totals[parse(row)].append(row[5:])
    tried = n = m = 0
    for c in sorted(cases):
        p, key, u, L, h = c
        r, short, tests = collect(paths, c, details[c])
        n += len(r)
        tried += tests
        w, d, rate, size, b, span = weights(r)
        m += size
        long = [e for e in r if e.n > 50]
        check_row(groups[c], (*split(r, "k"), *split(r, "p"), rate-w if size else None, short,
                              sum(e.n == 1 for e in r), sum(e.n == 1 and e.b > 0 for e in r),
                              len(long), sum(e.n for e in long), sum(e.b for e in long)))
        check(len(set(tuple(row[:3]) for row in totals[c])) == 2*(6+h) == len(totals[c]), c)
        for row in totals[c]:
            confirm(r, row, L, h)
        if c == (0, "r", .15, 10, 5):
            check(size == 4200 and b == 205, "与上一轮不符")
            print("主条件", len(r), size, b, w, d, rate, split(r, "k"))
    print("独立核对条件、起点、合格窗口、段、加权分组", len(cases), tried, m, n, sum(map(len, totals.values())))
    check_examples(paths)


if __name__ == "__main__":
    main()
