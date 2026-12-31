"""Build a two-reading forecast and compare with the frozen one-reading model."""
from ml.train import (np, load, fit, calibration, estimate, export, metrics, climate,
                      features, dump, CITIES, PUBLIC, ROOT, threadpool_limits)
import json
import pandas as pd

GRID = [[7,90],[12,130],[20,150]]

def history(rows):
    # Only the immediately preceding day's reading is eligible. A missing day stays missing.
    prior=rows[['city','date','aqi']].copy()
    prior['date']+=pd.Timedelta(days=1)
    return rows.merge(prior.rename(columns={'aqi':'prior'}),how='left',on=['date','city'],validate='one_to_one')

def with_prior(rows,normal):
    a=rows.aqi.to_numpy()
    p=rows.prior.fillna(rows.aqi).to_numpy()
    return np.column_stack([features(rows,normal),np.round(np.column_stack([
        (p-100)/100, (a-p)/100,(a-p)/(a+p+10), np.abs(a-p)/100]),9)])

def fit_trend(d,normal,h):
    tr=d[d.prior.notna()]
    return fit("boost",h,with_prior(tr,normal),tr)

def run():
    rows,_=load()
    rows=history(rows)
    years=rows.target.dt.year
    tests=[[] for _ in GRID]
    for yr in [2023,2024]:
        tr=rows[years<yr]
        val=rows[(years==yr)&rows.prior.notna()]
        normal=climate(tr)
        V=with_prior(val,normal)
        for i,h in enumerate(GRID):
            p=estimate(fit_trend(tr,normal,h),V,val)
            tests[i].append(float(np.mean(abs(p-val.y.to_numpy()))))
    selected=GRID[int(np.argmin(np.mean(tests,axis=1)))]
    print('Historical validation MAE',tests,selected)
    train,cal,test=[rows[b].reset_index(drop=True) for b in (years<2025,years==2025,years==2026)]
    normal=climate(train)
    model=fit_trend(train,normal,selected)
    read=lambda p:json.loads(p.read_text())
    data=read(PUBLIC/'model.json')
    results=read(PUBLIC/'scores.json')
    expected=read(ROOT/'.cache/expected.json')
    old=fit('boost',results['selected']['boost'],features(train,normal),train)
    assert data['models']['boost']==export('boost',old)
    old_pred=estimate(old,features(test,normal),test)
    mask=test.prior.notna().to_numpy()
    pred=np.where(mask,estimate(model,with_prior(test,normal),test),old_pred)
    pc=estimate(model,with_prior(cal,normal),cal)
    radii=[]
    for city in CITIES:
        c=(cal.city==city)&cal.prior.notna()
        radii.append(calibration(pc[c],cal[c]))
    q=test.city.map(dict(zip(CITIES,radii))).to_numpy()
    fallback=test.city.map(dict(zip(CITIES,data['radii']['boost']))).to_numpy()
    r=np.ceil(np.sqrt(test.aqi.to_numpy()+10)*np.where(mask,q,fallback)).astype(int)
    lo=np.maximum(0,pred-r)
    hi=np.minimum(500,pred+r)
    y=test.y.to_numpy()
    def stats(b):
        return metrics(y[b],pred[b],lo[b],hi[b])
    results["overall"]["trend"]=stats(slice(None))
    results["monthly"]["trend"]=[stats(test.target.dt.month==m) for m in range(1,12)]
    results["high"]["trend"]=stats(y>200)
    for city in CITIES:
        m=test.city==city
        results["city"][city]["trend"]=stats(m)
        expected[city]["trend"]=np.stack([pred[m],lo[m],hi[m]],axis=1).tolist()
    # Supply the Dec 30 warm-up reading for Jan 1 targets when available.
    data['warmup']={v.city:int(v.prior) for v in test[test.date==pd.Timestamp('2025-12-31')].itertuples() if not pd.isna(v.prior)}
    data['models']['trend']=export('trend',model)
    data['radii']['trend']=radii
    data['version']=2
    data['default']='trend'
    results['default']='trend'
    results['grid']['trend']=GRID
    results['selected']['trend']=selected
    results['validation']['trend']=tests
    results['trendDetails']=dict(fit=int(train.prior.notna().sum()),cal=int(cal.prior.notna().sum()),
        testWithPrior=int(mask.sum()), fallback=int((~mask).sum()),
        baselineOnPairs=round(float(np.mean(abs(old_pred[mask]-y[mask]))),4),trendOnPairs=stats(mask),
        baselineGainPct=round(float(100*(1-np.mean(abs(pred-y))/np.mean(abs(old_pred-y)))),3))
    print(results['overall']['trend'],results['high']['trend'],results['trendDetails'])
    dump(PUBLIC/'model.json',data)
    dump(PUBLIC/'scores.json',results)
    dump(ROOT/'.cache/expected.json',expected)

if __name__=='__main__':
    with threadpool_limits(limits=1):run()
