from wide import *

def higher(j):
    g,i=picks[j]
    cfg=show(g,i)
    m=cfg['m']
    out=[]
    low={13:16,14:14,15:11,16:16}[j]
    for k in range(24):
        n=low+k%6
        opt=dict(cfg,n=n,edges=m*(4+k//6),turn=(k*.552+.71)*360/m)
        try:
            p=figure(**opt)
            r=stats(p)
            paths=chains(p)
            need(r[3]==0 and r[9]<172. and r[8]<1e-5)
            h=Sheet(p)
            quality=float(r[-1])
            out.append((quality,opt,list(map(float,r)),h.band))
        except (ValueError,ArithmeticError):pass
    out.sort(reverse=True,key=lambda x:min(x[0],.012)/(1.+(x[3]/720.)**2)/(1.+(x[2][0]/910.)**2))
    print('序号',j,[(round(quality,5),kw['n'],kw['edges'],int(r[0]),w,round(r[7],2)) for quality,kw,r,w in out[:4]],flush=True)
    Path('wide-%d.json'%j).write_text(json.dumps(out),encoding='utf-8')

if __name__=='__main__':
    for k in sys.argv[1:]:higher(int(k))
