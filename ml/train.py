"""Time-ordered search, export, interval calibration and untouched 2026 backtest."""
from __future__ import annotations
import os
for key in ("OPENBLAS_NUM_THREADS","MKL_NUM_THREADS","OMP_NUM_THREADS"):
    os.environ[key] = "1"
import json, math
import numpy as np
from sklearn.linear_model import Ridge
from sklearn.neural_network import MLPRegressor
from sklearn.ensemble import HistGradientBoostingRegressor
from threadpoolctl import threadpool_limits
from ml.data import load, CITIES, ROOT

PUBLIC = ROOT / "public"
GRID = {"ridge":[1, 20, 150], "boost":[[7,80],[15,120],[15,200]], "net":[[16],[32,12],[48,16]]}
BINS = np.array([50,100,200,300,400])

def dump(path, v, pretty=False):
    path.write_text(json.dumps(v, sort_keys=True, allow_nan=False, indent=2 if pretty else None,
                               separators=None if pretty else (",",":"))+"\n")

def climate(rows):
    # Medians of sensor inputs, restricted to each training fold.
    return rows.groupby(["city",rows.date.dt.month]).aqi.median().unstack().loc[CITIES].to_numpy()

def features(d, normal):
    c = np.array([CITIES.index(x) for x in d.city])
    a = d.aqi.to_numpy(dtype=float)
    m = normal[c, d.date.dt.month.to_numpy()-1]
    t = 2*np.pi*(d.target.dt.dayofyear.to_numpy()-1)/365.25
    week = 2*np.pi*d.target.dt.dayofweek.to_numpy()/7
    one = np.eye(len(CITIES))[c]
    return np.round(np.column_stack([(a-100)/100,(m-100)/100,(a-m)/100,np.log1p(a)/5,
                np.sin(t),np.cos(t),np.sin(2*t),np.cos(2*t),np.sin(week),np.cos(week),
                one,one*((a-m)/100)[:,None]]), 9)

def fit(k,h,X,d):
    if k == "ridge":
        model = Ridge(alpha=h)
    elif k == "boost":
        model = HistGradientBoostingRegressor(loss="absolute_error",max_iter=h[1],max_leaf_nodes=h[0],
            min_samples_leaf=70,learning_rate=.075, l2_regularization=2., early_stopping=False,random_state=17)
    else:
        model = MLPRegressor(hidden_layer_sizes=tuple(h),batch_size=512, learning_rate_init=.003,
                     random_state=17,alpha=.5, max_iter=140,tol=.00008,n_iter_no_change=10)
    # Model the change from persistence. Target scale is constant across folds.
    return model.fit(X,(d.y.to_numpy() - d.aqi.to_numpy())/50)

def estimate(model, X, d):
    a = d.aqi.to_numpy()
    val = a if model is None else a + 50 * model.predict(X)
    return np.floor(np.clip(val,0,500)+.5).astype(int)

def export(k, model):
    if k == "ridge":
        return dict(w=model.coef_.tolist(), b=float(model.intercept_))
    if k == "net":
        return [dict(w=w.tolist(),b=b.tolist()) for w,b in zip(model.coefs_, model.intercepts_)]
    # Plain numeric nodes, no pickle or code. Store the raw threshold to preserve equality.
    def tree(nodes):
        return [[int(n["feature_idx"]),float(n["num_threshold"]),int(n["left"]),int(n["right"])]
                if not n["is_leaf"] else [float(n["value"])] for n in nodes]
    return dict(b=float(model._baseline_prediction.item()),trees=[tree(p[0].nodes) for p in model._predictors])

def calibration(pred,d):
    scores = abs(d.y.to_numpy()-pred)/np.sqrt(d.aqi.to_numpy()+10)
    rank = min(len(scores),math.ceil((len(scores)+1)*.8))
    return float(np.sort(scores)[rank-1])

def metrics(y,p,lo,hi):
    e = p-y
    return dict(n=len(y),mae=round(float(abs(e).mean()),3),rmse=round(float(np.sqrt((e**2).mean())),3),
              bias=round(float(e.mean()),3),p90=round(float(np.quantile(abs(e),.9)),2),
              band=round(float(np.mean(np.searchsorted(BINS,p)==np.searchsorted(BINS,y))),4),
              coverage=round(float(np.mean((y>=lo)&(y<=hi))),4),width=round(float((hi-lo).mean()),2),
              misses=int(((p<=200)&(y>200)).sum()),poor=int((y>200).sum()),falseAlerts=int(((p>200)&(y<=200)).sum()))

def main():
    rows,audit = load()
    years = rows.target.dt.year
    train,cal,test=[rows[mask].reset_index(drop=True) for mask in (years<2025,years==2025,years==2026)]
    assert train.target.max() < cal.target.min() <= cal.target.max() < test.target.min()
    scores = {k:[[] for _ in hs] for k,hs in GRID.items()}
    for year in (2023,2024):
        tr,val=rows[years<year],rows[years==year]
        normal=climate(tr)
        X,V = features(tr,normal), features(val,normal)
        for k,hs in GRID.items():
            for i,h in enumerate(hs):
                model=fit(k,h,X,tr)
                err=abs(estimate(model,V,val)-val.y.to_numpy()).mean()
                scores[k][i].append(round(float(err),5))
                print(year,k,h,round(err,4),flush=True)
    idx = {k:int(np.argmin(np.mean(s,axis=1))) for k,s in scores.items()}
    selected={k:GRID[k][i] for k,i in idx.items()}
    best=min(idx,key=lambda k:np.mean(scores[k][idx[k]]))
    normal=climate(train)
    X,C,T = [features(frame, normal) for frame in (train,cal,test)]
    models={k:fit(k,h,X,train) for k,h in selected.items()}
    bundle = dict(version=1, cities=CITIES, default=best, climate=normal.tolist(),
                  models={k:export(k,m) for k,m in models.items()},radii={},support={})
    audit.update(training=len(train), calibration=len(cal), testing=len(test), start=str(test.target.min().date()),
                 end=str(test.target.max().date()),trainingStart=str(train.target.min().date()))
    results=dict(audit=audit, default=best, overall={}, city={},high={}, grid=GRID,
                 validation=scores,selected=selected,monthly={})
    replay = {}
    fixture = {}
    for city in CITIES:
        v = train[train.city==city].aqi
        bundle["support"][city]=[int(v.min()),int(v.max()),len(v), np.bincount(v.to_numpy()//10,minlength=51).tolist()]
        # Only consecutive pairs. The outcome never enters the exported feature pipeline.
        replay[city]=[[str(r.date.date()),int(r.aqi),int(r.y)] for r in test[test.city==city].itertuples()]
        results["city"][city]={}
        fixture[city]={}
    for k,model in {**models,"same":None}.items():
        pc=estimate(model,C,cal)
        p=estimate(model,T,test)
        y=test.y.to_numpy()
        radii=[]
        for city in CITIES:
            b=cal.city==city
            radii.append(calibration(pc[b],cal[b]))
        bundle["radii"][k]=radii
        r=np.ceil(np.sqrt(test.aqi.to_numpy()+10)*test.city.map(dict(zip(CITIES,radii))).to_numpy()).astype(int)
        low,high=np.maximum(0,p-r),np.minimum(500,p+r)
        def stats(mask):
            return metrics(y[mask],p[mask],low[mask],high[mask])
        results["overall"][k]=stats(slice(None))
        results["high"][k]=stats(y>200)
        results["monthly"][k]=[stats(test.target.dt.month==j) for j in range(1,12)]
        for city in CITIES:
            m=test.city==city
            results["city"][city][k]=stats(m)
            fixture[city][k]=np.stack([p[m],low[m],high[m]],axis=1).tolist()
    print("Default",best,"\n",results["overall"],"\n",audit)
    dump(PUBLIC/"model.json",bundle)
    dump(PUBLIC/"scores.json",results)
    dump(PUBLIC/"replay.json",replay)
    dump(ROOT/".cache"/"expected.json",fixture)

if __name__=="__main__":
    with threadpool_limits(limits=1):
        main()
