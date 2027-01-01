"""用整数和有理数核对主表。轨迹由同目录的 Node 程序产生。"""
import csv
import json
from fractions import Fraction as F
from pathlib import Path
from subprocess import run
from tempfile import TemporaryDirectory
from functools import lru_cache

N = 1536
DEPTH = 37
NAMES = ('翻影', '折页', '双檐', '回书')
M = (2, 3, 4, 6, 8, 12, 16, 24, 32, 48, 64, 96, 128)


class Quadratic:
    """每个开窗时刻 j 到 j+1 上，用端点和切线交点作三个 Bernstein 系数。"""
    def __init__(self, sig, e):
        self.n = len(sig) - e - 1
        self.d = max(e, 1) * 2
        a = [0]
        for x, y in zip(sig, sig[1:]):
            a.append(a[-1] + x + y)
        self.poly = []
        self.at = []
        self.critical = []
        for j in range(self.n):
            if e:
                l = a[j+e] - a[j]
                # 中间系数是段内各条直线在右端的值之和的两倍。
                m = l + sig[j+e] - sig[j]
                r = a[j+1+e] - a[j+1]
            else:
                l, m, r = 2*sig[j], sig[j]+sig[j+1], 2*sig[j+1]
            self.poly.append((l, m, r))
            self.at.append(l)
            if m < min(l, r) or m > max(l, r):
                x = F(l-m, l-2*m+r)
                self.critical.append((j+x, l+(m-l)*x))
        self.at.append(r)
        self.stop = N
        if sig[1] <= 0:
            self.stop = 0
        else:
            below = False
            for j in range(1, len(sig)):
                if sig[j] <= 0:
                    below = True
                elif below:
                    self.stop = max(0, min(N, j-1-e))
                    break

    def __call__(self, x):
        j = min(int(x), self.n-1)
        t = x-j
        l, m, r = self.poly[j]
        return l*(1-t)**2+2*m*t*(1-t)+r*t*t

    @lru_cache(maxsize=2048)
    def bounds(self, a, b):
        ends = [self(a), self(b)]
        starts = int(a) + 1
        stops = int(b) + 1
        ends.extend(self.at[starts:stops])
        ends.extend(y for t, y in self.critical if a < t < b)
        return min(ends), max(ends)


def split(a, m, b):
    # 子段的系数统一乘四，不改变符号。
    t = a + 2*m + b
    return ((4*a, 2*(a+m), t), (t, 2*(m+b), 4*b))


def cover_basis(curve, step, threshold, stop):
    """拆成长度为一格的起拍区间。对子区间作上下界，中间不求根。"""
    margin = threshold*curve.d
    whole = 1 << DEPTH
    lo = hi = 0
    for j in range(step):
        coeffs = [tuple(y-margin for y in curve.poly[i])
                  for i in range(j, stop, step)]
        stack = [(whole, coeffs)]
        while stack:
            n, triples = stack.pop()
            if any(min(row) > 0 for row in triples):
                lo += n
                hi += n
                continue
            mixed = [row for row in triples if max(row) > 0]
            if not mixed:
                continue
            if n == 1:
                hi += n
                continue
            halves = [split(*row) for row in mixed]
            for side in zip(*halves):
                stack.append((n//2, side))
    return F(lo, step*whole), F(hi, step*whole)


def range_gap(a, b):
    return max(a[0]-b[1], b[0]-a[1])


def certify(a, b, step, count, gap):
    """两个相位都可选。每个矩形至少有一张照片的取值范围不交。"""
    intervals = [(F(0), F(step), F(0), F(step))]
    steps = 0
    while intervals:
        x, X, y, Y = intervals.pop()
        steps += 1
        for start in range(0, count*step, step):
            if range_gap(a.bounds(start+x, start+X), b.bounds(start+y, start+Y)) > gap:
                break
        else:
            assert min(X-x, Y-y) > F(1, 2**48), '未分出两种动作'
            u, v = (x+X)/2, (y+Y)/2
            intervals.extend((p, q, r, s) for p, q in ((x, u), (u, X)) for r, s in ((y, v), (v, Y)))
    return steps

def verify(data):
    biggest, cells, best, checks = F(0), 0, 0, 0
    combos = {(p, q, m, frac) for p in NAMES for q in ('两点投影', '动作幅度')
              for m in M for frac in (F(0), F(1, 4), F(1, 2), F(1))}
    with open('逐帧核算.csv', encoding='utf8', newline='') as f:
        lines = list(csv.reader(f))[1:]
    for row in lines:
        title, kind, m, duty = row[0], row[1], int(row[2]), F(row[3])
        combos.remove((title, kind, m, duty))
        step = N//m
        e = int(step*duty)
        unit = kind == '两点投影'
        two = 50000000 if unit else 100000000
        def read(t):
            k = 3 if unit else t['c']['probe']
            return [x[k]-t['run'][0][k] for x in t['run']]
        a, b = (Quadratic(read(t), e) for t in data[NAMES.index(title)])
        for i, (c, threshold, stop) in enumerate(((a, two, a.stop), (a, two*2, a.stop),
                                                 (a, two, N), (b, two, N))):
            lo, hi = cover_basis(c, step, threshold, stop)
            estimate = F(row[4+2*i])
            wiggle = F(51, 10**12)
            assert lo-wiggle <= estimate <= hi+wiggle, (row, i, float(lo), float(hi))
            assert lo == 1 if int(row[5+2*i]) else hi < 1
            biggest = max(biggest, hi-lo)
            checks += 1
        gap = two*a.d
        one, group, prev = map(int, row[12:15])
        first = 0
        for k in range(m):
            pair = [c.bounds(F(k*step), F((k+1)*step)) for c in (a, b)]
            if range_gap(*pair) > gap:
                first = k+1
                break
        assert first == one
        assert prev == (group-1 if group else m)
        left, right = [F(x)*step for x in row[15:17]]
        assert 0 <= left <= step and 0 <= right <= step
        witness = max((abs(a(left+j*step)-b(right+j*step)) for j in range(prev)), default=F(0))
        assert witness <= gap
        assert abs(witness/gap-F(row[17])) <= F(51, 10**11)
        if group:
            cells += certify(a, b, step, group, gap)
            best += 1
        Quadratic.bounds.cache_clear()
    assert not combos
    print('表行', len(lines), '覆盖区间', checks, '最大宽度', float(biggest),
          '已分辨', best, '相位矩形', cells)


if __name__ == '__main__':
    if not __debug__:
        raise RuntimeError('请启用断言')
    with TemporaryDirectory() as d:
        f = Path(d) / 'grid.json'
        run(['node', '出轨迹.cjs', str(N), str(f)], check=True, capture_output=True)
        verify(json.loads(f.read_text(encoding='utf8')))
