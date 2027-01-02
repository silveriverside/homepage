from retreat import *
if __name__=='__main__':
    for i in [4,5,10,11]:
        need(Path('return14-%s.npz'%i).is_file())
        compare(14,i,True)
