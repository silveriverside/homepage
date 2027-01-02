"""一份起折轨迹可以接到多种推法。接点两侧的位置和塑性角逐项相同。"""
from spinoff import *

def blank(n=72,h=2):
    return 'stamp-inner-4200-4000-10000-200-300-900-3000-75000-300-%s-%s-3500-8000'%(n,h)


def action(v,n=72,h=2):
    return 'born-'+blank(n,h)+'-3000-%d-0-vertical-5400-75000'%round(v*1.e6)


PAPER={'zp':blank(),'zq':blank(96)}
AFTER={'za':action(.25),'zb':action(.55),'zc':action(-.55),'zd':action(.7),
       'ze':action(.55,96),'zf':action(.7,96),'zg':action(.35),'zh':action(.4),'zi':action(.9)}
KEYS={**PAPER,**AFTER}


def export(key):
    if key in PAPER:
        row=make(key,PAPER[key],check=True,accuracy=.055)
        d=load(PAPER[key])
        need(d.M[-1,0]==6. and np.max(abs(d.X[0,:,2]))==0. and abs(d.P[0]).max()==0.)
        row.extend(['']*8)
        Path('row-'+key+'.json').write_text(json.dumps(row,default=float),encoding='utf-8')
    else:
        d=load(AFTER[key])
        prep=load(PAPER['zq' if d.X.shape[1]==1440 else 'zp'])
        need(np.array_equal(d.X[0],prep.X[-1]))
        need(np.array_equal(d.P[0],prep.P[-1]))
        need(abs(d.W).max()==0.)
        build_path(key)


if __name__=='__main__':
    SPINS.clear()
    SPINS.update(KEYS)
    for key in sys.argv[1:] or [*KEYS,'table']:
        if key=='table':sheet('从平纸逐段检查.csv')
        else:export(key)
