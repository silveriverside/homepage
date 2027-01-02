"""网格、对角线和角场转移的对照。未收敛时保留该行，不能数成合并。"""
from adapt import *

def cases():
    for n,h in [(72,2),(96,2),(72,3),(144,2),(144,3),(144,4),
                (72,4),(96,3),(108,3),(120,4)]:
        yield n,h,'check','box'
    for s in ['radial','forward','back']:
        for n,h in [(72,2),(144,4)]:yield n,h,s,'box'
    for n,h in [(96,2),(144,3),(144,4)]:yield n,h,'check','linear'
    for n,h in [(180,5),(216,4),(216,6)]:
        for k in ['box','linear']:yield n,h,'check',k

if __name__=='__main__':
    for n,h,s,k in cases():
        print('#',n,h,s,k,flush=True)
        for a in ['A','D','mix']:print_set(a,n,h,s,k)
