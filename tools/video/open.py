"""Step 3. Do drivers turn towards the emptier side? For each tracked vehicle: free distance 10-40 deg left vs right now, turn over the next second."""
import numpy as np
o=np.load('obs.npy'); ts=np.unique(o[:,0]); rng=np.random.default_rng(1)
W=lambda a:(a+np.pi)%(2*np.pi)-np.pi
def free(P,phi,others):
    d=others-P; s=d@[np.cos(phi),np.sin(phi)]; l=abs(d@[-np.sin(phi),np.cos(phi)]); hit=s[(s>1)&(l<1.9)]; return min(20,hit.min()-2 if len(hit) else 20)
rows=[]
for i,t in enumerate(ts[:-2]):
    A=o[o[:,0]==t]; B=o[o[:,0]==ts[i+2]]; dt=ts[i+2]-t
    for k,(tt,x,y,vx,vy) in enumerate(A):
        v=np.hypot(vx,vy); r=np.hypot(x,y)
        if not(2<v<14 and 47<r<81): continue
        q=np.array([x,y])+np.array([vx,vy])*dt; d=np.hypot(*(B[:,1:3]-q).T); j=d.argmin()
        if d[j]>2.2 or np.hypot(*B[j,3:])<1.5: continue
        h=np.arctan2(vy,vx); turn=np.degrees(W(np.arctan2(B[j,4],B[j,3])-h))
        if abs(turn)>60: continue
        oth=np.delete(A[:,1:3],k,0); P=A[k,1:3]
        L=np.mean([free(P,h+np.radians(a),oth) for a in(15,25,35)]); R=np.mean([free(P,h-np.radians(a),oth) for a in(15,25,35)]); F=free(P,h,oth)
        tang=np.degrees(W(np.arctan2(x,-y)-h))  # how far the circle's own direction is to the left
        rows.append([turn,L-R,F,tang,v])
D=np.array(rows); print(len(D),'observations')
X=np.c_[np.ones(len(D)),D[:,1],D[:,3]]; b,*_=np.linalg.lstsq(X,D[:,0],rcond=None)
res=D[:,0]-X[:,[0,2]]@np.linalg.lstsq(X[:,[0,2]],D[:,0],rcond=None)[0]
bs=[np.linalg.lstsq(X[s],D[s,0],rcond=None)[0][1] for s in (rng.integers(0,len(D),len(D)) for _ in range(2000))]
print('turn (deg/s) per metre more room on the left',b[1].round(3),'95% CI',np.percentile(bs,[2.5,97.5]).round(3))
for nm,m in(('blocked ahead (<10 m)',D[:,2]<10),('clear ahead',D[:,2]>=10)):
    s=m&(abs(D[:,1])>3); print(nm,s.sum(),'turns towards the emptier side:',(np.sign(res[s])==np.sign(D[s,1])).mean().round(3))
