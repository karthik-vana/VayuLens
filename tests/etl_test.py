import unittest
import pandas as pd
from ml.data import load, pairs
from ml.train import climate,features

from ml.trend import history,with_prior
from ml.risk import extra

class DatasetTests(unittest.TestCase):
    def test_no_cross_city_or_gaps(self):
        sample=pd.DataFrame({"city":["A","A","A","B"],"date":pd.to_datetime(["2024-01-01","2024-01-02","2024-01-04","2024-01-03"]),"aqi":[5,10,30,40]})
        p=pairs(sample)
        self.assertEqual(p.y.tolist(),[10])
    def test_data_contract(self):
        d,a=load()
        self.assertEqual(a["pairs"],81870)
        self.assertTrue(((d.target-d.date).dt.days==1).all())
        train=d[d.target.dt.year<2025];test=d[d.target.dt.year==2026].copy()
        normal=climate(train)
        self.assertFalse(pd.isna(normal).any())
        x=features(test,normal)
        test["y"]=0
        self.assertTrue((features(test,normal)==x).all())

    def test_trend_uses_only_consecutive_past_readings(self):
        d,_=load()
        rows=history(d)
        train=rows[rows.target.dt.year<2025]
        normal=climate(train)
        t=rows[rows.target.dt.year==2026].copy()
        self.assertEqual(t.prior.isna().sum(),78)
        self.assertEqual(t[(t.city=='Visakhapatnam')&(t.date=='2026-11-21')].prior.item(),38)
        features_before=with_prior(t,normal)
        extended=extra(t,normal)
        t['y']=500
        self.assertTrue((features_before==with_prior(t,normal)).all())
        self.assertTrue((extended==extra(t,normal)).all())
