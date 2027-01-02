from refined import *

def publish(j,n,rank=0):
    name='dense%d-%d-%d'%(j,n,rank)
    cfg=json.loads(Path('sharp-%s-%s.json'%(j,n)).read_text(encoding='utf8'))[rank][1]
    p=Sheet(figure(**cfg))
    a=Action(p)
    d=load_data(p,a,name)
    vals=analysis(p,a,d)
    release(p,cfg,a,d,'n%d_%d'%(j,n),name,vals,dict(gamma=p.piece.c.gamma,originShape=picks[j]))

if __name__=='__main__':
    for n in [22,28]:publish(14,n)
