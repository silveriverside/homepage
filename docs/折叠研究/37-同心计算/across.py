"""跨带继续加密。n 表示每圈段数，h 为每个带的径向格数。"""
from batch import *

def jobs():
    for n,h in [(120,3),(144,3),(96,4),(144,4),(192,4),(180,3)]:
        for seq in SEQS[:2]:
            yield f'net-{n}-{h}-check-{seq}',dict(n=n,h=h,seq=seq,split='check',**RATES)

if __name__=='__main__':
    part=int(sys.argv[1]) if len(sys.argv)>1 else 0
    stride=int(sys.argv[2]) if len(sys.argv)>2 else 1
    batch(jobs(),part=part,stride=stride,verbose=180,resume=True)
