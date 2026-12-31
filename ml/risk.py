"""Train a calibrated high-AQI classifier and a challenger for next-day AQI."""
from ml.train import (np, ROOT, PUBLIC, CITIES, dump, metrics, calibration, estimate,
                      climate, load, export, fit, threadpool_limits)
from ml.trend import history, with_prior
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import brier_score_loss, average_precision_score, roc_auc_score, log_loss
import json

GRID=[[5,65],[9,95],[13,120]]

def extra(d,normal):
    # Calendar and spatial features use information known on the bulletin date.
    a=d.aqi.to_numpy()
    idx=np.array([CITIES.index(x) for x in d.city])
    month=d.date.dt.month.to_numpy()-1
    m=normal[idx,month]
    p=normal[idx,(month-1)%12]
    n=normal[idx,(month+1)%12]
    seasonal=np.column_stack([(a+10)/(m+10),(n-p)/100,normal[idx].mean(axis=1)/100,
        d.prior.notna().astype(int),d.target.dt.month,d.target.dt.day])
    return np.round(np.column_stack([with_prior(d,normal),seasonal]),9)

def classifier(h,X,d):
    return HistGradientBoostingClassifier(max_leaf_nodes=h[0],max_iter=h[1],
      learning_rate=.075,min_samples_leaf=100,l2_regularization=3,early_stopping=False,
      random_state=17).fit(X,d.y>200)

def report(y,p):
    return dict(n=len(y),events=int(y.sum()),brier=round(brier_score_loss(y,p),6),
            logLoss=round(log_loss(y,p),6),averagePrecision=round(average_precision_score(y,p),5),
            rocAuc=round(roc_auc_score(y,p),5))

def run():
    d=history(load()[0])
    year=d.target.dt.year
    loss,err=[[] for _ in GRID],[[] for _ in GRID]
    for v in (2023,2024):
        tr,val=d[year<v],d[year==v]
        normal=climate(tr)
        x,z=extra(tr,normal),extra(val,normal)
        for i,h in enumerate(GRID):
            prob=classifier(h,x,tr).predict_proba(z)[:,1]
            loss[i].append(round(brier_score_loss(val.y>200,prob),7))
            reg=fit('boost',h,x,tr)
            err[i].append(round(float(abs(estimate(reg,z,val)-val.y).mean()),6))
    print('Rolling validation Brier and MAE',loss,err,flush=True)
    select=lambda grid: GRID[int(np.argmin(np.mean(grid,axis=1)))]
    tr,cal,te=[d[b].reset_index(drop=True) for b in (year<2025,year==2025,year==2026)]
    normal=climate(tr)
    x,c,t=[extra(q,normal) for q in (tr,cal,te)]
    clf=classifier(select(loss),x,tr)
    cal_logit=clf.decision_function(c).reshape(-1,1)
    platt=LogisticRegression(C=1,random_state=17,tol=1e-9).fit(cal_logit,cal.y>200)
    prob=platt.predict_proba(clf.decision_function(t).reshape(-1,1))[:,1]
    y=te.y.to_numpy()
    event=y>200
    results=report(event,prob)
    results.update(validation=loss,grid=GRID,selected=select(loss),
        constantBrier=round(brier_score_loss(event,np.full(len(te),float((tr.y>200).mean()))),6),
        persistenceBrier=round(brier_score_loss(event,(te.aqi>200).astype(float)),6))
    results['bins']=[]
    bounds=[0,.05,.15,.30,.50,.70,.90,1]
    for a,b in zip(bounds,bounds[1:]):
        mask=(prob>=a)&(prob<b)
        if mask.any():
            results['bins'].append(dict(start=a,end=b,n=int(mask.sum()),events=int(event[mask].sum()),
                    predicted=round(float(prob[mask].mean()),5),observed=round(float(event[mask].mean()),5)))
    for threshold in [.2,.5]:
        yes=prob>=threshold
        results[str(threshold)]=dict(misses=int((~yes&event).sum()),falseAlerts=int((yes&~event).sum()))
    read=lambda p:json.loads(p.read_text())
    data=read(PUBLIC/'model.json')
    scores=read(PUBLIC/'scores.json')
    fixture=read(ROOT/'.cache/expected.json')
    data['risk']=dict(model=export('risk',clf),scale=float(platt.coef_[0,0]),offset=float(platt.intercept_[0]))
    data['version']=3
    scores['risk']=results
    print('Risk',results,flush=True)
    # Compare on a complete validation panel before deciding to ship the challenger.
    reg=fit('boost',select(err),x,tr)
    pc=estimate(reg,c,cal)
    pred=estimate(reg,t,te)
    radii=[calibration(pc[cal.city==city],cal[cal.city==city]) for city in CITIES]
    r=np.ceil(np.sqrt(te.aqi.to_numpy()+10)*te.city.map(dict(zip(CITIES,radii))).to_numpy()).astype(int)
    low,high=np.maximum(0,pred-r),np.minimum(500,pred+r)
    def stats(mask):return metrics(y[mask],pred[mask],low[mask],high[mask])
    print('Challenger',stats(slice(None)),flush=True)
    data['models']['season']=export('season',reg)
    data['radii']['season']=radii
    scores['grid']['season']=GRID
    scores['selected']['season']=select(err)
    scores['validation']['season']=err
    scores['overall']['season']=stats(slice(None))
    scores['monthly']['season']=[stats(te.target.dt.month==j) for j in range(1,12)]
    scores['high']['season']=stats(event)
    risk_fixture={}
    for city in CITIES:
        m=te.city==city
        scores['city'][city]['season']=stats(m)
        fixture[city]['season']=np.stack([pred[m],low[m],high[m]],axis=1).tolist()
        risk_fixture[city]=prob[m].round(10).tolist()
    dump(ROOT/'.cache/risk.json',risk_fixture)
    dump(PUBLIC/'model.json',data)
    dump(PUBLIC/'scores.json',scores)
    dump(ROOT/'.cache/expected.json',fixture)
if __name__=='__main__':
    with threadpool_limits(limits=1):run()
