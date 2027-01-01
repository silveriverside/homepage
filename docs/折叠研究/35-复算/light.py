"""以每个面面积的三分之一分配到顶点。多层重复遮挡经指数压缩。"""
from ctypes import CDLL,c_void_p,c_int
import os
from bundle import *
from adjust import normals,area
from transfer import source


def radiance(filename):
    lib=CDLL(str(Path(os.environ.get("FOLD_LIGHT_LIB","light.dll")).resolve()))
    fun=lib.visibility
    fun.argtypes=[c_int]+[c_void_p]*3
    fun.restype=None
    d=np.load(filename+".npz")
    T=d["T"]
    X=d["X"]
    n=X.shape[1]
    occ=np.zeros((*X.shape[:2],2))
    for x,out in zip(X,occ):
        N=normals(x,T)
        mass=np.bincount(T.ravel(),np.repeat(area(x,T)/3.,3),minlength=n)
        field=np.ascontiguousarray(np.c_[N,mass])
        fun(n,x.ctypes.data,field.ctypes.data,out.ctypes.data)
    g=np.rint(255.*(1.-np.exp(-occ*1.29))).astype("i2")
    print(filename,np.round(np.percentile(g,[10,50,80,95,99,100]),2),flush=True)
    return g


def save(r):
    base=f"linear-26-26-{r}-2"
    ref=radiance(base)
    data={}
    for n in [base,f"sheet-26-{r}-2",f"fixed-26-{r}-2"]:
        values=ref.copy() if n==base else radiance(n)-ref
        values[1:]-=values[:-1]
        data[n]=b64(zlib.compress(values.astype("u1").tobytes(),9))
    js("light"+r+".js","lipLight"+r,data)
    print("文件字节",Path("light"+r+".js").stat().st_size)


if __name__=="__main__":
    import sys
    for r in sys.argv[1:]:save(r)
