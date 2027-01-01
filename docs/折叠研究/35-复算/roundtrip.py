from bundle import *
count=0
for name,row in files():
    d=np.load(name+'.npz')
    X=d["X"]
    p,V,I,T=shape(int(row["受力圈"]))
    read=np.fromfile('view-'+name+'.i4',dtype='<i4')
    ensure(np.array_equal(fixed(X[:,V],framescale).ravel(),read),"解码局部 "+name)
    count+=read.size//3
for r in "AB":
    p,V,I,T=shape(26)
    for k in (f"linear-26-26-{r}-2",f"sheet-26-{r}-2",f"fixed-26-{r}-2"):
        X=np.load(k+'.npz')["X"]
        a=fixed(X,wholeScale)/wholeScale
        a[:,V]=fixed(X[:,V],framescale)/framescale
        read=np.fromfile('model-'+k+'.f4',dtype='<f4')
        ensure(np.array_equal(read,a.ravel()),"解码整片 "+k)
        count+=read.size//3
print("完整核对三维点",count)
