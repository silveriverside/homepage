"""只对正文主条件进行独立核对。直接构造点串、枚举真值表和求解整数规划。"""
from base64 import b64decode
from pathlib import Path
from itertools import combinations
from functools import lru_cache
from collections import defaultdict
from math import prod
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



def runs(a):
    return int(a[0]) + np.count_nonzero(a[1:] & ~a[:-1])


def sparse(x):
    return x[:-10] & x[5:-5] & x[10:]


def dense(x):
    return np.lib.stride_tricks.sliding_window_view(x, 11).all(-1)


def recover(a, k):
    # 不用禁集判据。把整窗直接填满，再测试每个稀疏起点。
    f = sparse(a)
    seed = np.zeros(len(a), dtype=np.bool_)
    known = np.flatnonzero(f)
    seed[known] = seed[known+5] = seed[known+10] = True
    g0 = dense(seed)
    points = set()
    goals = []
    for i in np.flatnonzero(f & ~g0):
        h = seed.copy()
        h[i:i+11] = True
        if np.array_equal(sparse(h), f):
            goals.append(int(i))
            for j in np.flatnonzero(h & ~seed):
                h[j] = False
                check(np.array_equal(sparse(h), f) and not dense(h)[i], "单点反例")
                points.add(int(j))
                h[j] = True
    # 先按时间间隙分开。相距超过十步的点不会同属一个窗。
    parts = []
    for i in sorted(points):
        if not parts or i-parts[-1][-1] > 10:
            parts.append([])
        parts[-1].append(i)
    result = []
    for p in parts:
        inds = [i for i in goals if p[0]-10 <= i <= p[-1]]
        inside = np.arange(1 << len(p), dtype=np.int32)
        lo = max(p[0]-10, 0)
        hi = min(p[-1]+11, len(a))
        test = np.tile(seed[lo:hi], (len(inside), 1))
        test[:, np.array(p)-lo] = (inside[:, None] >> np.arange(len(p))) & 1
        good = (test[:, :-10] & test[:, 5:-5] & test[:, 10:]) == f[lo:hi-10]
        ok = good.all(1)
        passed = np.lib.stride_tricks.sliding_window_view(test[ok], 11, axis=1).all(2)
        ys = passed[:, np.array(inds)-lo] @ (1 << np.arange(len(inds)))
        choices = defaultdict(list)
        for x, y in zip(inside[ok].tolist(), ys.tolist()):
            choices[y].append(x)
        delta = {}
        for y in choices:
            g = g0.copy()
            g[inds] = (y >> np.arange(len(inds))) & 1
            delta[y] = int(g.sum()-g0.sum()), int(runs(g)-runs(g0))
        result.append((k, p, inds, dict(choices), delta))
    return result, int(g0.sum()), runs(g0)


def supports(groups, w, d):
    @lru_cache(None)
    def ways(i, ct, add):
        if i == len(groups):
            return int(ct == 0 and add == 0)
        if min(ct, add) < 0:
            return 0
        return sum(ways(i+1, ct-x, add-y) for x, y in groups[i][-1].values())

    def build(i, ct, add, seq):
        if i == len(groups):
            yield tuple(seq)
        else:
            for y, (u, v) in groups[i][-1].items():
                if ways(i+1, ct-u, add-v):
                    yield from build(i+1, ct-u, add-v, seq+[y])

    check(all(v >= 0 for *_, delta in groups for u, v in delta.values()), "段增量符号")
    out = list(build(0, w, d, []))
    check(len(set(out)) == ways(0, w, d), "列出所有给定总数的结果")
    return out


def columns(p, choices):
    al = [(x, y) for y, rows in choices.items() for x in rows]
    # 整数字位表示输入子集。相同子集只算一次。
    mask = (1 << len(al))-1
    q = [sum(1 << i for i, (x, _) in enumerate(al) if (x >> j) & 1) for j in range(len(p))]
    by = {u: sum(1 << i for i, (_, y) in enumerate(al) if y == u) for u in choices}
    return mask, q, by


@lru_cache(None)
def decision(n, pairs, blank, lower):
    m, q, by = columns(range(n), dict(pairs))
    rest = sum(b for y, b in by.items() if y in blank)
    loss = 0

    @lru_cache(None)
    def depth(s):
        nonlocal loss
        if any((s & v) == s for v in by.values()):
            return 0
        moves = []
        for k in q:
            t = s & k
            if not t or t == s:
                continue
            if lower and s & rest:
                moves.append(max(depth(u) for u in (t, s ^ t) if u & rest))
            else:
                moves.append(max(depth(t), depth(s ^ t)))
        cost = 1+min(moves)
        if lower and (s & rest) and (s & ~rest):
            loss = max(loss, cost-depth(s & ~rest))
        return cost

    value = depth(m)
    return value, loss


def tree(p, choices, null=None):
    return decision(len(p), tuple((y, tuple(v)) for y, v in sorted(choices.items())), tuple(null or []), null is not None)

def cover(groups, R):
    # 每对完整结果至少由一组区分。若选定了该组，当地每对输入的异或集合都必须被击中。
    n = sum(len(p) for _, p, *_ in groups)
    observed = table("二十九组")
    bits = []
    e = {}
    rows = []
    cols = []
    coef = []
    low = []
    start = 0

    def constrain(terms, lower):
        for j, x in terms:
            cols.append(j)
            rows.append(len(low))
            coef.append(x)
        low.append(lower)

    for j, (_, p, _, choices, _) in enumerate(groups):
        active = sorted(set(r[j] for r in R))
        assigned = set(map(tick, observed[j][9].split()))
        mask = sum(1 << i for i, t in enumerate(p) if t in assigned)
        bits.extend(int(t in assigned) for t in p)
        for a, b in combinations(active, 2):
            i = n+len(e)
            diff = {x ^ y for x in choices[a] for y in choices[b]}
            e[j, a, b] = i, all(mask & t for t in diff)
            least = []
            for u in sorted(diff, key=int.bit_count):
                if any(t & u == t for t in least):
                    continue
                least.append(u)
                constrain([(start+k, 1) for k in range(len(p)) if u >> k & 1]+[(i, -1)], 0)
        start += len(p)
    for u, v in combinations(R, 2):
        h = [e[j, min(a, b), max(a, b)] for j, (a, b) in enumerate(zip(u, v)) if a != b]
        check(any(y for _, y in h), "公布清单有未区分的结果")
        constrain([(i, 1) for i, _ in h], 1)
    M = coo_matrix((coef, (rows, cols)), shape=(len(low), n+len(e)))
    ans = milp(np.r_[np.ones(n), np.zeros(len(e))], integrality=1,
               bounds=Bounds(0, 1), constraints=LinearConstraint(M, low, np.inf),
               options={"mip_rel_gap": 0.})
    check(ans.success and abs(ans.fun-sum(bits)) < 1.e-6 and ans.mip_gap < 1.e-8, "整数规划未闭合")
    return sum(bits), len(low)


def cost_with_counts(groups, R):
    # 用包含全部输入的真值表复算局部代价。最后一块直接由两位都为真判定。
    subset = [a for a in R if a[6] != 6]
    h = [2]
    e = [2]
    d = []
    blank = []
    win = []
    for j, (_, p, _, choices, _) in enumerate(groups):
        labels = {r[j] for r in R}
        d.append(tree(p, {y: choices[y] for y in labels})[0])
        if j in (18, 22, 26):
            continue
        present = {r[j] for r in subset}
        null = present-{4111} if j == 15 else {0}
        blank.append(len(null))
        win.append(len(present-null))
        cost, loss = tree(p, {y: choices[y] for y in present}, sorted(null))
        h.append(cost)
        e.append(loss)
    for a in subset:
        check((a[18], a[22], a[26]) in ((7, 0, 0), (0, 3, 3)), "合并后的标签")
        check(sum(int(y != 0) if j != 15 else int(y == 4111) for j, y in enumerate(a)
                  if j not in (18, 22, 26)) + int(a[18] == 0) == 1, "恰有一组命中")
    check(len(subset) == prod(blank) + sum(t*prod(blank)//b for b, t in zip(blank, win)), "遗漏的组合")
    prefix = list(range(19))
    bound = []
    for k, tail in [(0, [22, 26]), (7, [19, 20, 21, 23, 24, 25, 27])]:
        subset = [a for a in R if a[18] == k]
        inds = prefix+tail
        check(len(set(tuple(a[i] for i in inds) for a in subset)) == len(subset), "省略组有歧义")
        bound.append(sum(d[i] for i in inds))
    check(max(bound) == sum(h)-max(e), "对手与算法间仍有差距")
    return bound, sum(h), max(e)


def replay(groups, R, a):
    lengths = []
    entries = table("提问顺序")
    for info, type_ in (("仅稀疏", "存档"), ("仅稀疏", "最坏"), ("加两数", "存档"), ("加两数", "最坏")):
        seq = [t for t in entries if t[:2] == [info, type_]]
        active = [dict(z) for _, _, _, z, _ in groups]
        keep = R[:]
        for i, t in enumerate(seq):
            j = int(t[3])-1
            k, p, _, _, _ = groups[j]
            x, v = tick(t[5]), int(t[6])
            check(k == int(t[4]) and x in p and int(t[2]) == i+1, "时刻或组号")
            if type_ == "存档":
                check(a[k-1][x] == v, "回答与档案不符")
            q = p.index(x)
            selected = [{y: [b for b in z if (b >> q) & 1 == bit] for y, z in active[j].items()} for bit in [0, 1]]
            if info == "加两数":
                branches = [[u for u in keep if z[u[j]]] for z in selected]
                check(list(map(int, t[7:10])) == [len(keep)]+[len(b) for b in branches], "候选数")
                keep = branches[v]
            else:
                rest = sum(tree(part[1], z)[0] for m, (part, z) in enumerate(zip(groups, active)) if m != j)
                costs = [tree(p, {y: x for y, x in z.items() if x})[0]+rest for z in selected]
                check(costs == list(map(int, t[8:10])) and max(costs)+1 == int(t[7]), "余下深度")
            active[j] = {y: x for y, x in selected[v].items() if x}
        if info == "仅稀疏":
            check(all(len(choices) == 1 for choices in active), "遗漏末端")
        else:
            check(len(keep) == 1, "总数条件下仍有歧义")
        lengths.append(len(seq))
    return lengths


def main():
    a = [u["r"][:3001] <= .150+1.e-12 for u in data()]
    groups = []
    W = D = 0
    for k, bits in enumerate(a, 1):
        blocks, w, d = recover(bits, k)
        groups.extend(blocks)
        W += w
        D += d
    print(len(groups), W, D, flush=True)
    observed = table("二十九组")
    check(len(groups) == len(observed), "组数")
    # 这里先按间隙找块，再与网页数据核对。
    fixed = worst = 0
    for (k, p, inds, choices, _), row in zip(groups, observed):
        check(k == int(row[1]) and p == list(map(tick, row[2].split())) and
              inds == list(map(tick, row[3].split())), "分组或起点")
        c = tree(p, choices)[0]
        check(c == int(row[7]), "小组完整决策树")
        fixed += len(p)
        worst += c
    R = supports(groups, 3995-W, 20-D)
    print("固定、逐步、候选数", fixed, worst, len(R), flush=True)
    print("给总数后固定清单与约束数", cover(groups, R), flush=True)
    print("给总数后策略、对手与损失", cost_with_counts(groups, R), flush=True)
    print("两种信息下的存档与最坏路径", replay(groups, R, a), flush=True)


if __name__ == "__main__":
    main()
