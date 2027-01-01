"""口沿软模与平片的共同参数。照片不作贴图。"""
from __future__ import annotations
import numpy as np
from scipy.interpolate import CubicHermiteSpline, CubicSpline
from scipy.ndimage import gaussian_filter1d
from outline import cameras, lift, names
from sheet import Sheet, norm, normalize, ensure

tau = 2*np.pi


def smoothstep(a, b, q):
    x = np.clip((q-a)/(b-a), 0., 1.)
    return x*x*(3.-2.*x)


def strip(m):
    r = [0.]
    t = [0.]
    faces = []
    for j in range(1, m+1):
        n, h = 6*j, 6*(j-1)
        p = len(t)
        # 同一圈相位交错；三角面按方位推进，边界共有 6m 个点。
        u = (j % 2)*.5
        v = ((j-1) % 2)*.5
        r.extend([j/m]*n)
        t.extend((np.arange(n)+u)*tau/n)
        if j == 1:
            faces.extend([[0, p+i, p+((i+1) % n)] for i in range(n)])
            continue
        b = p-h
        # 找两圈最靠近零方位的边，再按角平分线依次跨过。
        so, si = int(-np.floor(u+.5)), int(-np.floor(v+.5))
        i, k = so, si
        while k < si+h or i < so+n:
            x, y = p+i % n, b+k % h
            if i < so+n and (k == si+h or (i+u+.5)*h < (k+v+.5)*n):
                i += 1
                faces.append([y, x, p+i % n])
            else:
                k += 1
                faces.append([y, x, b+k % h])
    return np.array(r), np.array(t), np.array(faces, dtype=np.int32)


def periodic(seq):
    return CubicSpline(np.linspace(0., tau, len(seq)+1), np.concatenate((seq, seq[:1])), bc_type='periodic')


def path3(points, n=2048):
    h = norm(np.roll(points, -1, axis=0)-points)
    t = np.r_[0., h.cumsum()]/h.sum()
    d = np.roll(points, -1, axis=0)-np.roll(points, 1, axis=0)
    d *= (.78*h.sum()/(h+np.roll(h, 1)))[:, None]
    close = lambda a: np.vstack([a, a[:1]])
    P = CubicHermiteSpline(t, close(points), close(d))
    return P(np.arange(n)/n)


settings = [(.012, .32, .30), (.028, .87, .40), (.026, .90, .36),
            (.026, .79, .30), (.017, .68, .33)]


def on_arc(j, r, theta):
    """口沿重参数化。较长的波褶划给较大的材料角度，保留相邻的次序。"""
    raw = path3(lift(j))
    arg = np.arctan2(raw[:, 1], raw[:, 0])
    N = len(raw)
    angle = np.arange(N)*tau/N
    def blur(v, s):
        return gaussian_filter1d(v, s*N/tau, mode="wrap", axis=0)
    off = np.unwrap(arg-angle)
    # 导数保持正，防止某些局部折返把材料点次序翻过来。
    d = np.diff(blur(np.r_[off], .22), append=blur(off, .22)[0])
    weight = np.clip(1+.55*d*N/tau, .42, 1.75)
    mangle = np.r_[0., weight.cumsum()[:-1]]*(tau/weight.sum())
    alpha = np.mean(off+angle-mangle)
    tmat = np.mod(theta-alpha, tau)
    lookup = CubicSpline(np.r_[mangle, tau], np.vstack([raw, raw[:1]]), bc_type="periodic")
    edge = lookup(angle)
    # 手描的深度在折返处很不确定。将方位角拟合为单调序列，限制口沿局部回头的程度。
    from scipy.optimize import isotonic_regression
    sigma, blend, keep = settings[j]
    if sigma:
        edge = blur(edge, sigma)
    phi = np.unwrap(np.arctan2(edge[:, 1],edge[:, 0])-angle)+angle
    turn = (1.-keep)*tau
    vv = phi-keep*angle
    monotone = isotonic_regression(np.r_[vv-turn, vv, vv+turn]).x[N:2*N]+keep*angle
    phi += blend*(monotone-phi)
    xy0 = norm(edge[:, :2])
    edge[:, 0] = xy0*np.cos(phi)
    edge[:, 1] = xy0*np.sin(phi)
    edge_fn = periodic(edge)
    un = np.column_stack([np.cos(theta), np.sin(theta)])
    xy = norm(edge[:, :2])
    zsort = cameras[j][-1]+edge[:, 2]
    # 定量控制中央曲率，外缘高频量向内逐渐减小。
    depth = cameras[j][-1]
    h = [1., .902, .925, .91, .986][j]
    a = [1., 1.44, 1.38, 1.24, .96][j]
    R = h*np.sin(a*r)/np.sin(a)
    z = -depth + depth*(1.-np.cos(a*r))/(1.-np.cos(a))
    sample = edge_fn(tmat)
    planar = np.column_stack([np.cos(angle+alpha), np.sin(angle+alpha)])
    diff = edge.copy()
    diff[:, :2] -= h*planar
    disp = np.zeros_like(sample)
    for d in np.unique(r):
        if d < 1.e-9:
            continue
        mask = r == d
        f = diff if d > .9999 else blur(diff, .81*(1.-d))
        disp[mask] = periodic(f)(tmat[mask])*d**2.25
    core = np.column_stack([un*R[:, None], z])
    mold = core + disp
    # 两片外伸下垂的翼在照片里有明显翻折。以下控制弧向上抬起翼根，不改口沿。
    # 只用来给软模建形。径向和周向宽度均是拟合量，底边不能作盲测。
    def lobe(rc, width, angle, spread, size):
        diff = theta-np.deg2rad(angle)
        turn = np.arctan2(np.sin(diff),np.cos(diff))
        return size*np.exp(-((r-rc)/width)**2-(turn/np.deg2rad(spread))**2)
    if j == 1:
        rise = (lobe(.71,.186,235.,18., .246) + lobe(.795,.181,3.,15., .297)
                - lobe(.61,.19,312.,20., .061))
        rise *= smoothstep(1.,.864,r)
        mold[:,2] += .875*rise
        mold[:,1] += .30*rise
    if j == 2:
        rise = lobe(.721,.18,295.,17.,.097)
        mold[:,2] += rise*smoothstep(1.,.854,r)
    # 平片由低频尺寸决定。首件用圆。其余片的裁边是拟合的一部分。
    size = np.sqrt(xy**2 + .94*zsort**2)*1.056
    mean = [1.128, 1.305, 1.294, 1.264, 1.117][j]
    amp = [0., .82, .81, .60, .15][j]
    delta = blur(size-size.mean(), .205)
    radius = mean+amp*periodic(delta)(tmat)*r**1.65
    flat = np.column_stack([un*(r*radius)[:, None], np.zeros(len(r))])
    return flat, mold, core, sample, alpha


def normals(X, T):
    p, q, r = X[T].transpose(1, 0, 2)
    fn = np.cross(q-p, r-p)
    vn = np.zeros_like(X)
    for j in range(3):
        np.add.at(vn, T[:, j], fn)
    return normalize(vn)


def area(X, T):
    p, q, r = X[T].transpose(1, 0, 2)
    return norm(np.cross(q-p, r-p))*.5


class Pattern:
    def __init__(self, j, m=34):
        self.j = j
        self.m = m
        self.r, self.t, self.T = strip(m)
        self.flat, self.mold, self.core, self.sample, self.alpha = on_arc(j, self.r, self.t)
        self.sheet = Sheet(self.flat, self.T)
        self.rim = np.where(self.r > 1.-1e-10)[0]
        ensure(np.min(normals(self.flat, self.T)[:, 2]) > 0., '原片翻面')
        ensure(np.max(norm(self.sample[self.rim]-self.mold[self.rim])) < 1e-6, '口沿映射错误')

def make_blank(p, guide, bias=1.3, bound=8.):
    # 逆向拟合未知裁边。交换参照与变形面，限制新裁片位于平面上。
    q = Sheet(guide, p.T)
    fixed = p.j == 0
    q.param[:] = [1., 1.e6, 0., .00009, 1.e6, 0.]
    q.load[:, 1] = p.flat
    q.coef[:, 1] = q.mass*(bias+bound*smoothstep(.9, 1., p.r))
    q.coef[:, 0] = 0.
    start = p.flat.copy()
    # 平片内的顶点可滑移。逆向求解从未折叠平面出发，z 梯度应严格为零。
    free = p.r < 1.-1.e-9 if fixed else np.ones(len(start), dtype=bool)
    from scipy.optimize import minimize
    def obj(x):
        start[free, :2] = x.reshape(-1, 2)
        value, d = q.evaluate(start)
        return value, d.reshape(-1, 3)[free, :2].ravel()
    sol = minimize(obj, start[free, :2].ravel(), jac=True, method="L-BFGS-B",
                   options={"maxiter":420, "ftol":3.e-13, "gtol":5.e-9})
    start[free, :2] = sol.x.reshape(-1, 2)
    ensure(sol.status in (0,1), "逆向裁边计算未收敛")
    x = start
    ensure(abs(x[:, 2]).max() < 1.e-10, "裁片脱离平面")
    a, b, c = x[p.T].transpose(1, 0, 2)
    ensure(np.all(np.cross(b-a, c-a)[:, 2] > 0.), "裁片局部翻面")
    return x


def settle(p, target, flat, start, K=6., edge=177., B=.00029, limit=470):
    q = Sheet(flat, p.T)
    q.param[:] = [1., 1.e6, 0., B, 1.e6, 0.]
    q.cell[:,3] = .37 if K>20. else .05
    q.load[:, 1] = target
    q.coef[:, 1] = q.mass*(K+edge*smoothstep(.90, 1., p.r))
    x, n, residual = q.solve(start, limit=limit)
    return x


def design(p):
    # 先求温和的初压，再向带有尖角与波褶的口沿软模过渡。
    p.seed = p.flat.copy()
    z = settle(p, p.mold, p.flat, p.mold)
    for _ in range([1,1,2,2,2][p.j]):
        p.flat = p.seed.copy()
        x = make_blank(p, z, bias=.36, bound=1.6)
        z = settle(p, p.mold, x, z)
        p.flat = x
    p.sheet = Sheet(p.flat, p.T)
    p.target = z
    return p
