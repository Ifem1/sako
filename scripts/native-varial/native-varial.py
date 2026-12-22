"""Genuine browser-extension QA; run only on a permitted extension-enabled CI runner.
Uses three distinct disposable Testnet wallets. No secret or browser profile artifact.
Only approved Sako production origin, and only Stellar Testnet, is eligible for signatures.
"""
import os, sys, time, hashlib, hmac, binascii, base64, secrets, json, tempfile, pathlib, re, urllib.request, urllib.error, urllib.parse, decimal
from mnemonic import Mnemonic
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from playwright.sync_api import sync_playwright
D=decimal.Decimal
BASE='https://sako-group-orders.vercel.app'
HORIZON='https://horizon-testnet.stellar.org'
EXT='chrome-extension://bcacfldlkkdogcmkkibnjlakofdplcbk'
EXTDIR=pathlib.Path(sys.argv[1]).resolve()
OUT=pathlib.Path(sys.argv[2]); OUT.mkdir(parents=True,exist_ok=True)
E={"network":"Stellar Testnet","origin":BASE,"extension":"Varial 5.54.0","commit":os.environ.get('GITHUB_SHA'),"checks":[],"receipts":[]}
stage='start'
def record(s,**kw):
    E["checks"].append({"check":s,**kw}); print(s,flush=True)
    (OUT/'evidence.json').write_text(json.dumps(E,indent=2)+'\n')
def require(v,s):
    if not v: raise RuntimeError(s)
def public_address(phrase,index=0):
    key=hmac.digest(b'ed25519 seed',Mnemonic.to_seed(phrase),'sha512')
    for n in (44,148,index):
        key=hmac.digest(key[32:],b'\x00'+key[:32]+(n|0x80000000).to_bytes(4,'big'),'sha512')
    raw=b'0'+Ed25519PrivateKey.from_private_bytes(key[:32]).public_key().public_bytes_raw()
    return base64.b32encode(raw+binascii.crc_hqx(raw,0).to_bytes(2,'little')).decode()
def jget(url):
    with urllib.request.urlopen(url,timeout=20) as r:return json.load(r)
def account(addr):
    return jget(HORIZON+'/accounts/'+addr)
def xlm(addr):
    return D(next(b['balance'] for b in account(addr)['balances'] if b['asset_type']=='native'))
def fund(addr):
    try: jget('https://friendbot.stellar.org/?addr='+addr)
    except Exception: pass
    for _ in range(12):
        try:
            if xlm(addr)>D(5):return str(xlm(addr))
        except Exception:pass
        time.sleep(4)
    raise RuntimeError('Friendbot did not fund disposable Testnet account')
def extension_page(ctx,route):
    p=ctx.new_page();p.goto(EXT+'/index.html#'+route);return p
def select_net(p,network):
    p.goto(EXT+'/index.html#/manage-network/network-settings')
    pick=p.get_by_test_id('network-settings-select')
    pick.wait_for(timeout=20000)
    choices=pick.locator('option').all_text_contents()
    label=next(t for t in choices if t.lower()==network.lower())
    pick.select_option(label=label)
    time.sleep(1.0)
    require(pick.locator('option:checked').inner_text().lower()==network.lower(),'Network selection not applied')
def thumb(addr):return addr[:6]+'…'+addr[-4:]
def open_popup(ctx,route,app,timeout=35):
    end=time.monotonic()+timeout
    while time.monotonic()<end:
        for q in ctx.pages:
            if q.url.startswith(EXT) and route in q.url:return q
        if route=='/grant-access' and app.locator('#protectedConnect').inner_text().startswith('Connected'):return None
        time.sleep(.25)
    raise RuntimeError('Expected genuine wallet popup not displayed')
def fresh_context(pw,role,root):
    global stage
    stage=role+': extension startup'
    ctx=pw.chromium.launch_persistent_context(str(root/role),channel='chromium',headless=True,
        args=['--disable-extensions-except='+str(EXTDIR),'--load-extension='+str(EXTDIR)],
        timeout=30000,viewport={'width':1350,'height':900})
    if not ctx.service_workers:
        ctx.wait_for_event('serviceworker',timeout=20000)
    require(any(w.url==EXT+'/background.min.js' for w in ctx.service_workers),'Official extension service worker missing')
    record(role+': authentic service worker alive',version='5.54.0')
    stage=role+': onboarding'
    p=extension_page(ctx,'/welcome')
    stage=role+': click Import wallet'
    p.get_by_role('button',name='Import wallet',exact=True).click(timeout=20000)
    phrase=Mnemonic('english').generate(strength=128); addr=public_address(phrase)
    pwd=secrets.token_urlsafe(22)
    # Never print raw exceptions or launch tracing while handling onboarding secrets.
    stage=role+': enter disposable wallet password'
    p.get_by_test_id('account-creator-password-input').fill(pwd)
    p.get_by_test_id('account-creator-confirm-password-input').fill(pwd)
    stage=role+': accept standard Testnet wallet onboarding'
    # The official custom checkbox is visually decorated; keyboard interaction is supported.
    terms=p.locator('#termsOfUse-input')
    terms.focus(timeout=12000)
    terms.press('Space',timeout=12000)
    require(terms.is_checked(),'Native wallet terms checkbox not selected')
    stage=role+': confirm onboarding password'
    p.get_by_test_id('account-creator-submit').click()
    stage=role+': import disposable mnemonic into native UI'
    for i,word in enumerate(phrase.split(),1):p.locator('#MnemonicPhrase-'+str(i)).fill(word)
    phrase=None
    stage=role+': submit native wallet import'
    p.get_by_role('button',name='Import',exact=True).click(timeout=20000)
    stage=role+': wait for wallet import confirmation'
    try:
        p.get_by_text('You’re all set!',exact=True).wait_for(timeout=30000)
    except Exception:
        # Route pathname only; never log URL parameters, rendered text, DOM values or private inputs.
        E['lastOnboardingRoute']=p.url.partition('#')[2].split('?',1)[0]
        E['invalidMnemonicMessage']=p.get_by_text('Invalid mnemonic phrase',exact=True).count()>0
        raise
    record(role+': disposable native wallet created',address=addr)
    app=ctx.new_page();app.goto(BASE+'/protected',wait_until='domcontentloaded')
    if role=='organizer':
        stage='default network mismatch'
        app.locator('#protectedConnect').click()
        app.wait_for_function("()=>document.querySelector('#protectedStatus').innerText.includes('Switch your wallet to Stellar Testnet before connecting')")
        record('Wrong network connection rejected without signing')
    stage=role+': select Testnet'
    select_net(p,'Test Net')
    p.close()
    record(role+': configured official Test Net',address=addr)
    return ctx, app, addr, pwd
def connect(role,ctx,app,addr):
    global stage
    stage=role+': native Sako connection'
    app.locator('#protectedConnect').click(timeout=20000)
    q=open_popup(ctx,'/grant-access',app)
    if q:
        q.get_by_test_id('grant-access-view').get_by_text(re.compile(r'Test\s*Net',re.I)).wait_for(timeout=18000)
        q.get_by_test_id('grant-access-view').wait_for()
        require('sako-group-orders.vercel.app' in q.locator('body').inner_text(),'Unexpected connection origin')
        q.get_by_test_id('grant-access-connect-button').wait_for(timeout=15000)
        q.screenshot(path=str(OUT/(role+'-connection.png')))
        q.get_by_test_id('grant-access-connect-button').click()
    app.wait_for_function("(addr)=>document.querySelector('#protectedConnect').innerText.includes(addr)",arg=thumb(addr),timeout=30000)
    record(role+': Sako connected to verified address',address=addr)
def tx(role,ctx,app,addr,pwd,label,button,reject=False):
    global stage
    stage=role+': '+label
    old=app.locator('#protectedReceipt').get_attribute('href') or ''
    before=account(addr)['sequence']
    button.click(timeout=20000)
    stage=role+': '+label+' waiting for genuine sign popup'
    q=open_popup(ctx,'/sign-transaction',app)
    require(q is not None,'Native transaction approval window missing')
    # Route and domain are established independently, UI must show exact target.
    stage=role+': '+label+' genuine sign popup loaded'
    q.get_by_role('dialog',name='Confirm Transaction').wait_for(timeout=20000)
    text=q.locator('body').inner_text()
    require('sako-group-orders.vercel.app' in text,'Unexpected signing origin')
    # Never override a security warning.
    if reject:
        stage=role+': '+label+' declining actual wallet signature'
        q.get_by_role('button',name='Cancel',exact=True).click(timeout=15000)
        app.wait_for_function("()=>/declined|no transaction was sent/i.test(document.querySelector('#protectedStatus').innerText)",timeout=25000)
        require(account(addr)['sequence']==before,'Rejected signature consumed an unexpected sequence')
        record(role+': genuine signing cancellation, no ledger transaction',address=addr)
        return None
    stage=role+': '+label+' reviewing known native confirmation button'
    q.get_by_test_id('sign-transaction-sign').wait_for(timeout=20000)
    q.screenshot(path=str(OUT/(label+'-review.png')))
    stage=role+': '+label+' approving actual wallet transaction'
    q.get_by_test_id('sign-transaction-sign').click()
    # Some extension configurations require native wallet password verification.
    try:
        pwbox=q.locator('input[type=password]:visible').first
        pwbox.wait_for(timeout=3500)
        pwbox.fill(pwd)
        q.get_by_test_id('enter-password-submit').click(timeout=10000)
    except Exception:pass
    stage=role+': '+label+' awaiting genuine Testnet receipt'
    app.wait_for_function(r"(prev)=>{const e=document.querySelector('#protectedReceipt');return !e.closest('[hidden]') && !!e.href && e.href!==prev && /\/tx\/[a-f0-9]{64}$/.test(e.href)}",arg=old,timeout=65000)
    url=app.locator('#protectedReceipt').get_attribute('href')
    h=url.split('/')[-1]; require(re.fullmatch('[a-f0-9]{64}',h),'Invalid transaction hash')
    result=None
    for _ in range(10):
        try: result=jget(HORIZON+'/transactions/'+h);break
        except Exception: time.sleep(2)
    require(result and result['successful'] and result['source_account']==addr,'Independent Testnet receipt reconciliation failed')
    rec={'label':label,'role':role,'address':addr,'hash':h,'ledger':result['ledger'],'fee':result['fee_charged'],'explorer':url,'sequence':result['source_account_sequence']}
    E['receipts'].append(rec);record(role+': '+label+' confirmed by Horizon',hash=h,ledger=result['ledger'])
    return rec
def main():
 global stage
 with tempfile.TemporaryDirectory(prefix='disposable-varial-') as root, sync_playwright() as pw:
    roles={}
    for role in ('organizer','supplier','member'):
        roles[role]=fresh_context(pw,role,pathlib.Path(root))
    # Keep the original native browser sessions and keys alive; expose only public addresses.
    addresses={r:data[2] for r,data in roles.items()}
    funding_file=OUT/'funding-addresses.json'
    funding_file.write_text(json.dumps({'network':'Stellar Testnet','minimumSpendableXlm':6,'addresses':addresses,'warning':'Disposable native accounts only. Test XLM, never real funds. The runner will expire.'},indent=2)+'\n')
    stage='waiting for free Testnet funding across three native wallets'
    for role,addr in addresses.items():
        try:jget('https://friendbot.stellar.org/?addr='+addr)
        except Exception:pass
    funding_deadline=time.monotonic()+240
    while time.monotonic()<funding_deadline:
        funded={}
        for role,addr in addresses.items():
            try:
                bal=xlm(addr)
                if bal>D(5):funded[role]=str(bal)
            except Exception:pass
        if len(funded)==3:break
        time.sleep(5)
    require(len(funded)==3,'All three disposable accounts were not funded by the 4-minute deadline')
    for role,addr in addresses.items():
        record(role+': Testnet funding independently confirmed',address=addr,balance=funded[role])
        connect(role,*roles[role][:3])
    o,op,oa,ow=roles['organizer']; s,sp,sa,sw=roles['supplier']; m,mp,ma,mw=roles['member']
    stage='organizer: disconnect/reconnect'
    op.locator('#protectedDisconnect').click()
    op.wait_for_function("()=>document.querySelector('#protectedConnect').innerText.includes('Connect testnet wallet')")
    record('Sako disconnect succeeded')
    op.reload(wait_until='domcontentloaded');connect('organizer',o,op,oa)
    record('Connection restored across page reload')
    stage='organizer: fixed order form'
    form=op.locator('#createProtected')
    form.wait_for(state='visible',timeout=20000)
    form.locator('[name=title]').fill('Native extension testnet group order')
    form.locator('[name=items]').fill('Disposable QA only · 1 shared order')
    form.locator('[name=supplier]').fill(sa)
    form.locator('[name=target]').fill('1')
    form.locator('[name=fundingMinutes]').fill('30')
    form.locator('[name=fulfillmentMinutes]').fill('30')
    form.locator('button[type=submit]').click()
    op.locator('#reviewProtected').wait_for(state='visible',timeout=20000)
    record('Native organizer fixed order reviewed in production')
    tx('organizer',o,op,oa,ow,'create-reject',op.locator('#signCreateProtected'),reject=True)
    tx('organizer',o,op,oa,ow,'create-order',op.locator('#signCreateProtected'))
    link=op.url;E['orderLink']=link
    fragment=json.loads(urllib.parse.unquote(urllib.parse.urlparse(link).fragment.split('=',1)[1]));E['orderId']=fragment['id']
    for role,c,p,addr in [('supplier',s,sp,sa),('member',m,mp,ma)]:
        p.goto(link,wait_until='domcontentloaded');connect(role,c,p,addr)
    tx('supplier',s,sp,sa,sw,'supplier-accept',sp.locator('#supplierAccept'))
    for role,c,p,addr,pwd,amount in [('organizer',o,op,oa,ow,'0.4'),('member',m,mp,ma,mw,'0.6')]:
        p.locator('#refreshProtected').click();p.locator('#contributeProtected input').fill(amount)
        tx(role,c,p,addr,pwd,role+'-contribute',p.locator('#contributeProtected button'))
    stage='full funding held'
    sp.locator('#refreshProtected').click()
    sp.wait_for_function("()=>document.querySelector('#v2Stage').innerText.includes('Fully funded · funds held')")
    record('Fully funded status shows funds held')
    sp.screenshot(path=str(OUT/'held.png'))
    sp.locator('#supplierFulfill input').fill('Native extension QA, non-commercial')
    tx('supplier',s,sp,sa,sw,'supplier-fulfillment',sp.locator('#supplierFulfill button'))
    before=xlm(sa);E['supplierBalanceBeforeApproval']=str(before)
    for role,c,p,addr,pwd in [('organizer',o,op,oa,ow),('member',m,mp,ma,mw)]:
        p.locator('#refreshProtected').click();p.locator('#approvalAck').check()
        tx(role,c,p,addr,pwd,role+'-approval',p.locator('#approveProtected'))
        if role=='organizer':
            require(xlm(sa)==before,'Minority approval unexpectedly paid supplier')
            record('40% approval failed to release funds, supplier balance unchanged')
    after=xlm(sa);require(after-before==D('1'),'Supplier XLM payout not exactly 1 XLM')
    E['supplierBalanceAfterApproval']=str(after)
    sp.locator('#refreshProtected').click();sp.wait_for_function("()=>document.querySelector('#v2Stage').innerText.includes('Paid to supplier')")
    sp.screenshot(path=str(OUT/'settled.png'))
    record('Genuine native Varial protected settlement: exact 1 XLM supplier increase')
    E['settlementPassed']=True
    record('Native settlement lifecycle finished')
    for ctx,_,_,_ in roles.values():ctx.close()
try:main()
except BaseException as exc:
    # Do not publish exception text, which could disclose input values or browser details.
    E['blocked']={'stage':stage,'exceptionType':type(exc).__name__}
    record('Stopped: '+stage,exceptionType=type(exc).__name__)
    sys.exit(1)
