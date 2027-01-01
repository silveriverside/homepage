"""在同一个未知起拍位置上，允许每张照片的曝光开始各自提前或推迟。"""
import csv
import json
import sys
from fractions import Fraction as F
from pathlib import Path
from subprocess import run
from tempfile import TemporaryDirectory
from functools import lru_cache
from 区间复核 import Quadratic, N, NAMES, range_gap

B = 1 << 14


def clock_error(a, b, count, step, gap):
    @lru_cache(maxsize=32768)
    def bounds(c, j, x, y):
        return c.bounds(F((j*B+x)*step, B), F((j*B+y)*step, B))

    def ok(k, p, P, q, Q):
        return all(range_gap(bounds(a, j, p, P), bounds(b, j, q, Q)) <= gap for j in range(k))

    def search(length, k):
        n = B-length
        boxes = [(0, n, 0, n)]
        while boxes:
            x, X, y, Y = boxes.pop()
            if not ok(k, x, X+length, y, Y+length):
                continue
            if x == X and y == Y:
                return x, y
            if X-x >= Y-y:
                mid = (x+X)//2
                boxes.extend(((x, mid, y, Y), (mid+1, X, y, Y)))
            else:
                mid = (y+Y)//2
                boxes.extend(((x, X, y, mid), (x, X, mid+1, Y)))

    # 网格上有解给上界。任意连续区间向外取整后最多多占两格，给下界。
    lo, hi = 0, B
    assert search(0, count) is None
    while hi-lo > 1:
        mid = (lo+hi)//2
        if search(mid, count) is None:
            lo = mid
        else:
            hi = mid
    witness = search(hi, count)
    assert witness is not None and search(hi-1, count) is None
    x, y = witness
    assert ok(count, x, x+hi, y, y+hi)
    bounds.cache_clear()
    Quadratic.bounds.cache_clear()
    return max(0, hi-2), hi, x, y


def verify(data):
    with open('逐帧核算.csv', encoding='utf8', newline='') as f:
        rows = list(csv.reader(f))[1:]
    text = ['纸样,读数,间隔数,曝光占比,连看张数,抖动下界,抖动上界,甲窗口左端,乙窗口左端,窗口长度,分母,上界是否保证曝光互不重叠']
    for row in rows:
        title, kind, m, duty = row[0], row[1], int(row[2]), F(row[3])
        single, group = map(int, row[12:14])
        if not group or group == single:
            continue
        step = N//m
        e = int(step*duty)
        unit = kind == '两点投影'
        two = 50000000 if unit else 100000000
        def read(t):
            k = 3 if unit else t['c']['probe']
            return [x[k]-t['run'][0][k] for x in t['run']]
        a, b = (Quadratic(read(t), e) for t in data[NAMES.index(title)])
        for count in sorted(set([group]+([m] if single == 0 else []))):
            l, h, x, y = clock_error(a, b, count, step, two*a.d)
            values = [*row[:4], count, l/(2*B), h/(2*B), x, y, h, B, int(h <= B*(1-duty))]
            text.append(','.join(map(str, values)))
    out = '\n'.join([*text, ''])
    path = Path('快门抖动.csv')
    if '--write' in sys.argv:
        path.write_text(out, encoding='utf8')
    assert out == path.read_text(encoding='utf8')
    print('查过的记录数', len(rows), '抖动阈值', len(text)-1, '包围宽度', 1/B)


if __name__ == '__main__':
    if not __debug__:
        raise RuntimeError('请启用断言')
    with TemporaryDirectory() as d:
        f = Path(d) / 'grid.json'
        run(['node', '出轨迹.cjs', str(N), str(f)], check=True, capture_output=True)
        verify(json.loads(f.read_text(encoding='utf8')))
