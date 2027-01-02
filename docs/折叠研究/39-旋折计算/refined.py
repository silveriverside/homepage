from slices import *

def optimize(j,n):
    g,i=picks[j]
    cfg=show(g,i)
    m=cfg['m']
    out=[]
    for k in range(40):
        edges=m*(6+k//10)
        opt=dict(cfg,n=n,edges=edges,turn=(k*.6195+.77)*360./edges)
        try:
            f=figure(**opt)
            r=stats(f)
            paths=chains(f)
            need(r[3]==0 and r[9]<172. and r[8]<1e-5)
            v,u=np.concatenate((f.H[:,:2],f.edge)).T
            shortest=norm(f.x[v]-f.x[u]).min()
            out.append([min(float(r[-1]),.07)*shortest,opt,float(r[-1]),shortest])
        except (ValueError,ArithmeticError):pass
    if not out:print('无',j,n);return
    out.sort(reverse=True,key=lambda x:x[0])
    print(j,n,len(out),'选',out[0],flush=True)
    Path('sharp-%s-%s.json'%(j,n)).write_text(json.dumps(out),encoding='utf8')


def test(j,n,rank=0):
    label='dense%d-%d-%d'%(j,n,rank)
    cfg=json.loads(Path('sharp-%s-%s.json'%(j,n)).read_text(encoding='utf8'))[rank][1]
    p=Sheet(figure(**cfg))
    p.report()
    a=Action(p)
    d=runpiece(a,label,verbose=60,solver=Linked)
    examine(p,a,d)
    print('检查',j,n,rank,analysis(p,a,d)[-1,:6],flush=True)

if __name__=='__main__':
    for s in sys.argv[1:]:
        try:
            ns=[*map(int,s.split(','))]
            if len(ns)==2:optimize(*ns)
            else:test(*ns)
        except Exception:
            traceback.print_exc(limit=4)
