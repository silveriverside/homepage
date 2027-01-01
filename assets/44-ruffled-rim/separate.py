"""检查包括相邻面在内的三角面。要求分离轴在运动区间两端分开，并且方向一致。"""
from ctypes import CDLL, c_double, c_int, c_void_p
import os
from pathlib import Path
import numpy as np


def make():
    lib = CDLL(str(Path(os.environ['FOLD_CHECK_LIB']).resolve()))
    f = lib.candidates
    f.argtypes = [c_int, c_void_p, c_void_p, c_void_p, c_double, c_int, c_int, c_int, c_void_p]
    f.restype = c_int
    return f


op = make()


def scan(t, x, y=None, gap=1.e-9, cuts=9, limit=4096, adjacent=True):
    t = np.ascontiguousarray(t, dtype=np.int32)
    x = np.ascontiguousarray(x, dtype=float)
    y = x if y is None else np.ascontiguousarray(y, dtype=float)
    if (x.ndim != 2 or x.shape[1] != 3 or x.shape != y.shape or t.ndim != 2 or t.shape[1] != 3
            or t.min() < 0 or t.max() >= len(x) or not np.isfinite(x+y).all()):
        raise ValueError("非法三角网格")
    if not (0 <= cuts <= 16 and 0. <= gap < 3.):
        raise ValueError("非法分离参数")
    result = np.empty((limit, 2), dtype=np.int32)
    n = op(len(t), t.ctypes.data, x.ctypes.data, y.ctypes.data, gap, cuts, int(adjacent), limit, result.ctypes.data)
    if n < 0 or n > limit:
        raise ValueError("候选数量超限 "+str(n))
    return result[:n]


if __name__ == "__main__":
    T = np.arange(6).reshape(2, 3)
    X = np.array([[0.,0.,0.],[1.,0.,0.],[0.,1.,0.],[.2,.1,1.],[1.2,.1,1.],[.2,1.1,1.]])
    Y = X.copy()
    Y[3:, 2] *= -1.
    assert len(scan(T, X, Y)) == 1
    assert not len(scan(T, X)) and not len(scan(T, Y))
    assert not len(scan(T, X, gap=.995)) and len(scan(T, X, gap=1.005)) == 1
    # 共边平放、共边覆叠、共边从另一张面内转过。
    te = np.array([[0,1,2],[0,1,3]])
    X[3] = [.1,-.5,0.]
    assert not len(scan(te,X))
    X[3,1] += 1.
    assert len(scan(te,X)) == 1
    Y = X.copy()
    X[3,2],Y[3,2]=-.4,.4
    assert not len(scan(te,X)) and not len(scan(te,Y)) and len(scan(te,X,Y))==1
    # 共享原点的两张面夹成扇形，或从另一扇区内扫过。
    tv = np.array([[0,1,2],[0,3,4]])
    X[3:5] = [[0.,-.6,0.],[-.6,0.,0.]]
    assert not len(scan(tv,X))
    X[3:5] = [[.4,.1,.3],[.1,.4,.3]]
    Y = X.copy()
    Y[3:5,2] *= -1.
    assert not len(scan(tv,X)) and not len(scan(tv,Y)) and len(scan(tv,X,Y))==1
    print("分离轴与邻接测试通过")
