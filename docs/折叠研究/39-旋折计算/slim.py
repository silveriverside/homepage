from retreat import *

def repeat(j,n,steps=None,compare=False):
    p,a,cfg,name=prep(j,n)
    label='linked-'+name
    d=runpiece(a,None if steps else label,limit=steps,verbose=30,solver=Linked,compare=compare)
    if Path(name+'.npz').exists():
        y=load_data(p,a,name)
        k=d.index
        dx=norm(d.X[k]-y.X[y.index[:len(k)]])
        dq=np.rad2deg(abs(d.Q[k]-y.Q[y.index[:len(k)]]))
        dw=abs(d.W.cumsum(axis=0)[k]-y.W.cumsum(axis=0)[y.index[:len(k)]])
        print('两次复核',dx.max(),dq.max(),dw.max(),flush=True)
    if not steps:
        examine(p,a,d)
        if j==14:print('末角',analysis(p,a,d)[-1,:5])
if __name__=='__main__':
    for v in sys.argv[1:]:
        try:repeat(*map(int,v.split(',')))
        except Exception:
            import traceback
            traceback.print_exc()
