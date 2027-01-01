"""独立核对手描多边形上的可见性界。标准 Python，所有比较使用整数或分数。"""
from csv import DictReader
from fractions import Fraction as Q
from math import isqrt, lcm
from pathlib import Path

here = Path(__file__).resolve().parent


def load(name):
    with (here / (name + '.csv')).open(encoding='utf-8-sig') as src:
        yield from DictReader(src)


outline = [(int(r['横坐标']), int(r['纵坐标'])) for r in load('手描轮廓') if r['编号'] == '9']
assert len(outline) == 31
edges = [(a, b, c-a, d-b, (c-a)**2+(d-b)**2) for (a, b), (c, d) in zip(outline, outline[1:]+outline[:1])]
assert min(z for *_, z in edges) > 0
xs, ys = zip(*outline)
bbox = [min(xs), min(ys), max(xs), max(ys)]


def deeper(x, y, d, side, level):
    """验证 side * D(x/d, y/d) > level/d。D 是带符号的距离，内部为正。"""
    inside = False
    cmp = 1
    g = level*level
    for a, b, u, v, n in edges:
        r, s = x-a*d, y-b*d
        z = u*s-v*r
        if (s < 0) != (s < v*d) and (v > 0) == (z > 0):
            inside = not inside
        m = r*u+s*v
        if m <= 0:
            diff = r*r+s*s-g
        elif m >= n*d:
            diff = (r-u*d)**2+(s-v*d)**2-g
        else:
            diff = z*z-g*n
        if diff <= 0:
            if level >= 0:
                return False
            cmp = min(cmp, -1 if diff < 0 else 0)
    correct = inside == (side > 0)
    return correct or (level < 0 and cmp < 0)


def safe(x, y, side, level):
    d = lcm(x.denominator, y.denominator, level.denominator)
    return deeper(int(x*d), int(y*d), d, side, int(level*d))


def root_up(m):
    z = isqrt(m)
    return z+(z*z != m)


def lower():
    """候选中心的外包框四叉分解。核对每一格整块排除的理由。"""
    values = {r['位置']: r for r in load('九号排除')}
    h = Q(541, 100)
    def visit(code, x0, y0, x1, y1):
        xm, ym = (x0+x1)/2, (y0+y1)/2
        if code in values:
            p = values.pop(code)
            if p['理由'] == '外':
                d2 = (x0-xm)**2+(y0-ym)**2
                radius = Q(root_up(d2.numerator*d2.denominator), d2.denominator)
                assert safe(xm, ym, -1, h+radius)
                return
            assert p['理由'] == '截'
            u, v, a, r, s, b, t = (Q(p[k]) for k in ['纸内横','纸内纵','内半径','纸外横','纸外纵','外半径','比例'])
            assert min(a,b,t,1-t) > 0
            assert safe(u, v, 1, h+a)
            assert safe(r, s, -1, h+b)
            for x in (x0,x1):
                for y in (y0,y1):
                    z = ((1-t)*x+t*u-r)**2+((1-t)*y+t*v-s)**2
                    assert z < (a*t+b)**2
            return
        assert len(code) <= 21 and any(k.startswith(code) for k in values)
        visit(code+'0', x0, y0, xm, ym)
        visit(code+'1', xm, y0, x1, ym)
        visit(code+'2', x0, ym, xm, y1)
        visit(code+'3', xm, ym, x1, y1)
    n = len(values)
    visit('p', *[a+(-h if i<2 else h) for i,a in enumerate(bbox)])
    assert not values
    print('5.41 像素排除全部候选，终格', n)

def upper():
    """把每个必取点连向同一中心，整条线段都避开必空区即可。"""
    c0, c1, unit = 8784124, 4487400, 10000
    delta = 54200
    stats = [0, 0]

    def region(left, low, right, high, d, depth):
        stats[0] += 1
        assert depth <= 25
        x, y = (left+right)*unit, (low+high)*unit
        m = 2*d
        # 把根号上取整以前先乘 unit，会给出更紧的误差界。
        r = root_up(((right-left)**2+(high-low)**2)*unit**2)
        if deeper(x, y, m*unit, -1, r-delta*m):
            return True
        u, v = x-m*c0, y-m*c1
        w = root_up(u*u+v*v)
        def arc(i, parts):
            stats[1] += 1
            scale = 2*parts*m
            xx, yy = scale*c0+(2*i+1)*u, scale*c1+(2*i+1)*v
            radius = (2*i+2)*r+w
            if deeper(xx, yy, scale*unit, 1, radius-delta*scale):
                return True
            if 100*w < 35*r*(i+1):
                return False
            return arc(2*i, parts*2) and arc(2*i+1, parts*2)
        if arc(0,1):
            return True
        x0, xm, x1 = left*2, left+right, right*2
        y0, ym, y1 = low*2, low+high, high*2
        return (region(x0,y0,xm,ym,m,depth+1) and region(xm,y0,x1,ym,m,depth+1)
                and region(x0,ym,xm,y1,m,depth+1) and region(xm,ym,x1,y1,m,depth+1))
    assert region(*bbox,1,0)
    print('5.42 像素存在可行的星形区域，空间格与线段分区', *stats)


if __name__ == '__main__':
    if not __debug__:
        raise RuntimeError('请保持断言开启')
    lower()
    upper()
