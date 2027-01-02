"""核对照片机位的数值积分敏感性。"""
from batch import *

def jobs():
    for rate,name in [({},'arc'),(RATES,'mid')]:
        for step in (.0075,.00375):
            yield f'photo-check-{name}-{round(1.e6*step)}',dict(n=144,h=2,S=1200000,peak=36,seq='all',step=step,**rate)

if __name__=='__main__':batch(jobs(),verbose=240,resume=True)
