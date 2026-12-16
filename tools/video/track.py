"""Step 2. Follow moving points through the first 14 s, group them into vehicles, place them on the map. Needs v.webm, the Wikimedia file
"Insane traffic at place Charles-de-Gaulle" by Chris Waits (CC BY 2.0), in this folder. Needs numpy, scipy and opencv-python."""
import cv2, numpy as np, json, math
from fit import ground
p=json.load(open('cam.json')); v=cv2.VideoCapture('v.webm')
G=[]
while True:
    ok,f=v.read()
    if not ok: break
    G.append(cv2.cvtColor(f,cv2.COLOR_BGR2GRAY))
orb=cv2.SIFT_create(2500); ref=G[0]; mask=np.zeros_like(ref); mask[150:620]=255
k0,d0=orb.detectAndCompute(ref,mask); bf=cv2.BFMatcher()
S=[];keep=[]
for i in range(0,430,3):
    k,d=orb.detectAndCompute(G[i],None); mm=[a for a,b in bf.knnMatch(d,d0,k=2) if a.distance<.7*b.distance]
    H,inl=cv2.findHomography(np.float32([k[a.queryIdx].pt for a in mm]),np.float32([k0[a.trainIdx].pt for a in mm]),cv2.RANSAC,2)
    if H is None or inl.sum()<60: print('stop',i); break
    S.append(cv2.warpPerspective(G[i],H,(1920,1080))); keep.append(i)
print(len(S),'stabilised frames, last',keep[-1]); dt=3/29.97
bg=np.median(np.array([s[500:] for s in S[::3]]),0).astype('uint8')
tr=[]; act=[]
for n in range(1,len(S)):
    fg=(cv2.absdiff(S[n-1][500:],bg)>22).astype('uint8')*255; fg=cv2.morphologyEx(fg,cv2.MORPH_OPEN,np.ones((3,3),'uint8'))
    M=np.zeros_like(ref); M[500:]=fg
    if act:
        P0=np.float32([t[-1][1] for t in act])[:,None]; P1,st,_=cv2.calcOpticalFlowPyrLK(S[n-1],S[n],P0,None,winSize=(17,17)); B,_,_=cv2.calcOpticalFlowPyrLK(S[n],S[n-1],P1,None,winSize=(17,17))
        nx=[]
        for t,q,b,o in zip(act,P1[:,0],B[:,0],P0[:,0]):
            if np.hypot(*(b-o))<.7 and 500<q[1]<1075 and 5<q[0]<1915: t.append((n,tuple(q))); nx.append(t)
            else: tr.append(t)
        act=nx
    for t in act: cv2.circle(M,tuple(int(a) for a in t[-1][1]),9,0,-1)
    if n%2==0:
        c=cv2.goodFeaturesToTrack(S[n],400,.02,10,mask=M)
        if c is not None: act+= [[(n,tuple(q))] for q in c[:,0]]
tr+=act
# one sample per vehicle per half second: cluster points that sit and move together
out=[]
for n in range(5,len(S)-5,5):
    a=[]
    for t in tr:
        d=dict(t)
        if n-5 in d and n+5 in d: a.append((d[n-5],d[n+5]))
    if not a: continue
    g0=ground(p,[x for x,_ in a]); g1=ground(p,[y for _,y in a]); pos=(g0+g1)/2; vel=(g1-g0)/(10*dt); used=np.zeros(len(a),bool)
    for i in range(len(a)):
        if used[i]: continue
        near=(~used)&(np.hypot(*(pos-pos[i]).T)<2.6)&(np.hypot(*(vel-vel[i]).T)<1.2); used|=near
        if near.sum()<2: continue
        P,V=np.median(pos[near],0),np.median(vel[near],0); out.append([n*dt,*P,*V])
out=np.array(out); np.save('obs.npy',out)
r=np.hypot(out[:,1],out[:,2]); th=np.degrees(np.arctan2(out[:,2],out[:,1]))%360; sp=np.hypot(out[:,3],out[:,4])*3.6
er=out[:,1:3]/r[:,None]; et=np.stack([-er[:,1],er[:,0]],1); vr=(out[:,3:]*er).sum(1); vt=(out[:,3:]*et).sum(1)
on=(r<82)&(r>46)&(sp<60)
print('samples',on.sum(),'still(<3km/h)',((sp<3)&on).mean()/on.mean()); mv=on&(sp>6)
ang=np.degrees(np.arctan2(vr,vt))
print('speed moving quantiles',np.percentile(sp[mv],[10,25,50,75,90]).round(1),'mean all',sp[on].mean().round(1))
print('abs angle from tangent',np.percentile(abs(ang[mv]),[10,25,50,75,90]).round(0))
for lo,hi in((46,57),(57,66),(66,75),(75,82)):
    m=mv&(r>=lo)&(r<hi); print(lo,hi,m.sum(),'angle q10/50/90',np.percentile(ang[m],[10,50,90]).round(0) if m.sum() else '', 'share>20deg',(abs(ang[m])>20).mean().round(2),'speed',np.median(sp[m]).round(1))
