"""用轮廓弦段估算重合度，仅作数值对照。"""
from shapely import Polygon, union_all
from 投影复核 import DATA, TRACE, S, projected

target=Polygon(TRACE)
for d in DATA[:3]:
    curves=projected(d)
    shape=union_all([Polygon([(x/S,y/S) for x,y in q]).buffer(0) for q in curves])
    iou=shape.intersection(target).area/shape.union(target).area
    print(d['name'],f'重合 {iou:.4%}，多出 {(shape-target).area:.2f}，缺少 {(target-shape).area:.2f}')
