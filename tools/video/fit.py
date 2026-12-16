"""Step 1. Work out where the camera stood and looked, from points that are visible in the clip and on the map. Writes cam.json."""
import numpy as np, math, json
from scipy.optimize import least_squares
# Points picked by hand in the first frame: pixel, metres from the arch, degrees. Corners first, then points known only by their distance.
pts=[((685,690),84,180.2),((480,740),84,190.7),((90,912),84,208.5),((1522,716),84,127.7),((1738,775),84,118.7)]
rad=[((1060,1018),45),((870,1062),45),((1270,1040),45),((800,672),83),((890,652),83),((300,838),83),((1420,690),83),((1300,668),83.3)]
def cam(p):
    f,yaw,pit,rol,x,y,h=p
    fw=np.array([math.cos(yaw)*math.cos(pit),math.sin(yaw)*math.cos(pit),-math.sin(pit)]); rt=np.array([math.sin(yaw),-math.cos(yaw),0]); dn=np.cross(fw,rt)
    c,s=math.cos(rol),math.sin(rol); return f,fw,c*rt+s*dn,-s*rt+c*dn,np.array([x,y,h])
def ground(p,uv):
    f,fw,rt,dn,C=cam(p); uv=np.atleast_2d(uv).astype(float)
    d=f*fw+np.outer(uv[:,0]-960,rt)+np.outer(uv[:,1]-540,dn); t=-C[2]/d[:,2]; return C[:2]+d[:,:2]*t[:,None]
def res(p):
    o=[]
    for uv,r,a in pts: g=ground(p,uv)[0]; o+=[g[0]-r*math.cos(math.radians(a)),g[1]-r*math.sin(math.radians(a))]
    for uv,r in rad: o.append(math.hypot(*ground(p,uv)[0])-r)
    f,yaw,pit,rol,x,y,h=p
    return o+[(h-51)/1.5,(x*math.cos(math.radians(154))+y*math.sin(math.radians(154))-10)/1.5]
if __name__=='__main__':
    best=min((least_squares(res,[f,math.radians(154),pi,0,-9,4,51]) for f in (900,1300,1800) for pi in (.3,.5,.7)),key=lambda s:s.cost)
    print(best.x, 'yaw',math.degrees(best.x[1]),'rms',np.sqrt(np.mean(np.square(best.fun)))); print(np.round(best.fun,2)); json.dump(list(best.x),open('cam.json','w'))
