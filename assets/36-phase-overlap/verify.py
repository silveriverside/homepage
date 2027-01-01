"""独立核对。NumPy 直接取窗、整数位集穷举闭包，SciPy 整数规划复核最少读数。"""
from base64 import b64decode
from pathlib import Path
from itertools import product
from collections import Counter, defaultdict
from math import isclose
from scipy.optimize import milp, Bounds, LinearConstraint
from scipy.sparse import coo_matrix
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


def unpack(src, line):
    u = np.frombuffer(b64decode(line), '<u4').astype(np.int64).reshape(-1, 9)
    group = (u >> 30) @ (4 ** np.arange(9))
    catalog = np.frombuffer(b64decode(src['codes']), np.uint8).reshape(-1, 9)
    trs = np.array(src['vectors'])[catalog[group]]
    delta = ((u[..., None] >> np.arange(0, 30, 10)) & 1023) - 512
    origin = np.zeros((len(u), 1, 3))
    raw = (delta + np.floor(1000*np.diff(trs, prepend=origin, axis=1)+.5)).cumsum(axis=1)
    return np.concatenate([origin, raw*.001-trs], axis=1)


def data():
    html = (HERE / "index.html").read_text("utf-8")
    source = json.loads(html.split("const readings=")[1].split(";")[0])
    ref = np.array(source["ref"][0]).reshape(10, 3)*.0001
    paths = []
    for line in source["paths"]:
        x = unpack(source, line)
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



def as_int(arr):
    return int.from_bytes(np.packbits(arr, bitorder='little').tobytes(), 'little')


def where(u):
    while u:
        a = u & -u
        yield a.bit_length()-1
        u ^= a


def runs(a):
    return (a & ~(a << 1)).bit_count()


def erosion(mask, L, h):
    a = mask
    for t in range(h, L+1, h):
        a &= mask >> t
    return a


def paint(f, L, h):
    u = f
    for t in range(h, L+1, h):
        u |= f << t
    return u


def convolution(a, b):
    r = Counter()
    for (w, d), n in a.items():
        for (i, j), m in b.items():
            r[w+i, d+j] += n*m
    return r


def counts(F, L, h):
    # 一个密集起点 i 迫使 i..i+L 全真。把它加入最小点串，重新逐窗测量。
    fixed = paint(F, L, h)
    low = erosion(fixed, L, 1)
    bar = (2 << L)-1
    def allowed(i):
        return erosion(fixed | (bar << i), L, h) == F
    options = [i for i in where(F ^ low) if allowed(i)]
    parts = []
    for i in options:
        if not parts or i-parts[-1][-1] > 2*L:
            parts.append([])
        parts[-1].append(i)
    stats = Counter({(low.bit_count(), runs(low)): 1})
    # 两起点相隔超过 2L 时，加它们不能共同改变任何一个窗。
    # 每组从最小点串开始加窗。用选中窗所强制的最小点串作代表。
    # 同一密集结果的最小代表唯一，因为所有额外通过窗全都已被这些点支持。
    for part in parts:
        queue, seen, changes = [fixed], {fixed}, Counter()
        for points in queue:
            g = erosion(points, L, 1)
            changes[(g ^ low).bit_count(), runs(g)-runs(low)] += 1
            for i in part:
                added = points | (bar << i)
                if added not in seen and erosion(added, L, h) == F:
                    seen.add(added)
                    queue.append(added)
        stats = convolution(stats, changes)
    sizes, numbers = zip(*stats.keys())
    return (min(sizes), max(sizes), low.bit_count()+len(options),
            min(numbers), max(numbers), sum(stats.values())), stats, low, options


def solve(terms):
    # 每个条件满足一个可选项。多点项另设一个变量，只有各个分量均取 1 时才能取 1。
    if not terms:
        return 0
    cols = {}
    constraints = []
    def index(v):
        return cols.setdefault(v, len(cols))

    for options in terms:
        constraints.append({index(x): 1 for x in options})
    for item, idx in list(cols.items()):
        for p in item if len(item) > 1 else []:
            constraints.append({index((p,)): 1, idx: -1})
    n, m = len(cols), len(constraints)
    rows = [(i, j, val) for i, c in enumerate(constraints) for j, val in c.items()]
    i, j, v = zip(*rows)
    A = coo_matrix((v, (i, j)), shape=(m, n))
    b = np.arange(m) < len(terms)
    result = milp(np.array([len(item) == 1 for item in cols], float),
                  integrality=1, bounds=Bounds(0., 1.),
                  constraints=LinearConstraint(A, b.astype(float), np.inf),
                  options={'mip_rel_gap': 0.0})
    check(result.success and abs(result.fun-round(result.fun)) < 1e-6, '整数规划未收敛')
    return round(result.fun)


def decide(x, F, G, L, h, options, facts):
    bar, slots = (2 << L)-1, paint(1, L, h)
    sparse, dense = paint(F, L, h), paint(G, L, 1)
    base = dense | sparse
    extra = set(where(dense & ~sparse))
    def possible(i, pos, neg):
        add = pos | (bar << i)
        return not (add & neg) and erosion(add, L, h) == F
    def probe(subset):
        read = sum(1 << j for j in subset)
        pos, neg = sparse | (read & x), read & ~x
        known = erosion(pos, L, 1)
        return [i for i in options if not ((known >> i) & 1) and possible(i, pos, neg)]
    check(not probe(facts), '再看后仍有歧义')
    for p, (passed, fixed, change) in facts.items():
        check(((x >> p) & 1, p in extra) == (passed, fixed), '证据点错误')
        left = probe(set(facts) - {p})
        check(left and left[0] == change, '删去该点后的首个歧义')
    candidates = [i for i in options if not ((G >> i) & 1) and possible(i, base, 0)]
    negs, terms = [], []
    for i in candidates:
        bar_i = bar << i
        direct = {(p,) for p in where(bar_i & ~x)}
        negs.append(direct)
        choices = set(direct)
        # 把这一窗暂设为真。即使用上全部真实的通过点，哪些原失败稀疏窗才会变为真？
        for j in where(erosion(x | bar_i, L, h) ^ F):
            need = (slots << j) & ~(base | bar_i)
            check(need and not (need & ~x), '非通过点不能间接排除')
            choices.add(tuple(where(need)))
        terms.append(choices)
    direct, best = solve(negs), solve(terms)
    check(len(facts) == len(extra)+best, '复核清单不是最短')
    return len(extra), direct, best, len(facts), len(candidates)
def units(p, h, L, lo, size):
    seg = []
    for phase in range(h):
        for j, k in streaks(p[phase::h]):
            a, b = int(phase+j*h), int(phase+(k-1)*h)
            seq = range(a, b+1, h)
            seg.append((a, b, seq, a-h < 0 or b+h+L >= size))
    return sorted(seg)


def measure(bits, L, h, lo):
    views = np.lib.stride_tricks.sliding_window_view(bits, L+1)
    F = views[:, ::h].all(axis=1)
    G = views.all(axis=1)
    check(not (G & ~F).any(), '密集窗在稀疏下丢失')
    dense = units(G, 1, L, lo, len(bits))
    sparse = units(F, h, L, lo, len(bits))
    prev, post, begin, finish = [], [], [], []
    degrees, shares = Counter(), Counter()
    only = 0
    for i, (a, b, xs, _) in enumerate(dense):
        joint = set(xs)
        for j, (c, d, ys, _) in enumerate(sparse):
            if d < a or b < c:
                continue
            same = joint.intersection(ys)
            if not same:
                only += 1
                continue
            degrees[i] += 1
            shares[j] += 1
            prev.append(min(same)-c)
            post.append(d-max(same))
            begin.append(c-a)
            finish.append(d-b)
        check(degrees[i] == min(h, len(xs)), '相位数与窗数')
    majority = [len(r[2]) for i, r in enumerate(dense) if 2*degrees[i] > h]
    row = [F.sum(), (F ^ G).sum(), G.sum(), len(dense), len(sparse), len(prev),
           sum(x == h for x in degrees.values()), len(majority), sum(majority),
           sum(x > 1 for x in shares.values()), len(sparse)-len(shares),
           sum(r[3] for r in sparse), sum(r[3] for r in dense), only,
           sum(p > 0 for p in prev), sum(p > 0 for p in post),
           sum(a*b > 0 for a, b in zip(prev, post)), sum(prev), sum(post),
           sum(begin), sum(finish)]
    return as_int(F), as_int(G), list(map(int, row))


def header(row):
    p, key, t, L, h, k = row[:6]
    return (int(p), key, float(t), tick(L), tick(h)), int(k)


def main():
    paths = data()
    checklist = defaultdict(dict)
    for row in table('最少再看'):
        case, k = header(row)
        lo = RANGES[case[0]][0]
        checklist[case, k][tick(row[6])-lo] = (int(row[7]), int(row[8]), tick(row[9])-lo)
    cases = {}
    for row in table('相位汇总'):
        case, k = header(row)
        cases.setdefault(case, {})[k] = list(map(int, row[6:]))
    check(len(cases) == 96, '对照条件数错误')
    joint = {(int(row[0]), int(row[1])): int(row[2]) for row in table('段数和窗数')}
    examined, improved, checks = 0, 0, 0
    for case, rows in cases.items():
        p, key, u, L, h = case
        lo, hi = RANGES[p]
        totals, ways = [0]*len(rows[0]), Counter({(0, 0): 1})
        totals[26] = 1
        for k, record in enumerate(paths, 1):
            bits = record[key][lo:hi+1] <= u+1e-12
            F, G, row = measure(bits, L, h, lo)
            bounds, stats, low, options = counts(F, L, h)
            check(stats[(G.bit_count(), runs(G))], '存档结果不在可行范围')
            proof = decide(as_int(bits), F, G, L, h, options, checklist.pop((case, k), {}))
            checks += proof[3]
            row += list(bounds) + list(proof)
            check(row == rows[k], (case, k, row, rows[k]))
            totals = [(a*b if j == 26 else a+b) for j, (a, b) in enumerate(zip(totals, row))]
            if case == (0, 'r', .15, 10, 5):
                ways = convolution(ways, stats)
            examined += len(bits)-L
        check(totals == rows[0], (case, totals, rows[0]))
        improved += totals[28] > totals[29]
        if case == (0, 'r', .15, 10, 5):
            check(dict(ways) == joint, '联合分布数错误')
            print('主比较，全部可达组合', len(ways), '种，共', sum(ways.values()), '种密集起点分布')
            print('与存档总数相同', ways[(3995, 20)], '最短清单', totals[30])
    check(not checklist, '未核对的证据')
    print('核完', len(cases), '组，逐窗', examined, '个，复核点', checks,
          '个。允许窗外读数可减少查询的组数', improved)


if __name__ == '__main__':
    main()
