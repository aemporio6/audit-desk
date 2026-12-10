#!/usr/bin/env python3
"""Golden test data for Audit Desk.

Makes FAKE eBay Transaction report, eBay Orders report and AliExpress orders export
(same layout as the real files) for a made-up seller, Aug-Oct 2026, and writes the
right answers (worked out here, from how the data was built - not by the tool) to
expected.json. The tool must reproduce every answer to the penny.

Run:  python3 test/golden/gen.py     (writes test/golden/data/*)
No real names, orders or money are used. Same seed = same files every time.
"""
import csv, json, random, os, io
from datetime import date, timedelta

R = random.Random(20261210)
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'data'); os.makedirs(OUT, exist_ok=True)
FMT = json.load(open(os.path.join(HERE, 'formats.json')))
SELLER = 'golden-test-seller'
P = lambda x: int(round(x * 100))          # pounds -> pence
S = lambda c: f"{c / 100:.2f}"            # pence -> text
FIRST = ['Alex', 'Sam', 'Jo', 'Chris', 'Robin', 'Taylor', 'Morgan', 'Casey', 'Jamie', 'Drew', 'Avery', 'Riley', 'Quinn', 'Parker', 'Rowan']
LAST = ['Testwell', 'Sampleton', 'Fakeby', 'Mockford', 'Dummer', 'Probert', 'Checkley', 'Goldwin', 'Trialson', 'Verity']
ITEMS = ['Test Widget Blue', 'Sample Gadget Holder', 'Mock Kitchen Clip 4 Pack', 'Demo Phone Stand', 'Trial Garden Ties 20pcs', 'Fake Cable Organiser', 'Golden Hook Set']
MONTHS = [('2026-08', 18), ('2026-09', 30), ('2026-10', 22)]
END = date(2026, 10, 31)

orders, lines, ae = [], [], []          # lines: dict(date, type, order, net, gross, fees..., desc, kind)
seq = [15000]

def oid():
    seq[0] += R.randint(3, 40)
    return f"{R.randint(10, 27):02d}-{seq[0]:05d}-{R.randint(10000, 99999)}"

def mdays(m):
    y, mo = map(int, m.split('-')); d0 = date(y, mo, 1)
    d1 = (date(y, mo + 1, 1) if mo < 12 else date(y + 1, 1, 1)) - timedelta(days=1)
    return d0, d1

def L(d, typ, o=None, net=0, gross=None, fixed=0, var=0, reg=0, desc='', kind='', qty=None, sub=None):
    lines.append(dict(d=d, typ=typ, o=o, net=net, gross=net if gross is None else gross, fixed=fixed, var=var, reg=reg, desc=desc, kind=kind, qty=qty, sub=sub, pay=None))

for m, n in MONTHS:
    d0, d1 = mdays(m)
    for i in range(n):
        d = d0 + timedelta(days=R.randint(0, (d1 - d0).days))
        qty = 1 if R.random() < 0.85 else R.randint(2, 3)
        price = P(R.choice([3.99, 4.49, 5.99, 6.89, 7.49, 8.28, 9.99, 11.49, 12.99, 14.99, 17.99]))
        sub = price * qty; post = 0 if R.random() < 0.8 else 150; gross = sub + post
        fixed = -(36 if gross > 1000 else 30); var = -int(round(gross * 0.128)); reg = -int(round(gross * 0.0035))
        net = gross + fixed + var + reg
        name = f"{R.choice(FIRST)} {R.choice(LAST)}"; pc = f"TS{R.randint(1, 29)} {R.randint(1, 9)}{R.choice('ABDEFGHJLNPQRSTUWXYZ')}{R.choice('ABDEFGHJLNPQRSTUWXYZ')}"
        o = dict(id=oid(), d=d, qty=qty, sub=sub, post=post, gross=gross, net=net, name=name, user=name.lower().replace(' ', '_') + str(R.randint(1, 99)), pc=pc, title=R.choice(ITEMS), cost=None, aeref=0)
        orders.append(o)
        L(d, 'Order', o['id'], net, gross, fixed, var, reg, kind='sale', qty=qty, sub=sub)
        # cost: 90% bought on AliExpress
        if R.random() < 0.9:
            o['cost'] = int(round(gross * R.uniform(0.35, 0.55)))
            ae.append(dict(id=str(3070000000000000 + R.randint(0, 999999999999)), d=d + timedelta(days=R.randint(0, 2)), cost=o['cost'], name=name, pc=pc, title=o['title'], refund=0))
        # refunds (full), sometimes in the next month
        if R.random() < 0.12:
            rd = d + timedelta(days=R.randint(3, 15))
            if rd <= END:
                cr_var, cr_reg = -var, -reg
                L(rd, 'Refund', o['id'], -gross + cr_var + cr_reg, -gross, 0, cr_var, cr_reg, kind='refund')
                o['refunded'] = rd
                if o['cost'] is not None and R.random() < 0.5:
                    ae[-1]['refund'] = o['cost']; o['aeref'] = o['cost']
        elif R.random() < 0.05:
            cd = d + timedelta(days=R.randint(5, 20))
            if cd <= END:
                amt = int(round(gross * 0.5)); cr = int(round(-var * 0.5))
                L(cd, 'Claim', o['id'], -amt + cr, -amt, 0, cr, 0, kind='claim')
        # promoted listing fee on 30% of orders, credit back when refunded
        if R.random() < 0.3:
            a = int(round(gross * 0.06)) or 1
            L(d, 'Other fee', o['id'], -a, desc='Promoted Listings - General fee ', kind='ads')
            if o.get('refunded'):
                L(o['refunded'], 'Other fee', o['id'], a, desc='Promoted Listings - General fee credit', kind='adscr')
        # postage label on 10% of orders
        if R.random() < 0.1:
            L(d, 'Postage label', o['id'], -R.choice([285, 294, 306, 320]), desc='Evri', kind='post')
    for k in range(5):
        L(d0 + timedelta(days=R.randint(0, 25)), 'Other fee', None, -36, desc='Insertion fee ', kind='ins')
    if m == '2026-10':
        L(date(2026, 10, 17), 'Other fee', None, -1567, desc='Shop (Basic): Subscription fee 17 - 31 Oct', kind='sub')

# one AliExpress order that belongs to no eBay order
ae.append(dict(id='3079999999990001', d=date(2026, 9, 12), cost=399, name='Nobody Matches', pc='ZZ9 9ZZ', title='Stray Purchase', refund=0))

# holds: one placed and released (Sep -> Oct), one still held at the end
sep = [o for o in orders if o['d'].strftime('%Y-%m') == '2026-09' and not o.get('refunded')][3]
octo = [o for o in orders if o['d'].strftime('%Y-%m') == '2026-10' and not o.get('refunded') and o['d'].day < 25][2]
L(sep['d'] + timedelta(days=2), 'Hold', sep['id'], -sep['net'], desc='Hold placed', kind='hold')
L(date(2026, 10, 3), 'Hold', sep['id'], sep['net'], desc='Hold released', kind='hold')
L(octo['d'] + timedelta(days=1), 'Hold', octo['id'], -octo['net'], desc='Hold placed', kind='hold')

# payouts every Friday for lines dated before it; the last few days stay unpaid
lines.sort(key=lambda l: (l['d'], l['typ'] != 'Order'))
pays = []; fr = date(2026, 8, 7); pid = 7700000000
while fr <= date(2026, 10, 30):
    pid += R.randint(1000, 9999); due = [l for l in lines if l['pay'] is None and l['d'] < fr and l['typ'] != 'Payout']
    tot = sum(l['net'] for l in due)
    if due and tot > 0:
        for l in due: l['pay'] = str(pid)
        pays.append(dict(d=fr, id=str(pid), amt=tot))
    fr += timedelta(days=7)
for p in pays:
    lines.append(dict(d=p['d'], typ='Payout', o=None, net=-p['amt'], gross=-p['amt'], fixed=0, var=0, reg=0, desc='Scheduled payout. Usually arrive in 1-3 working days.', kind='payout', qty=None, sub=None, pay=p['id']))

# ---------- write the eBay Transaction report ----------
oby = {o['id']: o for o in orders}
H = FMT['txn_head']; buf = io.StringIO(); w = csv.writer(buf, lineterminator='\n')
for r in FMT['txn_pre']: w.writerow(r)
w.writerow(['Seller', SELLER]); w.writerow(['Start date', '01/08/2026 00:00:00 am BST']); w.writerow(['End date', '31/10/2026 23:59:59 pm GMT'])
w.writerow(H)
for l in sorted(lines, key=lambda l: l['d'], reverse=True):
    o = oby.get(l['o']); row = {k: '--' for k in H}
    row.update({'Transaction creation date': f"{l['d'].day} {l['d'].strftime('%b %Y')}", 'Type': l['typ'], 'Net amount': S(l['net']), 'Payout currency': 'GBP', 'Payout ID': l['pay'] or '--', 'Seller specified VAT rate': '0%', 'Gross transaction amount': S(l['gross']), 'Transaction currency': 'GBP', 'Description': l['desc'] or '--'})
    if l['pay']: row.update({'Payout method': 'TEST BANK *0000', 'Payout status': 'Funds sent'})
    if o:
        row.update({'Order number': o['id'], 'Legacy order ID': o['id'], 'Buyer username': o['user'], 'Buyer name': o['name'], 'Post to city': 'Testtown', 'Post to province/region/state': 'Testshire', 'Post to postcode': o['pc'].lower().replace(' ', ''), 'Post to country': 'GB'})
    if l['typ'] == 'Order':
        row.update({'Item ID': '250000000001', 'Transaction ID': '1000' + o['id'].replace('-', '')[-10:], 'Item title': o['title'], 'Quantity': str(o['qty']), 'Item subtotal': S(o['sub']), 'Postage and packaging': S(o['post'])})
    if l['typ'] in ('Order', 'Refund', 'Claim'):
        row.update({'Final value fee – fixed': S(l['fixed']), 'Final value fee – variable': S(l['var']), 'Regulatory operating fee': S(l['reg'])})
    w.writerow([row[k] for k in H])
open(os.path.join(OUT, 'Transaction report Aug-Oct 2026.csv'), 'w', encoding='utf-8-sig').write(buf.getvalue())

# ---------- write the eBay Orders report ----------
OH = FMT['orders_head']; buf = io.StringIO(); w = csv.writer(buf, lineterminator='\n')
w.writerow([''] * 40); w.writerow(OH)
for i, o in enumerate(sorted(orders, key=lambda o: o['d'], reverse=True)):
    row = {k: '' for k in OH}; ds = o['d'].strftime('%d-%b-%y')
    row.update({'Sales record number': str(1000 + i), 'Order number': o['id'], 'Buyer username': o['user'], 'Buyer name': o['name'], 'Buyer postcode': o['pc'].lower().replace(' ', ''), 'Buyer country': 'United Kingdom', 'Post to name': o['name'], 'Post to postcode': o['pc'].lower().replace(' ', ''), 'Post to country': 'United Kingdom', 'Item number': '250000000001', 'Item title': o['title'], 'Sold via Promoted listings': 'No', 'Quantity': str(o['qty']), 'Sold for': '£' + S(o['sub'] // o['qty']), 'Postage and packaging': '£' + S(o['post']), 'Total price': '£' + S(o['gross']), 'eBay collected tax and fees included in total': 'No', 'Sale date': ds, 'Paid on date': ds, 'Transaction ID': '1000' + o['id'].replace('-', '')[-10:]})
    w.writerow([row[k] for k in OH])
w.writerow([]); w.writerow([str(len(orders)), 'record(s) downloaded', '']); w.writerow([f'Seller ID : {SELLER}'])
open(os.path.join(OUT, 'Orders report Aug-Oct 2026.csv'), 'w', encoding='utf-8-sig').write(buf.getvalue())

# ---------- write the AliExpress export ----------
from openpyxl import Workbook
wb = Workbook(); ws = wb.active
AH = ['Buyer account', 'Order Id', 'Order date', 'Order status', 'Refund / dispute status', 'Store name', 'Currency', 'Total price', 'Item title', 'Item price', 'Item quantity', 'Item attributes', 'Item image url', 'Item product link', 'Buyer full name', 'Buyer phone', 'Buyer address line 1', 'Buyer address line 2', 'Buyer city', 'Buyer county', 'Buyer postcode', 'Buyer country', 'Paid on', 'Shipment completed on', 'Order completed on', 'Payment method', 'Tracking number', 'Courier', 'Delivery status', 'Delivery date', 'Last tracking event', 'Proof of delivery photo', 'Notes']
ws.append(AH)
for a in sorted(ae, key=lambda a: a['d'], reverse=True):
    r = {k: None for k in AH}
    r.update({'Buyer account': 'golden-buyer', 'Order Id': a['id'], 'Order date': a['d'].isoformat(), 'Order status': 'Completed', 'Refund / dispute status': (f"Refund completed £{S(a['refund'])} | Refund completed £{S(a['refund'])}" if a['refund'] else None), 'Store name': 'Test Store', 'Currency': 'GBP', 'Total price': a['cost'] / 100, 'Item title': a['title'], 'Item price': a['cost'] / 100, 'Item quantity': 1, 'Buyer full name': a['name'], 'Buyer address line 1': '1 Test Road', 'Buyer city': 'Testtown', 'Buyer postcode': a['pc'], 'Buyer country': 'United Kingdom', 'Paid on': a['d'].isoformat()})
    ws.append([r[k] for k in AH])
wb.save(os.path.join(OUT, 'AliExpress orders export.xlsx'))

# ---------- right answers (from how the data was built) ----------
def mon(d): return d.strftime('%Y-%m')
exp = {}
for m, _ in MONTHS:
    Lm = [l for l in lines if mon(l['d']) == m]; k = lambda kind: sum(l['net'] for l in Lm if l['kind'] == kind)
    sold = [o for o in orders if mon(o['d']) == m]
    e = dict(orders=len(sold), units=sum(o['qty'] for o in sold), gross=sum(o['gross'] for o in sold),
             refunds=sum(l['gross'] for l in Lm if l['kind'] == 'refund'), claims=sum(l['gross'] for l in Lm if l['kind'] == 'claim'),
             fo=sum(l['fixed'] + l['var'] + l['reg'] for l in Lm if l['kind'] == 'sale'),
             cr=sum(l['fixed'] + l['var'] + l['reg'] for l in Lm if l['kind'] in ('refund', 'claim')),
             ads=k('ads') + k('adscr'), ins=k('ins'), sub=k('sub'), po=k('post'),
             net=sum(l['net'] for l in Lm if l['kind'] not in ('payout', 'hold')),
             cogs=-sum(o['cost'] for o in sold if o['cost'] is not None), aeRef=sum(o['aeref'] for o in sold),
             noCost=sorted(o['id'] for o in sold if o['cost'] is None and not o.get('refunded')),
             payouts=-sum(l['net'] for l in Lm if l['kind'] == 'payout'), holds=k('hold'))
    e['profit'] = e['net'] + e['cogs'] + e['aeRef']
    exp[m] = e
# sale-month view: each order with its own sale/refund/claim money in the month it was sold; ads, labels and shop fees stay in their own month
sv = {m: 0 for m, _ in MONTHS}
for l in lines:
    if l['kind'] in ('ins', 'sub', 'ads', 'adscr', 'post'): sv[mon(l['d'])] += l['net']
for o in orders:
    own = sum(l['net'] for l in lines if l['o'] == o['id'] and l['kind'] in ('sale', 'refund', 'claim'))
    sv[mon(o['d'])] += own - (o['cost'] or 0) + o['aeref']
for m in sv: exp[m]['saleProfit'] = sv[m]
tot = {key: sum(exp[m][key] for m in exp) for key in ('orders', 'units', 'gross', 'refunds', 'claims', 'fo', 'cr', 'ads', 'ins', 'sub', 'po', 'net', 'cogs', 'aeRef', 'profit', 'saleProfit')}
held = [o['id'] for o in [octo]]
out = dict(seller=SELLER, months=exp, total=tot, stillHeld={octo['id']: -octo['net']}, unmatchedAE=['3079999999990001'],
           noCostAll=sorted(sum((exp[m]['noCost'] for m in exp), [])), files=sorted(os.listdir(OUT)))
json.dump(out, open(os.path.join(HERE, 'expected.json'), 'w'), indent=1)
print(json.dumps(tot), len(orders), 'orders', len(lines), 'lines', len(ae), 'AliExpress')
