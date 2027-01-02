"""逐圈卸载。同时核对时长、网格和起始扰动。"""
from batch import *
def cases():
    for n,h,split in [(96,2,'check'),(120,2,'check'),(96,2,'forward'),(96,3,'check')]:
        for seq in ('inner','outer'):
            yield f'lift-{n}-{h}-{split}-{seq}',dict(n=n,h=h,method='pass',seq=seq,split=split,**RATES)
    for i,dt in enumerate((.00375,.001875)):
        for seq in ('inner','outer'):
            yield f'lift-time-{i}-{seq}',dict(seq=seq,method='pass',step=dt,**RATES)

def noise():
    for k in range(10,16):
        for method in ['add','pass']:
            for seq in ['inner','outer']:
                yield f'start-{k}-{method}-{seq}',dict(seq=seq,method=method,seed=k,**RATES)

if __name__=='__main__':
    part=int(sys.argv[1]) if len(sys.argv)>1 else 0
    stride=int(sys.argv[2]) if len(sys.argv)>2 else 1
    batch((noise if '--seeds' in sys.argv else cases)(),part=part,stride=stride,resume=True,verbose=360)
