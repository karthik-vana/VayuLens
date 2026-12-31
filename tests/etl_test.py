import unittest
import pandas as pd
from ml.data import load, pairs
from ml.train import climate,features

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
