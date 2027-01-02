from fitmesh import *
from spiral import *
import traceback

def case(g,i,rank=0,**opt):
    choices=json.loads(Path('fit-%d-%d.json'%(g,i)).read_text(encoding='utf8'))
    _,cfg,metrics=choices[rank]
    f=figure(**cfg)
    p=Sheet(f,S=opt.pop('S',1.e5))
    a=Action(p,**opt)
    return p,a,cfg

def attempt(g,i,rank=0,tag='',**opt):
    name='sp%d_%d_%d%s'%(g,i,rank,tag)
    p,a,cfg=case(g,i,rank,**opt)
    print(name,cfg,opt,flush=True)
    p.report()
    if Path(name+'.npz').is_file():d=Bag(**dict(np.load(name+'.npz')))
    else:d=runpiece(a,name,verbose=180)
    examine(p,a,d)
    print('完成',name,flush=True)

if __name__=='__main__':
    for s in sys.argv[1:]:
        try:attempt(*map(int,s.split(',')))
        except Exception:
            print('舍去',s,flush=True)
            traceback.print_exc(limit=4)
