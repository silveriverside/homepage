"""第六道全部局部折角，含非保留帧在时间插值后的实读。"""
from fieldview import *


def main():
    with open('沿周复读.csv','w',encoding='utf-8-sig',newline='') as file:
        w=csv.writer(file)
        w.writerow('标识 求解节点数 局部读数个数 局部折角最大差 每圈均角最大差 起始第33段 终末第33段 第33段记忆 第六道均角'.split())
        for key,name in dict(DSET,aa=TESTS['aa']).items():
            d=load(name)
            v=np.fromfile(key+'-six.bin',dtype='<f8').reshape(len(d.M),72)
            q=-np.rad2deg(d.C[:,5])
            m=-np.rad2deg(d.P[0,5])
            error=abs(v-q).max()
            mean=abs(v.mean(axis=1)-d.A[:,5]).max()
            need(error<.024 and mean<.02)
            w.writerow([key,len(v),v.size,*[format(t,'.12g') for t in
                        (error,mean,q[0,32],q[-1,32],m[32],d.A[-1,5])]])
            print(key,len(v),error,mean,flush=True)


if __name__=='__main__':main()
