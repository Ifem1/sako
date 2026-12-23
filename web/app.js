const orders = {
  food: {items:'Rice · 25 kg / Beans · 10 kg / Cooking oil · 5 L', supplier:'Market cooperative'},
  school: {items:'100 exercise books / 50 pencils / 4 boxes of chalk', supplier:'Community stationery shop'}
};

// A deliberately wallet-free teaching model of the deployed protected contract.
// Integer demo credits, not testnet XLM/USDC. This model never signs or reads a ledger.
const target = 100;
const memberWeights = Object.freeze({a: 40, b: 40, you: 20});
export function createProtectedDemo({missedDeadline=false}={}) {
  return {deposits:{a:40,b:40,you:missedDeadline?20:0}, accepted:true, fulfilled:false,
    approved:[], refunded:[], expired:missedDeadline, settled:false};
}
export function protectedDemoTotals(state) {
  const funded=Object.values(state.deposits).reduce((sum,amount)=>sum+amount,0);
  const approval=state.approved.reduce((sum,id)=>sum+state.deposits[id],0);
  const refunded=state.refunded.reduce((sum,id)=>sum+state.deposits[id],0);
  const supplierPaid=state.settled?target:0;
  return {funded,approval,refunded,supplierPaid,held:funded-supplierPaid-refunded};
}
export function stepProtectedDemo(state,action,member='you') {
  const totals=protectedDemoTotals(state);
  const fail=reason=>({state,reason});
  const pass=patch=>({state:{...state,...patch},reason:null});
  if(state.settled) return fail('Already settled; funds cannot move again.');
  if(action==='contribute'){
    if(!state.accepted||state.expired||totals.funded!==80||member!=='you') return fail('Funding is closed.');
    return pass({deposits:{...state.deposits,you:memberWeights.you}});
  }
  if(action==='declare'){
    if(!state.accepted||state.expired||state.fulfilled||totals.funded!==target) return fail('Supplier declaration requires full funding before the cutoff.');
    return pass({fulfilled:true});
  }
  if(action==='approve'){
    if(state.expired||!state.fulfilled||totals.funded!==target) return fail('Approval blocked: the order must be fully funded and the supplier must declare fulfillment before the deadline.');
    if(!Object.hasOwn(state.deposits,member)||!state.deposits[member]||state.approved.includes(member)) return fail('Only an unapproved contributor may approve once.');
    const approved=[...state.approved,member];
    const approval=totals.approval+state.deposits[member];
    return pass({approved,settled:approval>target/2});
  }
  if(action==='refund'){
    if(!state.expired) return fail('Refunds are not yet eligible.');
    if(!Object.hasOwn(state.deposits,member)||!state.deposits[member]||state.refunded.includes(member)) return fail('This contributor has no unclaimed payment.');
    return pass({refunded:[...state.refunded,member]});
  }
  return fail('Unknown action.');
}

export function mountHomepageDemo(doc,host=globalThis) {
  const el=id=>doc.getElementById(id);
  let mode='protected', expired=false, phase='open', timer;
  let protectedState=createProtectedDemo(), earlyAttempt=false, rejection='';
  const show=(id,visible)=>{el(id).hidden=!visible;};
  function showProgress(amount){
    el('raised').textContent=amount;
    const track=el('order').querySelector('.track');
    track.setAttribute('aria-valuenow',amount);
    track.firstElementChild.style.width=amount+'%';
  }
  function render(){
    const order=orders[el('example').value];
    const isProtected=mode==='protected';
    el('items').textContent=order.items;
    el('demoLabel').textContent=(isProtected?'Protected demo · strict majority':'Standard demo')+' · simulated credits';
    el('demoMode').textContent=isProtected?'Try standard mode (immediate payment)':'Back to protected mode (approval required)';
    el('groupLabel').textContent=isProtected?'Group funded':'Group total';
    show('demoAgreement',isProtected);
    show('protectedDemoDetails',isProtected);
    el('scenario').textContent=expired?'Try a successful payment':'Try a separate missed deadline';
    if (!isProtected) {
      const paid=phase==='paid',returned=phase==='returned',funded=paid||phase==='funded';
      showProgress(funded?100:returned?60:80);
      el('order').className=phase;
      el('state').textContent=paid?'Supplier paid':funded?'Target reached':returned?'Refund issued':expired?'Deadline missed':'Collecting';
      el('result').textContent=paid?'100 demo credits paid to '+order.supplier+'.':funded?'Target reached. Releasing the group payment…':returned?'Your 20 demo credits have been returned.':expired?'The order closed at 80. Your 20 credits are available to reclaim.':'20 credits to go. The full 100 will go to '+order.supplier+' immediately.';
      el('action').disabled=phase!=='open';
      el('action').textContent=paid?'✓ Supplier paid':funded?'Settling…':returned?'✓ Refund complete':expired?'Claim your 20 credits':'Contribute the final 20 →';
      return;
    }
    const state=protectedState, totals=protectedDemoTotals(state);
    showProgress(totals.funded);
    el('demoEscrow').textContent=totals.held;
    el('demoSupplierPaid').textContent=totals.supplierPaid;
    el('demoRefunded').textContent=totals.refunded;
    el('demoApproval').textContent=totals.approval+' / 100 · need >50';
    el('order').className=state.settled?'paid':totals.refunded===totals.funded?'returned':'open';
    let title,message,button,done=false;
    if(state.settled){
      title='Supplier paid';
      message=totals.approval+'% approved after fulfillment. All 100 demo credits were released to '+order.supplier+'; escrow is now empty.';
      button='✓ Settlement complete';done=true;
    }else if(state.expired){
      title=totals.refunded===totals.funded?'All refunds claimed':'Deadline missed';
      if(!state.refunded.includes('you')){
        message='Separate sample: the order was fully funded but its fulfillment deadline passed. Claim your own 20 credits; the supplier receives nothing.';
        button='Claim your 20 credits →';
      }else if(!state.refunded.includes('a')){
        message='Your 20 credits are back. The other 80 remain held until the other contributors individually claim.';
        button='As member A, claim 40 credits →';
      }else if(!state.refunded.includes('b')){
        message='Member A claimed their 40. Member B must still claim their own 40; nothing is refunded automatically.';
        button='As member B, claim 40 credits →';
      }else{
        message='Three individual claims returned 100 credits in total. Escrow is empty, and the supplier received 0.';
        button='✓ All refunds claimed';done=true;
      }
    }else if(totals.funded<target){
      title='Collecting';message='Two members have paid 40 credits each. Add your 20 to fill the target. Funds stay held.';
      button='Contribute your 20 credits →';
    }else if(!state.fulfilled){
      title='Fully funded · held';
      message=earlyAttempt?rejection+' All 100 remain held; supplier paid is still 0.':'Target reached. All 100 are held in escrow. Can a contributor approve a payout before fulfillment?';
      button=earlyAttempt?'As supplier, declare fulfillment →':'Try approval before fulfillment →';
    }else if(totals.approval===0){
      title='Awaiting approval';
      message='The supplier declared fulfillment. Buyers must review delivery themselves; this is not independent proof. Now try a 40-credit approval.';
      button='As member A, approve 40 credits →';
    }else{
      title='40% approved · held';
      message='40% is insufficient, so the supplier still receives 0. Your 20-credit approval brings the group to 60%, above half the target.';
      button='Approve your 20 credits →';
    }
    el('state').textContent=title;
    el('result').textContent=message;
    el('action').textContent=button;
    el('action').disabled=done;
  }
  function reset(scenario=false){
    host.clearTimeout(timer);
    expired=scenario;phase='open';
    protectedState=createProtectedDemo({missedDeadline:scenario});earlyAttempt=false;rejection='';
    render();
  }
  el('reset').onclick=()=>reset(expired);
  el('example').onchange=()=>reset(expired);
  el('scenario').onclick=()=>reset(!expired);
  el('demoMode').onclick=()=>{mode=mode==='protected'?'standard':'protected';reset();};
  el('action').onclick=()=>{
    if(mode==='standard'){
      if(phase!=='open')return;
      if(expired){phase='returned';render();return;}
      phase='funded';render();
      timer=host.setTimeout(()=>{phase='paid';render();},host.matchMedia?.('(prefers-reduced-motion: reduce)').matches?0:550);
      return;
    }
    const state=protectedState, totals=protectedDemoTotals(state);
    if(state.settled||totals.refunded===totals.funded)return;
    let next;
    if(state.expired){
      const member=['you','a','b'].find(id=>!state.refunded.includes(id));
      next=stepProtectedDemo(state,'refund',member);
    }else if(totals.funded<target)next=stepProtectedDemo(state,'contribute');
    else if(!state.fulfilled&&!earlyAttempt){
      next=stepProtectedDemo(state,'approve','a');earlyAttempt=true;rejection=next.reason;
    }else if(!state.fulfilled)next=stepProtectedDemo(state,'declare');
    else next=stepProtectedDemo(state,'approve',totals.approval===0?'a':'you');
    protectedState=next.state;
    render();
  };
  render();
  return ()=>host.clearTimeout(timer);
}

if(typeof document!=='undefined'&&document.getElementById('order'))mountHomepageDemo(document,window);
