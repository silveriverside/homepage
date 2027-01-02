from photos import *

def trial_list():
    for s,b in [(600000,34),(1200000,34),(1200000,36),(600000,36),(300000,36)]:
        yield f'fine-{s}-{b}',dict(n=144,h=2,seq='all',peak=b,S=s,step=.0075,order=2)
    for n,h in [(96,3),(144,3),(192,2)]:
        yield f'divide-{n}-{h}',dict(n=n,h=h,seq='all',peak=34,S=600000,step=.0075,order=2)

if __name__=='__main__':
    for k,v in trial_list():
        sample(k,v)
