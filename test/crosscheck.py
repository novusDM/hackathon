"""Independent check of the engine's statistics against SciPy. Run: python test/crosscheck.py"""
import pandas as pd, numpy as np
from scipy import stats
d = pd.read_excel('public/sample/hackathon_raw_test_data.xlsx', sheet_name='Daily_Data')
for t, ctrl, var in [('EXP-001', 'Control', 'Variant B'), ('EXP-002', 'Control', 'Variant B'), ('EXP-002', 'Control', 'Variant C'), ('EXP-003', 'Control', 'Variant B')]:
    g = d[d.test_id == t]; a = g[g.variant == ctrl]; b = g[g.variant == var]
    xa, na, xb, nb = a.conversions.sum(), a.visitors.sum(), b.conversions.sum(), b.visitors.sum()
    pp = (xa + xb) / (na + nb); z = (xb / nb - xa / na) / np.sqrt(pp * (1 - pp) * (1 / na + 1 / nb))
    da = a.groupby('date')[['revenue_usd', 'visitors']].sum(); db = b.groupby('date')[['revenue_usd', 'visitors']].sum()
    print(t, var, 'lift', xb / nb / (xa / na) - 1, 'z', z, 'p', 2 * stats.norm.sf(abs(z)), 'rpv paired p', stats.ttest_rel(db.revenue_usd / db.visitors, da.revenue_usd / da.visitors).pvalue)
