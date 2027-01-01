"""三角薄片。计算均使用模型单位，导出与回放分开。"""
from __future__ import annotations
import os
from pathlib import Path
from ctypes import CDLL, c_void_p, c_int
import numpy as np
from scipy.optimize import minimize

dot = lambda a, b: np.einsum('...i,...i->...', a, b)
norm = lambda a: np.sqrt(dot(a, a))


def normalize(v):
    return v / np.maximum(norm(v)[..., None], 1.e-18)


def ensure(flag, message):
    if not flag:
        raise ValueError(message)


def metrics(X, T):
    p, q, r = X[T].transpose(1, 0, 2)
    area = norm(np.cross(q-p, r-p)) * .5
    mass = np.bincount(T.ravel(), weights=np.repeat(area/3, 3), minlength=len(X))
    pairs = {}
    for wedge, (a, b, c) in enumerate(T.tolist()):
        for i, j, k in ((a, b, c), (b, c, a), (c, a, b)):
            if (j, i) in pairs:
                opposite = pairs[j, i]
                ensure(opposite[3] < 0, '一条边有三个邻面')
                opposite[3] = k
                opposite[4] += area[wedge]
            else:
                ensure((i, j) not in pairs, '三角形方向不一致')
                pairs[i, j] = [i, j, k, -1, area[wedge]]
    ids = np.array([v[:4] for v in pairs.values()], dtype=np.int32)
    areas = np.array([v[4] for v in pairs.values()])
    i, j, k, l = ids.T
    lengths = norm(X[j]-X[i])
    height = areas/lengths
    ensure(len(X)-len(ids)+len(T) == 1, "材料片不再是圆盘拓扑")
    ensure(np.all(mass > 0) and np.all(height > 1.e-6), "网格退化")
    return ids, np.column_stack([lengths, areas / 3, height]), mass


def strain(X, b):
    v = X[b.T]
    return norm(v[0]-v[1])


def principal(X, T, ref):
    # 每个面上两个主伸长，相对初始平片。
    def sides(x):
        y = x[T]
        return y[:, 1:]-y[:, :1]
    u = sides(ref)[:, :, :2]
    v = sides(X)
    a = np.linalg.solve(u, v)
    c = a @ a.transpose(0, 2, 1)
    return np.sqrt(np.maximum(0., np.linalg.eigvalsh(c)))


def py_eval(X, ids, base, old, param, load, weights, triangles, refA, cell, tool):
    """按向量式重写，亦供没有本地库时复算标量、差分与离散耗散。"""
    dif = X[:, None]-load
    terms = np.zeros(6)
    terms[4:] = .5*(weights * dot(dif, dif)).sum(axis=0)
    grad = (dif*weights[:, :, None]).sum(axis=1)
    gap = dot(dif[:,1],tool[:,:3])
    terms[5] += .5*dot(tool[:,3], gap**2)
    grad += tool[:,:3]*(tool[:,3]*gap)[:,None]
    i, j, k, l = ids.T
    inside = l >= 0
    length0, w, height = base.T
    e, p, q = X[j]-X[i], X[k]-X[i], X[l]-X[i]
    A, B = np.cross(e, p), np.cross(q, e)
    length = norm(e)
    theta = np.arctan2(dot(e/length[:, None], np.cross(A, B)), dot(A, B))
    theta[~inside] = 0.
    values = np.column_stack([np.log(length/length0), theta/height])
    K, Y, H = param.reshape(2, 3).T
    deviator = values-(1.+H)*old
    step = np.sign(deviator)*np.maximum(0., np.abs(deviator)-Y)/(1.+H)
    P = old+step
    elastic = values-P
    terms[[0, 2]] = .5*K*(w[:, None]*(elastic**2 + H*P**2)).sum(0)
    terms[[1, 3]] = K*Y*(w[:, None]*np.abs(step)).sum(0)
    force, moment = (w[:, None]*K*elastic).T
    hinge = np.maximum(0., np.abs(theta)-1.95)
    terms[2] += .5*.26 * dot(w, hinge**2)
    moment += np.sign(theta)*.26*w*hinge*height
    grad_j = e * (force/length**2)[:, None]
    r, s = dot(e, p)/length**2, dot(e, q)/length**2
    def other(N):
        return N * (-moment*length / (height*np.maximum(dot(N, N), 1.e-27)))[:, None]
    grad_k, grad_l = other(A), other(B)
    grad_j -= r[:, None]*grad_k+s[:, None]*grad_l
    np.add.at(grad, k, grad_k)
    np.add.at(grad, l[inside], grad_l[inside])
    np.add.at(grad, j, grad_j)
    np.add.at(grad, i, -grad_k-grad_l-grad_j)
    u, v, w3 = triangles.T
    AB, AC = X[v]-X[u], X[w3]-X[u]
    N = np.cross(AB, AC)
    size2 = np.maximum(dot(N, N), 1.e-28)
    a = np.minimum(0., .5*np.log(size2/(1.45*refA)**2))
    coeff = 1.7*refA
    terms[0] += .5*dot(coeff, a*a)
    b = (a*coeff/size2)[:, None]
    g1 = np.cross(AC, N)*b
    g2 = np.cross(N, AB)*b
    np.add.at(grad, v, g1)
    np.add.at(grad, w3, g2)
    np.add.at(grad, u, -g1-g2)
    if cell[:,3].max() > 0.:
        # 另一条求导路径。将面上的两条边先换到正交物质基，使用奇异值分解。
        H = np.array([[cell[:,0],cell[:,1]],[cell[:,1],cell[:,2]]]).transpose(2,0,1)
        C = np.linalg.cholesky(H)
        J = np.stack((AB,AC),axis=2) @ C
        U,D,Vh = np.linalg.svd(J,full_matrices=False)
        power = np.log(np.maximum(D,1e-14)/np.clip(D,.78,1.17))
        kappa = cell[:,3]*refA
        terms[0] += .5 * dot(kappa,dot(power,power))
        stress = (U*(kappa[:,None]*power/np.maximum(D,1.e-14))[:,None,:]) @ Vh @ C.transpose(0,2,1)
        np.add.at(grad, v, stress[:,:,0])
        np.add.at(grad, w3, stress[:,:,1])
        np.add.at(grad, u, -stress.sum(2))
    return terms, grad, np.column_stack((P, values))


def native():
    # 仅在显式指定编译结果时加载。双击回放不用本地动态库。
    file = os.environ.get("FOLD_SHELL_LIB")
    if not file:
        return None
    handle = CDLL(str(Path(file).resolve()))
    op = handle.eval_shell
    op.argtypes = [c_int]*3 + [c_void_p]*14
    op.restype = None
    return op


kernel = native()
plastic = np.array([1., .020, .018, .00036, .115, .018])
elastic = np.array([1., 1.e5, 0., .00036, 1.e5, 0.])


class Sheet:
    def __init__(self, flat, faces):
        self.flat = np.ascontiguousarray(flat, dtype=float)
        self.T = np.ascontiguousarray(faces, dtype=np.int32)
        self.ids, self.base, self.mass = metrics(self.flat, self.T)
        n, m = len(flat), len(self.ids)
        self.n, self.m = n, m
        a, b, c = self.flat[self.T].transpose(1, 0, 2)
        self.refA = norm(np.cross(b-a, c-a))*.5
        self.grad = np.zeros((n, 3))
        self.state = np.zeros((m, 4))
        self.terms = np.zeros(6)
        self.old = np.zeros((m, 2))
        self.load = np.zeros((n, 2, 3))
        self.coef = np.zeros((n, 2))
        self.param = plastic.copy()
        g = np.stack([b-a,c-a],axis=1)
        inv = np.linalg.inv(g @ g.transpose(0,2,1))
        self.cell = np.column_stack((inv[:,0,0],inv[:,0,1],inv[:,1,1],np.zeros(len(inv))))
        self.tool = np.zeros((n,4))
        self.io = [self.ids, self.base, self.old, self.param, self.load, self.coef, self.cell, self.tool, self.grad, self.state, self.terms]
        ensure(all(x.flags.c_contiguous for x in self.io), "内存布局")
        self.addr = [x.ctypes.data for x in self.io]

    def evaluate(self, x, python=False):
        x = np.ascontiguousarray(x, dtype=float).reshape(self.n, 3)
        if python or not kernel:
            res = py_eval(x, self.ids, self.base, self.old, self.param, self.load, self.coef, self.T, self.refA, self.cell, self.tool)
            self.terms[:], self.grad[:], self.state[:] = res
        else:
            kernel(self.n, self.m, len(self.T), self.T.ctypes.data, self.refA.ctypes.data, x.ctypes.data, *self.addr)
        return self.terms.sum(), self.grad.ravel().copy()

    def solve(self, x, limit=250, ftol=2.e-12, gtol=4.e-9):
        opt = minimize(self.evaluate, np.array(x).ravel(), method='L-BFGS-B', jac=True,
                       options=dict(maxcor=11, maxiter=limit, ftol=ftol, gtol=gtol, maxls=36))
        self.evaluate(opt.x)
        ensure(np.isfinite(opt.fun) and opt.status in (0, 1), "未收敛 "+str(opt.message))
        return opt.x.reshape(-1, 3), opt.nit, norm(self.grad).max()
