from arcs import *
picks=[[0,5],[0,10],[0,13],[0,18],[0,33],[0,42],[0,59],[0,86],[0,98],[0,115],[0,141],[1,12],[1,13],[1,45],[1,49],[1,83],[1,112],[2,4],[2,11],[2,20],[2,29],[2,34],[2,35],[2,42],[2,45]]

def best(g,i,n0=10):
    base=show(g,i)
    m=base['m']
    options=[]
    for k in range(33):
        n=max(n0-3,6)+k%6
        n0e=base['edges']
        edges=n0e if n0e<=10 else m*(3+k//6)
        turn=base['turn'] if n0e<=10 else (k*4.49+1.4)%(360./edges)
        pars=dict(base,n=n,edges=edges,turn=turn)
        try:
            p=figure(**pars);r=stats(p);chains(p)
            if r[3]>0 or r[9]>172. or r[8]>1.e-5:continue
            if p.x.shape[0]>600:continue
            options.append((float(r[-1]),pars,list(map(float,r))))
        except (ArithmeticError,ValueError):pass
    out=sorted(options,reverse=True,key=lambda a:a[0])
    print(g,i,'网格',len(out),'最好的',[(round(a,4),b['n'],b['edges'],int(c[0]),round(c[9],2)) for a,b,c in out[:2]],flush=True)
    Path('fit-%d-%d.json'%(g,i)).write_text(json.dumps(out),encoding='utf8')


if __name__=='__main__':
    for g,i in picks[int(sys.argv[1])::int(sys.argv[2])]:best(g,i)
