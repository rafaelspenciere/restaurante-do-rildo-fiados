const SUPABASE_URL="https://oflnivsghqzbfmbpbtxq.supabase.co";
const SUPABASE_ANON_KEY="sb_publishable_TJdeMRIQbmyIJTg8jKydzw_8PfEksJQ";
const sb=window.supabase.createClient(SUPABASE_URL,SUPABASE_ANON_KEY);
const $=s=>document.querySelector(s);
const money=v=>(Number(v)||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let clients=[],purchases=[],payments=[],legacy=[],companies=[],consumptions=[],companyMembers=[],companyPayments=[],paymentRequests=[];
let refreshTimer=null,isLoading=false;
function toast(t){$('#toast').textContent=t;$('#toast').classList.add('show');setTimeout(()=>$('#toast').classList.remove('show'),2800)}
async function isAdmin(user){if(!user?.id)throw new Error('Não foi possível identificar a conta autenticada.');const {data,error}=await sb.from('admin_users').select('user_id').eq('user_id',user.id).maybeSingle();if(error)throw new Error('Não foi possível verificar a permissão de administrador: '+error.message);return !!data}
async function boot(){try{const hash=new URLSearchParams(location.hash.slice(1));if(hash.get('error')||hash.get('error_description')){showLogin();$('#loginError').textContent='O link expirou ou já foi utilizado. Solicite outro.';return}const setup=new URLSearchParams(location.search).get('setup-password')==='1';const {data:{session},error}=await sb.auth.getSession();if(error)throw error;if(session&&setup&&await isAdmin(session.user)){showPasswordSetup();return}if(session&&await isAdmin(session.user)){await showApp(session.user)}else{if(session)await sb.auth.signOut();showLogin()}}catch(err){console.error('Falha ao iniciar o painel:',err);showLogin();$('#loginError').textContent='Não foi possível abrir o painel: '+(err.message||'erro inesperado')}}
function showLogin(){$('#loginView').classList.remove('hidden');$('#passwordSetupView').classList.add('hidden');$('#appView').classList.add('hidden')}
function showPasswordSetup(){$('#loginView').classList.add('hidden');$('#appView').classList.add('hidden');$('#passwordSetupView').classList.remove('hidden')}
$('#passwordSetupForm').addEventListener('submit',async e=>{e.preventDefault();const a=$('#newPassword').value,b=$('#confirmPassword').value;if(a.length<8||a!==b){$('#passwordSetupError').textContent=a.length<8?'Use pelo menos 8 caracteres.':'As senhas não coincidem.';return}const {data:{user},error}=await sb.auth.updateUser({password:a});if(error){$('#passwordSetupError').textContent=error.message;return}history.replaceState({},document.title,location.pathname);await showApp(user)});
$('#loginForm').addEventListener('submit',async e=>{e.preventDefault();const btn=e.currentTarget.querySelector('button');btn.disabled=true;btn.textContent='Entrando…';$('#loginError').textContent='';try{const {data,error}=await sb.auth.signInWithPassword({email:$('#loginEmail').value.trim(),password:$('#loginPassword').value});if(error)throw error;if(!data.user)throw new Error('O Supabase não retornou uma conta autenticada.');if(!await isAdmin(data.user)){await sb.auth.signOut();throw new Error('Esta conta não tem permissão de administrador.')}await showApp(data.user)}catch(err){console.error('Erro no login:',err);showLogin();$('#loginError').textContent=err.message||'Não foi possível entrar. Tente novamente.'}finally{btn.disabled=false;btn.textContent='Entrar no sistema'}});
async function showApp(user){$('#loginView').classList.add('hidden');$('#appView').classList.remove('hidden');$('#adminLabel').textContent=user.email||'Administrador';$('#todayLabel').textContent=new Date().toLocaleDateString('pt-BR');await loadAll();startLiveUpdates();if(refreshTimer)clearInterval(refreshTimer);refreshTimer=setInterval(()=>{if(!document.hidden&&!isLoading)loadAll()},30000)}
let realtimeChannel=null,realtimeRefreshTimer=null;
function startLiveUpdates(){if(realtimeChannel)sb.removeChannel(realtimeChannel);const tables=['clients','purchases','payments','legacy_debts','companies','company_consumptions','company_members','company_payments','payment_requests'];realtimeChannel=sb.channel('admin-live-updates');tables.forEach(table=>{realtimeChannel=realtimeChannel.on('postgres_changes',{event:'*',schema:'public',table},()=>{if(document.hidden)return;if(realtimeRefreshTimer)clearTimeout(realtimeRefreshTimer);realtimeRefreshTimer=setTimeout(()=>loadAll(),450)})});realtimeChannel.subscribe(status=>{if(status==='CHANNEL_ERROR'||status==='TIMED_OUT')console.warn('Atualização ao vivo indisponível; atualização automática de segurança continua ativa.')})}
$('#logoutBtn').onclick=async()=>{await sb.auth.signOut();showLogin()};
async function loadAll(){if(isLoading)return;isLoading=true;try{const tables=['clients','purchases','payments','legacy_debts','companies','company_consumptions','company_members','company_payments','payment_requests'];const results=await Promise.all(tables.map(t=>sb.from(t).select('*').order('created_at',{ascending:false}).limit(5000)));for(let i=0;i<results.length;i++){if(results[i].error){toast('Falha ao carregar '+tables[i]+': '+results[i].error.message);return}}[clients,purchases,payments,legacy,companies,consumptions,companyMembers,companyPayments,paymentRequests]=results.map(r=>r.data||[]);renderAll()}finally{isLoading=false}}
function isCurrentMonth(value){if(!value)return false;const d=new Date(value),n=new Date();return !Number.isNaN(d.getTime())&&d.getFullYear()===n.getFullYear()&&d.getMonth()===n.getMonth()}
function grossOpenBalance(id){const p=purchases.filter(x=>x.client_id===id&&!x.archived).reduce((s,x)=>s+Math.max(0,Number(x.amount)-Number(x.paid_accumulated||0)),0);const l=legacy.filter(x=>x.client_id===id).reduce((s,x)=>s+Math.max(0,Number(x.original_amount)-Number(x.paid_accumulated||0)),0);return p+l}
function openBalance(id){const c=clients.find(x=>x.id===id);return Math.max(0,grossOpenBalance(id)-Number(c?.credit_balance||0))}
function currentCycleStart(){
 const now=new Date(),rolloverFor=(year,month)=>new Date(year,month+1,-3,0,0,0,0);
 const thisRollover=rolloverFor(now.getFullYear(),now.getMonth());
 return now>=thisRollover?thisRollover:rolloverFor(now.getFullYear(),now.getMonth()-1);
}
function paidInCurrentCycle(id){
 const start=currentCycleStart().getTime();
 return payments.filter(x=>x.client_id===id&&new Date(x.paid_at||x.created_at||0).getTime()>=start).reduce((s,x)=>s+Number(x.amount||0),0);
}
function paidTotal(id){return paidInCurrentCycle(id)}
function row(title,sub,value){return '<div class="list-row"><div><b>'+esc(title)+'</b><small>'+esc(sub)+'</small></div><span class="amount">'+esc(value)+'</span></div>'}
function renderAll(){
 const open=clients.reduce((s,cl)=>s+openBalance(cl.id),0);
 const cycleStart=currentCycleStart().getTime();
 const received=payments.filter(p=>new Date(p.paid_at||p.created_at||0).getTime()>=cycleStart).reduce((s,p)=>s+Number(p.amount||0),0);
 const openEl=$('#openTotal'),paidEl=$('#paidTotal');
 if(openEl)openEl.textContent=money(open);
 if(paidEl)paidEl.textContent=money(received);
 const clientCountEl=$('#clientCount'),purchaseCountEl=$('#purchaseCount');
 if(clientCountEl)clientCountEl.textContent=clients.filter(cl=>cl.active!==false).length;
 if(purchaseCountEl)purchaseCountEl.textContent=purchases.length;
 const debtorsEl=$('#topDebtors');
 if(debtorsEl)debtorsEl.innerHTML=clients.map(cl=>({...cl,balance:openBalance(cl.id)})).filter(cl=>cl.balance>0).sort((a,b)=>b.balance-a.balance).slice(0,7).map(cl=>row(cl.name,'Em aberto',money(cl.balance))).join('')||'<div class="empty">Nenhum saldo pendente.</div>';
 const recentPaymentsEl=$('#recentPayments');
 if(recentPaymentsEl)recentPaymentsEl.innerHTML=payments.slice(0,8).map(p=>row(p.client_name,new Date(p.paid_at||p.created_at).toLocaleDateString('pt-BR'),money(p.amount))).join('')||'<div class="empty">Nenhum pagamento registrado.</div>';
 renderClients();renderCompanies();renderHistory();renderLegacy();if($('#reportsPage'))renderReports()
}
function renderClients(){
 const q=($('#clientSearch').value||'').toLowerCase(),filter=$('#clientStatusFilter')?.value||'active';
 const list=clients.filter(c=>(filter==='all'||(filter==='archived'?c.active===false:c.active!==false))&&c.name.toLowerCase().includes(q)).map(c=>({...c,balance:openBalance(c.id),consumption:purchases.filter(p=>p.client_id===c.id).reduce((s,p)=>s+Number(p.amount||0),0)})).sort((a,b)=>String(a.name||'').localeCompare(String(b.name||''),'pt-BR',{sensitivity:'base'}));
 $('#clientsTable').innerHTML=list.map(c=>'<div class="client-card" data-client="'+esc(c.id)+'"><div class="avatar">'+esc(c.name.split(/\\s+/).slice(0,2).map(x=>x[0]||'').join('').toUpperCase())+'</div><div class="client-info"><b>'+esc(c.name)+'</b><small>Consumo: '+money(c.consumption)+' · '+(c.active!==false?'Cliente ativo':'Arquivado')+'</small></div><div class="client-bal"><b>'+money(c.balance)+'</b><small>total devido</small></div><span class="badge '+(c.balance>0?'open':'paid')+'">'+(c.balance>0?'Em aberto':'Quitado')+'</span></div>').join('')||'<div class="empty">Nenhum cliente encontrado.</div>';
}
function companyCurrentPeriodPayments(companyId){
 const all=companyPayments.filter(p=>p.company_id===companyId);
 const settlements=all.filter(p=>p.method==='quitacao_integral').sort((a,b)=>new Date(b.paid_at||b.created_at||0)-new Date(a.paid_at||a.created_at||0));
 const lastSettlementAt=settlements.length?new Date(settlements[0].paid_at||settlements[0].created_at||0).getTime():0;
 return all.filter(p=>p.method!=='quitacao_integral'&&new Date(p.paid_at||p.created_at||0).getTime()>lastSettlementAt);
}
function companyArchiveFromPayment(payment){
 const prefix='Quitação integral do período. Histórico arquivado: ';
 if(payment.method!=='quitacao_integral'||!String(payment.notes||'').startsWith(prefix))return null;
 try{return JSON.parse(String(payment.notes).slice(prefix.length))}catch(error){console.warn('Arquivo de empresa inválido:',payment.id,error);return null}
}
function renderCompanyArchives(){
 const root=$('#companyArchivesList');if(!root)return;
 const records=companyPayments.map(payment=>({payment,archive:companyArchiveFromPayment(payment)})).filter(x=>x.archive).sort((a,b)=>new Date(b.payment.paid_at||b.payment.created_at)-new Date(a.payment.paid_at||a.payment.created_at));
 if(!records.length){root.innerHTML='<div class="empty">Nenhum período arquivado ainda. Quando uma empresa for quitada, o registro aparecerá aqui.</div>';return}
 root.innerHTML=records.map((x,i)=>{
  const ar=x.archive,items=Array.isArray(ar.items)?ar.items:[],total=items.reduce((n,item)=>n+Number(item.amount||0),0);
  return '<div class="list-row"><div><b>'+esc(ar.company_name||x.payment.company_name||'Empresa')+'</b><small>Quitado em '+dateFmt(ar.archived_at||x.payment.paid_at||x.payment.created_at)+' · '+items.length+' consumo(s) · Total consumido '+money(total)+'</small></div><strong>'+money(x.payment.amount||0)+'</strong><button type="button" class="secondary" data-open-company-archive="'+i+'">Ver histórico</button></div>';
 }).join('');
 root.querySelectorAll('[data-open-company-archive]').forEach(btn=>btn.onclick=()=>{
  const x=records[Number(btn.dataset.openCompanyArchive)];if(!x)return;
  const ar=x.archive,items=Array.isArray(ar.items)?ar.items:[],total=items.reduce((n,item)=>n+Number(item.amount||0),0),received=items.reduce((n,item)=>n+Number(item.paid_accumulated||0),0);
  let body='<p class="eyebrow">ARQUIVO DE PERÍODO</p><h3>'+esc(ar.company_name||x.payment.company_name||'Empresa')+'</h3><div class="profile-stats"><article class="profile-stat"><span>Total consumido</span><strong>'+money(total)+'</strong></article><article class="profile-stat"><span>Já pago nos lançamentos</span><strong>'+money(received)+'</strong></article><article class="profile-stat"><span>Quitação registrada</span><strong>'+money(x.payment.amount||0)+'</strong></article><article class="profile-stat"><span>Encerrado em</span><strong>'+dateFmt(ar.archived_at||x.payment.paid_at||x.payment.created_at)+'</strong></article></div><div class="profile-section"><div class="section-heading"><div><p class="eyebrow">LANÇAMENTOS ARQUIVADOS</p><h4>Consumos do período ('+items.length+')</h4></div></div><div class="company-person-history">';
  if(items.length)items.slice().sort((a,b)=>new Date(a.period||0)-new Date(b.period||0)).forEach(item=>{body+='<div class="timeline-row"><div class="timeline-icon purchase-icon">＋</div><div class="timeline-main"><b>'+esc(item.person_name||'Pessoa não identificada')+'</b><small>'+dateFmt(item.period)+' · '+esc(item.description||item.notes||'Consumo')+(item.notes&&item.description?' · '+esc(item.notes):'')+'</small></div><div class="timeline-value">'+money(item.amount)+'</div></div>'});
  else body+='<div class="empty">Este arquivo não contém itens detalhados.</div>';
  const oldPayments=Array.isArray(ar.payments)?ar.payments:[];
  body+='<div class="profile-section"><div class="section-heading"><div><p class="eyebrow">RECEBIMENTOS ANTERIORES</p><h4>Pagamentos registrados ('+oldPayments.length+')</h4></div></div><div class="company-person-history">';
  if(oldPayments.length)oldPayments.forEach(p=>{body+='<div class="timeline-row"><div class="timeline-icon payment-icon">✓</div><div class="timeline-main"><b>'+esc(p.method||'Pagamento')+'</b><small>'+dateFmt(p.paid_at)+(p.notes?' · '+esc(p.notes):'')+'</small></div><div class="timeline-value green-text">'+money(p.amount)+'</div></div>'});
  else body+='<div class="empty">Nenhum pagamento anterior detalhado neste arquivo.</div>';
  body+='</div></div></div><div class="modal-actions"><button class="secondary" id="closeCompanyArchive">Fechar</button></div>';
  openModal(body,true);$('#closeCompanyArchive').onclick=closeModal;
 });
}
function renderCompanies(){
 const root=$('#companiesList');if(!root)return;
 root.innerHTML='<div class="toolbar"><button id="addCompanyBtn" class="primary" type="button">+ Nova empresa</button></div>'+companies.slice().sort((a,b)=>String(a.name||'').localeCompare(String(b.name||''),'pt-BR',{sensitivity:'base'})).map(c=>{const items=consumptions.filter(x=>x.company_id===c.id);return '<div class="list-row"><div><b>'+esc(c.name)+'</b><small>'+items.length+' lançamentos</small></div><strong>'+money(items.reduce((s,x)=>s+Number(x.amount||0),0))+'</strong><button type="button" data-company="'+esc(c.id)+'">Abrir</button></div>'}).join('');
 root.querySelectorAll('[data-company]').forEach(btn=>btn.addEventListener('click',()=>{try{companyProfile(btn.dataset.company)}catch(error){console.error('Erro ao abrir perfil da empresa:',error);toast('Não foi possível abrir o perfil: '+(error.message||'erro inesperado'))}}));
 $('#addCompanyBtn').onclick=async()=>{const name=prompt('Nome da empresa');if(!name)return;const email=prompt('E-mail para receber cobranças (opcional)')||null;const r=await sb.from('companies').insert({id:'EMP'+Date.now(),name:name.trim(),email:email?email.trim():null,active:true});if(r.error)toast(r.error.message);else loadAll()};
}
function renderHistory(){
 const q=($('#historySearch').value||'').trim().toLocaleLowerCase('pt-BR'),m=$('#historyMonth').value;
 const rows=purchases.filter(p=>(p.client_name||'').toLocaleLowerCase('pt-BR').includes(q)&&(!m||String(p.purchased_at||p.created_at).startsWith(m))).sort((a,b)=>String(a.client_name||'').localeCompare(String(b.client_name||''),'pt-BR')||new Date(b.purchased_at||b.created_at)-new Date(a.purchased_at||a.created_at));
 const groups={};
 rows.forEach(p=>{const d=new Date(p.purchased_at||p.created_at),year=String(d.getFullYear()),month=d.toLocaleDateString('pt-BR',{month:'long'}),day=d.toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit'}),client=p.client_name||'Cliente sem nome';groups[client]??={};groups[client][year]??={};groups[client][year][month]??={};groups[client][year][month][day]??=[];groups[client][year][month][day].push(p)});
 let html='';
 Object.keys(groups).sort((a,b)=>a.localeCompare(b,'pt-BR')).forEach(client=>{
  const years=groups[client],count=Object.values(years).reduce((n,ys)=>n+Object.values(ys).reduce((a,ms)=>a+Object.values(ms).reduce((b,ds)=>b+ds.length,0),0),0);
  const total=rows.filter(p=>(p.client_name||'Cliente sem nome')===client).reduce((n,p)=>n+Number(p.amount||0),0);
  let nested='';
  Object.keys(years).sort((a,b)=>Number(b)-Number(a)).forEach((year,yi)=>{
   let months='';
   Object.keys(years[year]).forEach((month,mi)=>{
    let days='';
    Object.keys(years[year][month]).forEach(day=>{
     const items=years[year][month][day].map(p=>'<div class="history-compact-row"><span class="history-time">'+dateFmt(p.purchased_at||p.created_at)+'</span><span class="history-description">'+esc(p.description||p.location||'Compra')+'</span><strong>'+money(p.amount)+'</strong><small>Pago '+money(p.paid_accumulated)+' · Falta '+money(Math.max(0,Number(p.amount)-Number(p.paid_accumulated||0)))+'</small></div>').join('');
     days+='<details class="history-day"><summary>'+esc(day)+' <small>'+years[year][month][day].length+' lançamento(s)</small></summary><div class="history-day-items">'+items+'</div></details>';
    });
    months+='<details class="history-month" '+(yi===0&&mi===0?'open':'')+'><summary>'+esc(month)+' <small>'+Object.values(years[year][month]).reduce((n,a)=>n+a.length,0)+' lançamento(s)</small></summary><div class="history-month-content">'+days+'</div></details>';
   });
   nested+='<details class="history-year" '+(yi===0?'open':'')+'><summary>'+year+'</summary><div class="history-year-content">'+months+'</div></details>';
  });
  html+='<tr class="history-client-container"><td colspan="6"><details class="history-client"><summary><span class="history-client-name">'+esc(client)+'</span><span class="history-client-meta">'+count+' lançamento(s) · '+money(total)+'</span></summary><div class="history-client-content">'+nested+'</div></details></td></tr>';
 });
 $('#historyTable').innerHTML=html||'<tr><td colspan="6" class="empty">Nenhum lançamento neste período.</td></tr>';
}
function renderLegacy(){
 const query=($('#legacySearch')?.value||'').trim().toLocaleLowerCase('pt-BR');
 const pending=legacy.map(d=>({...d,balance:Math.max(0,Number(d.original_amount)-Number(d.paid_accumulated||0))})).filter(d=>d.balance>0.009);
 const groups=clients.map(client=>({client,debts:pending.filter(d=>d.client_id===client.id)})).filter(g=>g.debts.length&&g.client.name.toLocaleLowerCase('pt-BR').includes(query)).sort((a,b)=>a.client.name.localeCompare(b.client.name,'pt-BR'));
 const total=pending.reduce((s,d)=>s+d.balance,0);
 const bar='<div class="legacy-tools"><input id="legacySearch" class="search" placeholder="Buscar cliente..." value="'+esc($('#legacySearch')?.value||'')+'"><div class="legacy-actions"><button id="expandLegacy" class="secondary" type="button">Expandir tudo</button><button id="collapseLegacy" class="secondary" type="button">Recolher tudo</button><button id="addLegacyDebtBtn" class="primary" type="button">＋ Adicionar dívida</button></div></div><div class="legacy-summary"><div><small>Saldo antigo em aberto</small><strong>'+money(total)+'</strong></div><div><small>Clientes com dívidas</small><strong>'+pending.reduce((s,d)=>s+(groups.some(g=>g.client.id===d.client_id)?0:0),0)+groups.length+'</strong></div><div><small>Registros pendentes</small><strong>'+pending.length+'</strong></div></div>';
 if(!groups.length){$('#legacyList').innerHTML=bar+'<div class="empty">'+(query?'Nenhum cliente encontrado nessa busca.':'Nenhuma dívida antiga pendente. Você pode adicionar uma acima.')+'</div>';wireLegacyTools();return}
 const cards=groups.map(g=>{const sum=g.debts.reduce((s,d)=>s+d.balance,0);const rows=g.debts.sort((a,b)=>Number(b.year)-Number(a.year)||String(a.month_label).localeCompare(String(b.month_label),'pt-BR')).map(d=>'<div class="timeline-row legacy-debt-row"><div class="timeline-icon purchase-icon">◷</div><div class="timeline-main"><b>'+esc(d.month_label||'Período não informado')+'/'+esc(String(d.year))+'</b><small>Original '+money(d.original_amount)+' · Pago '+money(d.paid_accumulated)+' · '+(d.notes?esc(d.notes):'Sem observações')+'</small></div><div class="timeline-value red-text">'+money(d.balance)+'</div><button class="secondary small-action" type="button" data-edit-legacy="'+esc(d.id)+'">Editar</button></div>').join('');return '<details class="year-group legacy-client-card"><summary><span><strong>'+esc(g.client.name)+'</strong><small>'+g.debts.length+' dívida(s)</small></span><b>'+money(sum)+' em aberto</b></summary><div class="company-person-history">'+rows+'</div></details>'}).join('');
 $('#legacyList').innerHTML=bar+cards;
 wireLegacyTools();
}
function wireLegacyTools(){
 const search=$('#legacySearch');if(search)search.oninput=()=>{const pos=search.selectionStart;renderLegacy();const next=$('#legacySearch');next.focus();next.setSelectionRange(pos,pos)};
 $('#addLegacyDebtBtn').onclick=()=>legacyDebtForm();
 $('#expandLegacy').onclick=()=>document.querySelectorAll('#legacyList details').forEach(x=>x.open=true);
 $('#collapseLegacy').onclick=()=>document.querySelectorAll('#legacyList details').forEach(x=>x.open=false);
 document.querySelectorAll('[data-edit-legacy]').forEach(btn=>btn.onclick=()=>{const debt=legacy.find(d=>d.id===btn.dataset.editLegacy);if(debt)legacyDebtForm(debt)});
}
function legacyDebtForm(existing=null){
 const opts=clients.filter(c=>c.active!==false).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR')).map(c=>'<option value="'+esc(c.id)+'" '+(existing?.client_id===c.id?'selected':'')+'>'+esc(c.name)+'</option>').join('');
 openModal('<p class="eyebrow">HISTÓRICO ANTERIOR</p><h3>'+(existing?'Editar dívida antiga':'Adicionar dívida antiga')+'</h3><p class="muted">Informe o período e os valores. O saldo restante é calculado automaticamente.</p><form id="legacyDebtForm" class="form-grid"><label class="span-all">Cliente<select name="client_id" required><option value="">Selecione o cliente...</option>'+opts+'</select></label><label>Mês / período<input name="month_label" required placeholder="Ex.: Janeiro" value="'+esc(existing?.month_label||'')+'"></label><label>Ano<input name="year" type="number" min="2000" max="2100" required value="'+esc(String(existing?.year||new Date().getFullYear()))+'"></label><label>Valor original (R$)<input name="original_amount" type="number" min="0.01" step="0.01" required value="'+(existing?Number(existing.original_amount):'')+'" placeholder="0,00"></label><label>Valor já pago (R$)<input name="paid_accumulated" type="number" min="0" step="0.01" value="'+(existing?Number(existing.paid_accumulated||0):0)+'"></label><label class="span-all">Observações<input name="notes" placeholder="Opcional" value="'+esc(existing?.notes||'')+'"></label><div class="modal-actions span-all"><button type="button" class="secondary" id="cancelLegacyDebt">Cancelar</button><button class="primary">'+(existing?'Salvar alterações':'Salvar dívida')+'</button></div></form>',false);
 $('#cancelLegacyDebt').onclick=closeModal;
 $('#legacyDebtForm').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target),client=clients.find(x=>x.id===f.get('client_id')),amount=Number(f.get('original_amount')),paid=Number(f.get('paid_accumulated')||0),year=Number(f.get('year'));if(!client){toast('Selecione um cliente.');return}if(!Number.isFinite(amount)||amount<=0||paid<0||paid>amount){toast('Confira os valores: o pago não pode ser maior que a dívida.');return}if(!Number.isInteger(year)||year<2000||year>2100){toast('Informe um ano válido.');return}const data={client_id:client.id,client_name:client.name,month_label:f.get('month_label').trim(),year,original_amount:amount,paid_accumulated:paid,notes:f.get('notes')||null};const result=existing?await sb.from('legacy_debts').update(data).eq('id',existing.id):await sb.from('legacy_debts').insert({...data,id:'LEG'+Date.now()});if(result.error){toast('Não foi possível salvar: '+result.error.message);return}await loadAll();closeModal();page('debts');toast(existing?'Dívida atualizada.':'Dívida antiga adicionada.')};
}

function csvDownload(filename,rows){
 const csv=rows.map(row=>row.map(v=>'"'+String(v??'').replaceAll('"','""')+'"').join(';')).join('\\n');
 const url=URL.createObjectURL(new Blob(['\\ufeff'+csv],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function exportDataset(type){
 const stamp=localDateInputValue();let rows=[],name='relatorio';
 if(type==='clients'){name='clientes';rows=[['Nome','E-mail','Telefone','Ativo','Saldo em aberto'],...clients.map(c=>[c.name,c.email,c.phone,c.active?'Sim':'Não',openBalance(c.id)])]}
 if(type==='purchases'){name='consumos';rows=[['Data','Cliente','Descrição','Valor','Recebido','Saldo'],...purchases.map(p=>[p.purchased_at||p.created_at,p.client_name,p.description||p.location,p.amount,p.paid_accumulated,Math.max(0,Number(p.amount)-Number(p.paid_accumulated||0))])]}
 if(type==='payments'){name='pagamentos';rows=[['Data','Cliente','Valor','Observações'],...payments.map(p=>[p.paid_at||p.created_at,p.client_name,p.amount,p.notes])]}
 if(type==='debts'){name='dividas-antigas';rows=[['Cliente','Período','Ano','Original','Pago','Saldo','Observações'],...legacy.map(d=>[d.client_name,d.month_label,d.year,d.original_amount,d.paid_accumulated,Math.max(0,Number(d.original_amount)-Number(d.paid_accumulated||0)),d.notes])]}
 if(type==='companies'){name='empresas-consumos';rows=[['Empresa','Pessoa','Período','Valor','Pago','Saldo','Observações'],...consumptions.map(x=>[x.company_name,x.person_name,x.period,x.amount,x.paid_accumulated,Math.max(0,Number(x.amount)-Number(x.paid_accumulated||0)),x.notes])]}
 if(rows.length>1)csvDownload(name+'-'+stamp+'.csv',rows);else toast('Não há dados para exportar nesta categoria.');
}
function exportAllData(){
 const rows=[['CATEGORIA','CAMPO 1','CAMPO 2','CAMPO 3','VALOR ORIGINAL','PAGO','SALDO','OBSERVAÇÕES']];
 clients.forEach(c=>rows.push(['CLIENTE',c.name,c.email,c.phone,'','','',c.notes||'']));
 purchases.forEach(p=>rows.push(['CONSUMO',p.client_name,p.purchased_at||p.created_at,p.description||p.location,p.amount,p.paid_accumulated,Math.max(0,Number(p.amount)-Number(p.paid_accumulated||0)),p.notes||'']));
 payments.forEach(p=>rows.push(['PAGAMENTO',p.client_name,p.paid_at||p.created_at,'',p.amount,'','','']));
 legacy.forEach(d=>rows.push(['DÍVIDA ANTIGA',d.client_name,(d.month_label||'')+'/'+d.year,'',d.original_amount,d.paid_accumulated,Math.max(0,Number(d.original_amount)-Number(d.paid_accumulated||0)),d.notes||'']));
 consumptions.forEach(x=>rows.push(['CONSUMO EMPRESA',x.company_name,x.person_name,x.period,x.amount,x.paid_accumulated,Math.max(0,Number(x.amount)-Number(x.paid_accumulated||0)),x.notes||'']));
 csvDownload('backup-financeiro-'+localDateInputValue()+'.csv',rows);
 toast('Backup financeiro preparado em um único arquivo.');
}
function renderReports(){
 const month=new Date().toISOString().slice(0,7);
 const monthPurchases=purchases.filter(p=>!p.archived&&String(p.purchased_at||p.created_at||'').startsWith(month));
 const cycleStart=currentCycleStart().getTime();const monthPayments=payments.filter(p=>new Date(p.paid_at||p.created_at||0).getTime()>=cycleStart);
 const monthCompanies=consumptions.filter(p=>String(p.period||p.created_at||'').startsWith(month));
 const totalOpen=clients.reduce((s,c)=>s+openBalance(c.id),0);
 const companyOpen=companies.reduce((s,c)=>s+consumptions.filter(x=>x.company_id===c.id).reduce((v,x)=>v+Math.max(0,Number(x.amount)-Number(x.paid_accumulated||0)),0),0);
 $('#reportCards').innerHTML=[['Clientes ativos',clients.filter(c=>c.active!==false).length],['Empresas',companies.length],['Saldo de clientes',money(totalOpen)],['Saldo de empresas',money(companyOpen)]].map(x=>'<article class="report-kpi"><small>'+x[0]+'</small><strong>'+x[1]+'</strong></article>').join('');
 $('#monthlyReport').innerHTML='<div class="report-metric"><small>Consumos de clientes</small><b>'+money(monthPurchases.reduce((s,p)=>s+Number(p.amount||0),0))+'</b><span>'+monthPurchases.length+' lançamento(s)</span></div><div class="report-metric"><small>Consumos de empresas</small><b>'+money(monthCompanies.reduce((s,p)=>s+Number(p.amount||0),0))+'</b><span>'+monthCompanies.length+' lançamento(s)</span></div><div class="report-metric"><small>Pagamentos recebidos</small><b>'+money(monthPayments.reduce((s,p)=>s+Number(p.amount||0),0))+'</b><span>'+monthPayments.length+' pagamento(s)</span></div>';
}
function openGlobalSearch(){
 openModal('<p class="eyebrow">BUSCA INTELIGENTE</p><h3>O que você procura?</h3><input id="globalSearchInput" class="search global-search-input" placeholder="Digite nome, empresa ou descrição..." autocomplete="off"><div id="globalSearchResults" class="global-results"><div class="empty">Digite para pesquisar em clientes, empresas e lançamentos.</div></div>',true);
 const input=$('#globalSearchInput');input.focus();
 input.oninput=()=>{const q=input.value.trim().toLocaleLowerCase('pt-BR');if(!q){$('#globalSearchResults').innerHTML='<div class="empty">Digite para pesquisar.</div>';return}
 const hits=[];
 clients.filter(x=>x.name.toLocaleLowerCase('pt-BR').includes(q)||String(x.email||'').toLowerCase().includes(q)||String(x.phone||'').includes(q)).slice(0,6).forEach(x=>hits.push({kind:'Cliente',name:x.name,sub:'Saldo: '+money(openBalance(x.id)),action:()=>clientProfile(x.id)}));
 companies.filter(x=>x.name.toLocaleLowerCase('pt-BR').includes(q)).slice(0,5).forEach(x=>hits.push({kind:'Empresa',name:x.name,sub:'Abrir conta empresarial',action:()=>companyProfile(x.id)}));
 purchases.filter(x=>String(x.description||x.location||'').toLocaleLowerCase('pt-BR').includes(q)||String(x.client_name||'').toLocaleLowerCase('pt-BR').includes(q)).slice(0,5).forEach(x=>hits.push({kind:'Consumo',name:x.client_name||'Lançamento',sub:(x.description||x.location||'Compra')+' · '+money(x.amount),action:()=>{closeModal();page('history');$('#historySearch').value=x.client_name||'';renderHistory()}}));
 legacy.filter(x=>String(x.client_name||'').toLocaleLowerCase('pt-BR').includes(q)||String(x.month_label||'').toLocaleLowerCase('pt-BR').includes(q)).slice(0,5).forEach(x=>hits.push({kind:'Dívida antiga',name:x.client_name||'Cliente',sub:(x.month_label||'Período')+'/'+x.year+' · Saldo '+money(Math.max(0,Number(x.original_amount)-Number(x.paid_accumulated||0))),action:()=>{closeModal();page('debts');const input=$('#legacySearch');if(input){input.value=x.client_name||'';renderLegacy()}}}));
 payments.filter(x=>String(x.client_name||'').toLocaleLowerCase('pt-BR').includes(q)||String(x.notes||'').toLocaleLowerCase('pt-BR').includes(q)).slice(0,4).forEach(x=>hits.push({kind:'Pagamento',name:x.client_name||'Recebimento',sub:dateFmt(x.paid_at||x.created_at)+' · '+money(x.amount),action:()=>{closeModal();const c=clients.find(c=>c.id===x.client_id);if(c)clientProfile(c.id);else page('history')}}));
 $('#globalSearchResults').innerHTML=hits.length?hits.map((x,i)=>'<button type="button" class="global-result" data-result="'+i+'"><span><b>'+esc(x.name)+'</b><small>'+esc(x.kind)+' · '+esc(x.sub)+'</small></span><span>↗</span></button>').join(''):'<div class="empty">Nenhum resultado encontrado.</div>';
 $('#globalSearchResults').querySelectorAll('[data-result]').forEach(b=>b.onclick=()=>hits[Number(b.dataset.result)].action());
 };
}
function dateFmt(v){
 if(!v)return '—';
 const raw=String(v).trim();
 // Datas de consumo são "date" no Postgres; preservar o dia civil informado,
 // mesmo se a API entregar a data com horário UTC anexado.
 const datePart=raw.match(/^(\d{4})-(\d{2})-(\d{2})(?:$|T|\s)/);
 if(datePart)return datePart[3]+'/'+datePart[2]+'/'+datePart[1];
 const d=new Date(v);
 return Number.isNaN(d.getTime())?'—':d.toLocaleDateString('pt-BR');
}
function localDateInputValue(){
 const d=new Date();
 return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
}
function groupDate(v){const d=new Date(v||Date.now());return {year:String(d.getFullYear()),month:d.toLocaleDateString('pt-BR',{month:'long'}),day:d.toLocaleDateString('pt-BR',{day:'2-digit',month:'long'})}}
function page(name){
 const target=document.getElementById(name+'Page');
 const meta={
  overview:['PAINEL DO RESTAURANTE','Visão geral','Acompanhe os valores, clientes e movimentações em um só lugar.'],
  clients:['CADASTRO E ACOMPANHAMENTO','Clientes','Consulte cadastros, histórico individual e valores pendentes.'],
  companies:['CONTAS CORPORATIVAS','Empresas','Organize os consumos e lançamentos de cada empresa.'],
  reports:['GESTÃO E ANÁLISE','Relatórios','Consulte indicadores e exporte seus dados.'],
  companyArchives:['ARQUIVO FINANCEIRO','Histórico das empresas','Consulte períodos encerrados e pagamentos de cada empresa.'],
  history:['CONSULTA E CONFERÊNCIA','Lançamentos','Pesquise compras, recebimentos e saldos por cliente e período.'],
  debts:['HISTÓRICO ANTERIOR','Dívidas antigas','Acompanhe os saldos trazidos de períodos anteriores.']
 };
 if(!target||!meta[name]){console.error('Página não encontrada:',name);toast('Não foi possível abrir esta aba. Atualize a página e tente novamente.');return}
 document.querySelectorAll('.page').forEach(x=>x.classList.add('hidden'));
 target.classList.remove('hidden');
 document.querySelectorAll('.nav').forEach(x=>x.classList.toggle('active',x.dataset.page===name));
 $('#pageEyebrow').textContent=meta[name][0];$('#pageTitle').textContent=meta[name][1];$('#pageDescription').textContent=meta[name][2];
 if(name==='companies')renderCompanies();
 if(name==='companyArchives')renderCompanyArchives();
}
document.querySelectorAll('.nav').forEach(b=>b.onclick=()=>page(b.dataset.page));document.querySelectorAll('[data-goto]').forEach(b=>b.onclick=()=>page(b.dataset.goto));
$('#clientSearch').addEventListener('input',renderClients);$('#clientStatusFilter').addEventListener('change',renderClients);$('#historySearch').addEventListener('input',renderHistory);$('#historyMonth').addEventListener('change',renderHistory);
$('#globalSearchBtn').onclick=openGlobalSearch;
document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();if(!$('#appView').classList.contains('hidden'))openGlobalSearch()}if(e.key==='Escape'&&!$('#modal').classList.contains('hidden'))closeModal()});
$('#exportAllBtn')?.addEventListener('click',exportAllData);
document.querySelectorAll('[data-export]').forEach(b=>b.onclick=()=>exportDataset(b.dataset.export));

$('#addClientBtn').onclick=()=>clientModal();
$('#quickNewClient')?.addEventListener('click',()=>clientModal());
$('#quickNewDebt')?.addEventListener('click',()=>legacyDebtForm());
$('#quickNewCompany')?.addEventListener('click',()=>{const b=$('#addCompanyBtn');if(b)b.click();else page('companies')});
$('#quickOpenReports')?.addEventListener('click',()=>page('reports'));

function openModal(content,wide=true){$('#modalContent').innerHTML=content;$('#modal').classList.remove('hidden');$('#modal').classList.toggle('modal-wide',wide)}
function closeModal(){$('#modal').classList.add('hidden')}$('#closeModal').onclick=closeModal;$('#modal').onclick=e=>{if(e.target.id==='modal')closeModal()};
function clientModal(c={}){openModal('<p class="eyebrow">CADASTRO DE CLIENTE</p><h3>'+(c.id?'Editar cliente':'Novo cliente')+'</h3><form id="clientForm" class="form-grid"><label>Nome completo<input name="name" required value="'+esc(c.name||'')+'"></label><label>E-mail<input name="email" type="email" value="'+esc(c.email||'')+'"></label><label>Telefone<input name="phone" value="'+esc(c.phone||'')+'"></label><label>Observações<input name="notes" value="'+esc(c.notes||'')+'"></label><div class="modal-actions span-all"><button type="button" class="secondary" id="cancelModal">Cancelar</button><button class="primary">Salvar cadastro</button></div></form>',false);$('#cancelModal').onclick=closeModal;$('#clientForm').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target),data={name:f.get('name').trim(),email:f.get('email')||null,phone:f.get('phone')||null,notes:f.get('notes')||null,active:c.id?c.active!==false:true};const r=c.id?await sb.from('clients').update(data).eq('id',c.id):await sb.from('clients').insert({...data,id:'CLI'+Date.now()});if(r.error){toast(r.error.message);return}await loadAll();closeModal();toast('Cadastro salvo.')}}
$('#clientsTable').addEventListener('click',e=>{const b=e.target.closest('[data-client]');if(b)clientProfile(b.dataset.client)});
function clientProfile(id){
 const c=clients.find(x=>x.id===id);if(!c)return;
 const allPurchases=purchases.filter(x=>x.client_id===id),activePurchases=allPurchases.filter(x=>!x.archived),allDebts=legacy.filter(x=>x.client_id===id);
 const periodKey=value=>{const d=new Date(value||0);return Number.isNaN(d.getTime())?'':d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')};
 const periods=activePurchases.map(x=>periodKey(x.purchased_at||x.created_at)).filter(Boolean).sort(),activePeriod=periods[periods.length-1]||'';
 const periodLabel=activePeriod?new Date(activePeriod+'-15T12:00:00').toLocaleDateString('pt-BR',{month:'long',year:'numeric'}):'sem compras no período';
 const monthPurchases=activePurchases.filter(x=>periodKey(x.purchased_at||x.created_at)===activePeriod);
 const monthLaunched=monthPurchases.reduce((sum,x)=>sum+Number(x.amount||0),0),monthOpen=monthPurchases.reduce((sum,x)=>sum+Math.max(0,Number(x.amount)-Number(x.paid_accumulated||0)),0);
 const oldDebtOpen=allDebts.reduce((sum,x)=>sum+Math.max(0,Number(x.original_amount)-Number(x.paid_accumulated||0)),0),paid=paidTotal(id),credit=Number(c.credit_balance||0),bal=openBalance(id);
 const pendingPurchases=activePurchases.filter(x=>Math.max(0,Number(x.amount)-Number(x.paid_accumulated||0))>0.009),pendingDebts=allDebts.filter(x=>Math.max(0,Number(x.original_amount)-Number(x.paid_accumulated||0))>0.009);
 let h='<div class="profile-head"><div><p class="eyebrow">FICHA FINANCEIRA</p><h3>'+esc(c.name)+'</h3><p>'+esc(c.email||'E-mail não cadastrado')+' · '+esc(c.phone||'Telefone não cadastrado')+'</p></div><span class="status '+(bal<=0?'status-paid':'status-open')+'">'+(bal<=0?'Tudo quitado':'Saldo em aberto')+'</span></div>'+
 '<div class="profile-stats"><article class="profile-stat"><span>Compras lançadas · '+esc(periodLabel)+'</span><strong>'+money(monthLaunched)+'</strong><small>Em aberto: '+money(monthOpen)+'</small></article><article class="profile-stat"><span>Total recebido</span><strong class="green-text">'+money(paid)+'</strong><small>Pagamentos registrados</small></article><article class="profile-stat"><span>Dívidas antigas em aberto</span><strong class="red-text">'+money(oldDebtOpen)+'</strong><small>Saldo de períodos anteriores</small></article><article class="profile-stat"><span>Total ainda devido</span><strong class="'+(bal>0?'red-text':'green-text')+'">'+money(bal)+'</strong><small>Compras + dívidas antigas − crédito</small></article></div>'+
 '<div class="profile-credit">Crédito disponível para próximas compras: <strong>'+money(credit)+'</strong></div>'+
 '<div class="profile-actions"><button class="secondary" id="editProfile">Editar cadastro</button><button class="secondary" id="addPurchase">＋ Nova compra</button>'+(activePeriod&&monthPurchases.length?'<button class="secondary" id="transferPeriod">Transferir período para dívidas antigas</button>':'')+'<button class="primary" id="registerClientPayment">＋ Registrar pagamento</button>'+(bal>0?'<button class="primary" id="sendCharge">Enviar cobrança</button>':'<span class="status status-paid">Nenhum valor pendente</span>')+'</div>'+
 '<div class="profile-section"><div class="section-heading"><div><p class="eyebrow">RESUMO DA CONTA</p><h4>Pendências</h4></div><span class="muted">'+pendingPurchases.length+' compras · '+pendingDebts.length+' dívidas antigas</span></div><div class="profile-balance-list"><div><span>Saldo das compras do período</span><strong>'+money(monthOpen)+'</strong></div><div><span>Saldo das dívidas antigas</span><strong>'+money(oldDebtOpen)+'</strong></div><div><span>Crédito disponível</span><strong>'+money(credit)+'</strong></div><div class="profile-balance-total"><span>Total a pagar</span><strong>'+money(bal)+'</strong></div></div></div>'+
 '<div class="profile-section"><div class="section-heading"><div><p class="eyebrow">HISTÓRICO COMPLETO</p><h4>Compras, pagamentos e dívidas</h4></div><span class="muted">Organizado por ano, mês e dia</span></div><div id="clientTimeline">'+clientTimeline(allPurchases,payments.filter(x=>x.client_id===id),allDebts)+'</div></div>';
 if(c.active===false)h=h.replace(/<div class="profile-actions">.*?<\/div>/,'<div class="profile-actions"><button class="primary" id="restoreClient">Reativar cliente</button><button class="secondary" id="editProfile">Editar cadastro</button></div>');
 else h=h.replace('<div class="profile-actions">','<div class="profile-actions"><button class="secondary" id="archiveClient">Arquivar cliente</button>');
 openModal(h,true);$('#editProfile').onclick=()=>clientModal(c);
 if(c.active!==false){
  $('#addPurchase').onclick=()=>purchaseForm(c);
  $('#registerClientPayment').onclick=()=>clientPaymentForm(c);
  if($('#sendCharge'))$('#sendCharge').onclick=()=>chargeForm(c);
  $('#archiveClient').onclick=()=>archiveClient(c);
  if($('#transferPeriod'))$('#transferPeriod').onclick=async()=>{
   const periodStart=activePeriod+'-01';
   const message='Encerrar o período de '+periodLabel+' de '+c.name+'?\\n\\nCompras lançadas: '+money(monthLaunched)+'\\nJá pago: '+money(monthLaunched-monthOpen)+'\\nSaldo que será transferido para dívidas antigas: '+money(monthOpen)+'\\n\\nAs compras serão arquivadas, continuarão no histórico e o saldo restante será somado às dívidas antigas. Esta ação não apaga pagamentos.';
   if(!confirm(message))return;
   const button=$('#transferPeriod');if(button){button.disabled=true;button.textContent='Transferindo...'}
   try{
    const {data,error}=await sb.rpc('archive_client_purchase_period',{p_client_id:id,p_period_start:periodStart});
    if(error)throw error;
    if(data?.status==='empty')throw new Error('Não há compras ativas neste período para transferir.');
    await loadAll();clientProfile(id);
    toast('Período encerrado. '+money(Number(data?.moved_to_legacy||0))+' transferidos para dívidas antigas.');
   }catch(error){console.error('Falha ao transferir período para dívidas antigas:',error);toast('Não foi possível transferir: '+(error.message||'erro inesperado'));if(button){button.disabled=false;button.textContent='Transferir período para dívidas antigas'}}
  };
 }else $('#restoreClient').onclick=()=>setClientActive(c,true);
}
async function setClientActive(c,active){const action=active?'reativar':'arquivar';if(!confirm((active?'Reativar':'Arquivar')+' o cliente "'+c.name+'"? '+(active?'Ele voltará para a lista de clientes ativos.':'O cadastro sairá da lista ativa, mas dívidas, compras, pagamentos e histórico serão preservados.')))return;const r=await sb.from('clients').update({active}).eq('id',c.id);if(r.error){toast('Não foi possível '+action+' o cliente: '+r.error.message);return}await loadAll();if(active){clientProfile(c.id);toast('Cliente reativado.')}else{closeModal();$('#clientStatusFilter').value='archived';renderClients();toast('Cliente arquivado. Histórico financeiro preservado.')}}
function archiveClient(c){return setClientActive(c,false)}
function clientTimeline(ps,pays,ds){
 const events=[];
 ps.forEach(p=>events.push({kind:'purchase',date:p.purchased_at||p.created_at,title:p.description||p.location||'Compra',amount:Number(p.amount||0),paid:Number(p.paid_accumulated||0),archived:!!p.archived}));
 pays.forEach(p=>events.push({kind:'payment',date:p.paid_at||p.created_at,title:'Pagamento recebido',amount:Number(p.amount||0),note:p.notes||'Pagamento confirmado',distribution:p.distribution_text||''}));
 ds.forEach(d=>events.push({kind:'debt',date:d.created_at,title:'Dívida antiga · '+(d.month_label||'Período não informado')+'/'+(d.year||''),amount:Number(d.original_amount||0),paid:Number(d.paid_accumulated||0)}));
 events.sort((a,b)=>new Date(b.date)-new Date(a.date));if(!events.length)return '<div class="empty">Nenhuma movimentação registrada para este cliente.</div>';
 const formatDistribution=raw=>{
  if(!raw)return '';
  const parts=String(raw).split(/\\s*\\|\\s*/).filter(Boolean);
  const lines=parts.map(part=>{
   const match=part.match(/^(.*?)\\s*:\\s*(R\\$\\s*[\d.,]+)$/i);
   if(!match)return '<div class="distribution-note">'+esc(part)+'</div>';
   const prefix=match[1],value=match[2];
   const purchase=ps.find(x=>prefix.includes(x.id)),debt=ds.find(x=>prefix.includes(x.id));
   const item=purchase||debt;
   let label=prefix.replace(/^(Compra do mês|Compra anterior|Compra|Dívida antiga)\\s*/i,'').trim();
   if(item)label=(debt?'Dívida antiga':'Compra')+' · '+(item.description||item.location||item.month_label||new Date(item.purchased_at||item.created_at).toLocaleDateString('pt-BR'));
   else if(/^[a-f0-9-]{12,}$/i.test(label))label='Lançamento';
   return '<div class="distribution-line"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong></div>';
  }).join('');
  return '<div class="distribution-list">'+lines+'</div>';
 };
 const groups={};events.forEach(e=>{const d=new Date(e.date),y=String(d.getFullYear()),m=String(d.getMonth()+1).padStart(2,'0'),day=String(d.getDate()).padStart(2,'0');groups[y]??={};groups[y][m]??={};groups[y][m][day]??=[];groups[y][m][day].push(e)});
 let out='';Object.keys(groups).sort((a,b)=>Number(b)-Number(a)).forEach((year,yi)=>{const months=groups[year];let monthHtml='';Object.keys(months).sort((a,b)=>Number(b)-Number(a)).forEach((month,mi)=>{let dayHtml='';Object.keys(months[month]).sort((a,b)=>Number(b)-Number(a)).forEach(day=>{const rows=months[month][day].map(e=>{const date=new Date(e.date),time=date.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});if(e.kind==='payment')return '<div class="client-history-row"><span class="client-history-icon payment-icon">✓</span><div class="client-history-main"><b>Pagamento recebido</b><small>'+time+' · '+esc(e.note)+'</small>'+(e.distribution?'<details class="client-history-detail"><summary>Ver distribuição do pagamento</summary>'+formatDistribution(e.distribution)+'</details>':'')+'</div><strong class="green-text">− '+money(e.amount)+'</strong></div>';const due=Math.max(0,e.amount-e.paid),label=e.kind==='debt'?'Dívida antiga':'Compra lançada';return '<div class="client-history-row"><span class="client-history-icon '+(e.kind==='debt'?'debt-icon':'purchase-icon')+'">'+(e.kind==='debt'?'◷':'＋')+'</span><div class="client-history-main"><b>'+esc(label+' · '+e.title)+'</b><small>'+time+' · Pago '+money(e.paid)+' · Em aberto '+money(due)+(e.archived?' · Arquivado':'')+'</small></div><strong>'+money(e.amount)+'</strong></div>'}).join('');dayHtml+='<details class="client-history-day"><summary>Dia '+day+' <small>'+months[month][day].length+' movimentação(ões)</small></summary><div class="client-history-items">'+rows+'</div></details>'});const name=new Date(Number(year),Number(month)-1,1).toLocaleDateString('pt-BR',{month:'long'}),count=Object.values(months[month]).reduce((n,a)=>n+a.length,0);monthHtml+='<details class="client-history-month" '+(yi===0&&mi===0?'open':'')+'><summary>'+esc(name)+' <small>'+count+' movimentação(ões)</small></summary><div class="client-history-month-content">'+dayHtml+'</div></details>'});out+='<details class="client-history-year" '+(yi===0?'open':'')+'><summary>'+year+' <small>'+Object.values(months).reduce((n,days)=>n+Object.values(days).reduce((x,a)=>x+a.length,0),0)+' movimentação(ões)</small></summary><div class="client-history-year-content">'+monthHtml+'</div></details>'});return out;
}
function purchaseForm(c){openModal('<p class="eyebrow">NOVO LANÇAMENTO</p><h3>'+esc(c.name)+'</h3><form id="purchaseForm" class="form-grid"><label>Data<input name="date" type="date" required value="'+localDateInputValue()+'"></label><label>Valor (R$)<input name="amount" type="number" min="0.01" step="0.01" required></label><label class="span-all">Descrição<input name="description" required placeholder="Ex.: almoço, marmitex..."></label><label class="span-all">Observações<input name="notes"></label><div class="modal-actions span-all"><button type="button" class="secondary" id="cancelPurchase">Cancelar</button><button class="primary">Salvar compra</button></div></form>',false);$('#cancelPurchase').onclick=()=>clientProfile(c.id);$('#purchaseForm').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target),d=new Date(f.get('date')+'T12:00:00');const amount=Number(f.get('amount')),credit=Number(c.credit_balance||0),used=Math.min(amount,credit),r=await sb.from('purchases').insert({id:'PUR'+Date.now(),client_id:c.id,client_name:c.name,purchased_at:d.toISOString(),month_label:d.toLocaleDateString('pt-BR',{month:'long'}),description:f.get('description'),amount,paid:used>=amount-0.001,paid_accumulated:used,notes:f.get('notes')||null,archived:false});if(r.error){toast(r.error.message);return}if(used>0){const cu=await sb.from('clients').update({credit_balance:Number((credit-used).toFixed(2))}).eq('id',c.id);if(cu.error){toast('Compra salva, mas não foi possível abater o crédito: '+cu.error.message);return}}await loadAll();clientProfile(c.id);toast('Compra registrada no histórico.')}}
function clientPaymentForm(c){
 const balance=openBalance(c.id);
 openModal('<p class="eyebrow">RECEBIMENTO MANUAL</p><h3>Registrar pagamento · '+esc(c.name)+'</h3><p class="muted">Saldo pendente: <strong>'+money(balance)+'</strong>. O pagamento abate primeiro as compras do período mais recente, depois as dívidas antigas. O excedente vira crédito.</p><form id="clientPaymentForm" class="form-grid"><label>Data do recebimento<input name="date" type="date" required value="'+localDateInputValue()+'"></label><label>Forma de pagamento<select name="method" required><option value="dinheiro">Dinheiro</option><option value="pix">Pix</option><option value="cartao">Cartão</option><option value="transferencia">Transferência</option><option value="outro">Outro</option></select></label><label class="span-all">Valor recebido (R$)<input name="amount" type="number" min="0.01" step="0.01" required placeholder="0,00"></label><label class="span-all">Observação<input name="notes" placeholder="Opcional"></label><div class="modal-actions span-all"><button type="button" class="secondary" id="cancelClientPayment">Cancelar</button><button class="primary">Salvar pagamento</button></div></form>',false);
 $('#cancelClientPayment').onclick=()=>clientProfile(c.id);
 $('#clientPaymentForm').onsubmit=async e=>{
  e.preventDefault();
  const form=e.currentTarget,fd=new FormData(form),amount=Number(fd.get('amount'));
  if(!Number.isFinite(amount)||amount<=0){toast('Informe um valor válido.');return}
  const btn=form.querySelector('button.primary');btn.disabled=true;btn.textContent='Registrando...';
  try{
   let remaining=Number(amount.toFixed(2));const distribution=[];
   const periodKey=value=>{const d=new Date(value||0);return Number.isNaN(d.getTime())?'':d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')};
   const allActive=purchases.filter(x=>x.client_id===c.id&&!x.archived),periods=allActive.map(x=>periodKey(x.purchased_at||x.created_at)).filter(Boolean).sort(),activePeriod=periods[periods.length-1]||'';
   const monthItems=allActive.filter(x=>periodKey(x.purchased_at||x.created_at)===activePeriod).sort((a,b)=>new Date(a.purchased_at||a.created_at)-new Date(b.purchased_at||b.created_at));
   const oldDebts=legacy.filter(x=>x.client_id===c.id).sort((a,b)=>new Date(a.created_at)-new Date(b.created_at));
   const otherPurchases=allActive.filter(x=>periodKey(x.purchased_at||x.created_at)!==activePeriod).sort((a,b)=>new Date(a.purchased_at||a.created_at)-new Date(b.purchased_at||b.created_at));
   const items=[...monthItems.map(row=>({kind:'purchase',row})),...oldDebts.map(row=>({kind:'legacy',row})),...otherPurchases.map(row=>({kind:'purchase',row}))];
   for(const item of items){
    if(remaining<=0.001)break;
    const original=item.kind==='purchase'?Number(item.row.amount):Number(item.row.original_amount),paid=Number(item.row.paid_accumulated||0),due=Math.max(0,original-paid);if(due<=0.001)continue;
    const applied=Number(Math.min(due,remaining).toFixed(2)),nextPaid=Number((paid+applied).toFixed(2)),table=item.kind==='purchase'?'purchases':'legacy_debts';
    const patch=item.kind==='purchase'?{paid_accumulated:nextPaid,paid:nextPaid>=original-0.001}:{paid_accumulated:nextPaid};
    const updated=await sb.from(table).update(patch).eq('id',item.row.id);if(updated.error)throw new Error('Falha ao atualizar lançamento: '+updated.error.message);
    distribution.push((item.kind==='purchase'?(isCurrentMonth(item.row.purchased_at||item.row.created_at)?'Compra do mês ':'Compra anterior '):'Dívida antiga ')+item.row.id+': '+money(applied));
    remaining=Number((remaining-applied).toFixed(2));
   }
   if(remaining>0.001){
    const currentCredit=Number(c.credit_balance||0),newCredit=Number((currentCredit+remaining).toFixed(2));
    const creditUpdate=await sb.from('clients').update({credit_balance:newCredit}).eq('id',c.id);
    if(creditUpdate.error)throw new Error('Não foi possível guardar o crédito excedente: '+creditUpdate.error.message);
    distribution.push('Crédito para próximos lançamentos: '+money(remaining));remaining=0;
   }
   const date=new Date(fd.get('date')+'T12:00:00');
   const method=fd.get('method'),notes=[ 'Forma: '+({dinheiro:'Dinheiro',pix:'Pix',cartao:'Cartão',transferencia:'Transferência',outro:'Outro'}[method]),fd.get('notes')].filter(Boolean).join(' · ');
   const saved=await sb.from('payments').insert({id:'PAY'+Date.now(),client_id:c.id,client_name:c.name,paid_at:date.toISOString(),amount:Number(amount.toFixed(2)),notes,distribution_text:distribution.join(' | ')});
   if(saved.error)throw new Error('Os lançamentos foram atualizados, mas o histórico do pagamento não foi salvo: '+saved.error.message);
   await loadAll();clientProfile(c.id);toast('Pagamento de '+money(amount)+' registrado com sucesso.');
  }catch(error){toast(error.message);btn.disabled=false;btn.textContent='Salvar pagamento';await loadAll()}
 };
}
async function chargeForm(c){
 const bal=openBalance(c.id);
 if(!c.email){toast('Cadastre o e-mail do cliente.');return}
 if(bal<=0){toast('Cliente sem saldo pendente.');return}
 openModal('<p class="eyebrow">COBRANÇA DIGITAL</p><h3>Enviar cobrança para '+esc(c.name)+'</h3><div class="profile-stat" style="margin:18px 0"><span>Saldo pendente atual</span><strong>'+money(bal)+'</strong></div><p class="muted">O cliente receberá um e-mail com uma mensagem completa e um link seguro. Ao abrir, ele poderá escolher quanto deseja pagar, seja uma parte ou o valor total.</p><p class="muted">E-mail de destino: <strong>'+esc(c.email)+'</strong></p><div class="modal-actions"><button type="button" class="secondary" id="cancelCharge">Voltar</button><button class="primary" id="sendChargeNow">Enviar cobrança</button></div>',false);
 $('#cancelCharge').onclick=()=>clientProfile(c.id);
 $('#sendChargeNow').onclick=async()=>{
  const btn=$('#sendChargeNow');btn.disabled=true;btn.textContent='Enviando...';
  try{
   const {data:{session}}=await sb.auth.getSession();
   const r=await fetch(SUPABASE_URL+'/functions/v1/create-payment',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+session.access_token,'apikey':SUPABASE_ANON_KEY},body:JSON.stringify({client_id:c.id,description:'Saldo de fiado - '+c.name})});
   const d=await r.json();if(!r.ok)throw new Error(d.error||'Falha ao enviar a cobrança.');
   closeModal();toast('Cobrança enviada para '+c.email);
  }catch(err){toast(err.message);btn.disabled=false;btn.textContent='Enviar cobrança'}
 };
}
function companyProfile(id){
 const c=companies.find(x=>x.id===id);if(!c)return;
 const credit=Number(c.credit_balance||0);
 const a=consumptions.filter(x=>x.company_id===id);
 const names=[...new Set([...a.map(x=>x.person_name),...companyMembers.filter(x=>x.company_id===id).map(x=>x.person_name)].filter(Boolean))].sort((x,y)=>x.localeCompare(y,'pt-BR'));
 const total=a.reduce((s,x)=>s+Number(x.amount||0),0);
 const currentPeriodPayments=companyCurrentPeriodPayments(id);
 const received=a.reduce((s,x)=>s+Number(x.paid_accumulated||0),0);
 const pending=a.reduce((s,x)=>s+Math.max(0,Number(x.amount)-Number(x.paid_accumulated||0)),0);
 let h='<div class="profile-head"><div><p class="eyebrow">PERFIL DA EMPRESA</p><h3>'+esc(c.name)+'</h3><p>Consulte cada pessoa e abra seu histórico individual de consumo.</p></div></div><div class="profile-stats"><article class="profile-stat"><span>Consumo total</span><strong>'+money(total)+'</strong></article><article class="profile-stat"><span>Recebido</span><strong>'+money(received)+'</strong></article><article class="profile-stat"><span>Em aberto</span><strong>'+money(pending)+'</strong></article><article class="profile-stat"><span>Pessoas</span><strong>'+names.length+'</strong></article><article class="profile-stat"><span>Lançamentos</span><strong>'+a.length+'</strong></article></div><div class="profile-actions"><button class="secondary" id="editCompanyEmail">Editar e-mail</button><button class="secondary" id="companyPerson">+ Vincular pessoa</button><button class="primary" id="companyUse">+ Registrar consumo</button><button class="secondary" id="companyCash">Registrar pagamento manual</button><button class="primary" id="companySettle">Quitar e zerar período</button><button class="primary" id="companyCharge">Enviar cobrança por e-mail</button><button class="secondary" id="companyPng">↓ Gerar relatório PDF</button></div><p class="muted">E-mail de cobrança: <strong>'+esc(c.email||'Não cadastrado')+'</strong></p><div class="profile-section"><div class="section-heading"><div><p class="eyebrow">CADASTRO DA EMPRESA</p><h4>Pessoas vinculadas</h4></div><span class="muted">Clique em uma pessoa para abrir os detalhes</span></div><div class="company-people-list">';
 names.forEach((n,i)=>{
  const rows=a.filter(x=>x.person_name===n);
  const sum=rows.reduce((s,x)=>s+Number(x.amount||0),0);
  h+='<button type="button" class="company-person-row" data-person-index="'+i+'"><span class="avatar">'+esc(n.split(/\\s+/).slice(0,2).map(x=>x[0]||'').join('').toUpperCase())+'</span><span class="company-person-info"><b>'+esc(n)+'</b><small>'+rows.length+' consumos registrados</small></span><strong>'+money(sum)+'</strong><span class="person-open">Abrir →</span></button>';
 });
 if(!names.length)h+='<div class="empty">Nenhuma pessoa vinculada ou com consumo registrado.</div>';
 h+='</div></div><div class="profile-section"><div class="section-heading"><div><p class="eyebrow">FINANCEIRO</p><h4>Pagamentos recebidos</h4></div></div><div class="company-person-history">';
 const cp=currentPeriodPayments.slice().sort((x,y)=>new Date(y.paid_at||y.created_at)-new Date(x.paid_at||x.created_at));
 cp.forEach(p=>{h+='<div class="timeline-row"><div class="timeline-icon payment-icon">✓</div><div class="timeline-main"><b>Pagamento recebido · '+(p.method==='quitacao_integral'?'Quitação integral':p.method==='dinheiro'?'Dinheiro':p.method==='pix'?'Pix':p.method==='cartao'?'Cartão':p.method==='transferencia'?'Transferência':'Mercado Pago')+'</b><small>'+dateFmt(p.paid_at||p.created_at)+(p.notes?' · '+esc(p.notes.startsWith('Quitação integral do período. Histórico arquivado:')?'Histórico anterior arquivado neste pagamento':p.notes):'')+'</small></div><div class="timeline-value green-text">'+money(p.amount)+'</div></div>'});
 if(!cp.length)h+='<div class="empty">Nenhum pagamento registrado para esta empresa.</div>';
 h+='</div></div>';
 const cashRequests=paymentRequests.filter(x=>x.company_id===id&&x.status==='cash_pending').sort((x,y)=>new Date(y.created_at)-new Date(x.created_at));
 h+='<div class="profile-credit">Saldo disponível para próximos lançamentos: <strong>'+money(credit)+'</strong></div><div class="profile-section"><div class="section-heading"><div><p class="eyebrow">AGUARDANDO RECEBIMENTO</p><h4>Solicitações de pagamento em dinheiro</h4></div><span class="muted">'+cashRequests.length+' pendente(s)</span></div><div class="company-person-history">';
 if(cashRequests.length){cashRequests.forEach(r=>{h+='<div class="timeline-row"><div class="timeline-icon purchase-icon">R$</div><div class="timeline-main"><b>Solicitação de '+esc(r.client_name||c.name)+'</b><small>'+dateFmt(r.created_at)+' · Aguardando recebimento no caixa</small></div><div class="timeline-value">'+money(r.amount)+'</div><button type="button" class="primary" data-confirm-cash="'+esc(r.id)+'">Confirmar recebimento</button></div>'})}
 else h+='<div class="empty">Nenhuma solicitação aguardando confirmação.</div>';
 h+='</div></div>';
 openModal(h,true);
 $('#modalContent').querySelectorAll('[data-confirm-cash]').forEach(btn=>btn.onclick=()=>confirmCompanyCashRequest(btn.dataset.confirmCash,id));
 $('#editCompanyEmail').onclick=()=>{const email=prompt('E-mail da empresa para receber cobranças:',c.email||'');if(email===null)return;sb.from('companies').update({email:email.trim()||null}).eq('id',id).then(r=>{if(r.error)toast(r.error.message);else loadAll().then(()=>companyProfile(id))})};
 $('#companyCharge').onclick=()=>companyChargeForm(c);
 $('#companyCash').onclick=()=>companyCashForm(c);
 $('#companySettle').onclick=()=>settleCompanyAccount(c);
 $('#companyPerson').onclick=()=>{const n=prompt('Nome da pessoa');if(!n)return;const r=prompt('ID do cliente cadastrado (opcional)')||null;sb.from('company_members').insert({id:'MEM'+Date.now(),company_id:id,client_id:r,person_name:n.trim(),active:true}).then(x=>{if(x.error)toast(x.error.message);else loadAll().then(()=>companyProfile(id))})};
 $('#companyUse').onclick=()=>companyConsumptionForm(c);
 $('#companyPng').onclick=()=>{
  const rows=a.slice().sort((u,v)=>String(u.period||'').localeCompare(String(v.period||''))||String(u.person_name||'').localeCompare(String(v.person_name||''),'pt-BR'));
  const total=rows.reduce((s,z)=>s+Number(z.amount||0),0),received=rows.reduce((s,z)=>s+Number(z.paid_accumulated||0),0),balance=Math.max(0,total-received);
  const paymentsForCompany=companyPayments.filter(p=>p.company_id===id).sort((u,v)=>new Date(v.paid_at||v.created_at)-new Date(u.paid_at||u.created_at));
  const fmtDate=v=>v?dateFmt(v):'—',fmtMoney=v=>money(Number(v||0));
  const people=names.map(n=>{const list=rows.filter(z=>z.person_name===n);return{name:n,items:list,total:list.reduce((s,z)=>s+Number(z.amount||0),0),paid:list.reduce((s,z)=>s+Number(z.paid_accumulated||0),0),balance:list.reduce((s,z)=>s+Math.max(0,Number(z.amount)-Number(z.paid_accumulated||0)),0)}}).sort((u,v)=>v.balance-u.balance);
  const peopleRows=people.map(p=>'<tr><td><b>'+esc(p.name)+'</b><small>'+p.items.length+' consumo(s)</small></td><td class="num">'+fmtMoney(p.total)+'</td><td class="num paid">'+fmtMoney(p.paid)+'</td><td class="num '+(p.balance>0?'due':'paid')+'">'+fmtMoney(p.balance)+'</td></tr>').join('');
  const detailRows=rows.map(z=>{const due=Math.max(0,Number(z.amount)-Number(z.paid_accumulated||0));return '<tr><td>'+fmtDate(z.period||z.created_at)+'</td><td>'+esc(z.person_name||'—')+'</td><td>'+esc(z.notes||'Consumo')+'</td><td class="num">'+fmtMoney(z.amount)+'</td><td class="num paid">'+fmtMoney(z.paid_accumulated)+'</td><td class="num '+(due>0?'due':'paid')+'">'+fmtMoney(due)+'</td></tr>'}).join('');
  const paymentRows=paymentsForCompany.map(p=>'<tr><td>'+fmtDate(p.paid_at||p.created_at)+'</td><td>'+esc(p.method==='mercado_pago'?'Mercado Pago':p.method==='dinheiro'?'Dinheiro':p.method||'Pagamento')+'</td><td>'+esc(p.notes||'—')+'</td><td class="num paid">'+fmtMoney(p.amount)+'</td></tr>').join('');
  const win=window.open('','_blank');if(!win){toast('Permita pop-ups para gerar o relatório.');return}
  const report='<html lang="pt-BR"><head><meta charset="utf-8"><title>Relatório - '+esc(c.name)+'</title><style>'+
  '*{box-sizing:border-box}body{margin:0;background:#f4eee8;color:#34251e;font:13px Arial,sans-serif}.sheet{width:210mm;min-height:297mm;margin:18px auto;padding:18mm;background:#fff;box-shadow:0 4px 24px #0001}.hero{background:#60331f;color:#fff;padding:26px 30px;border-radius:15px}.eyebrow{font-size:10px;letter-spacing:2px;color:#f2c18f;font-weight:bold}.hero h1{font-size:26px;margin:9px 0}.hero p{margin:5px 0;color:#f5e5d9}.meta{display:flex;justify-content:space-between;gap:20px;font-size:11px;color:#f5e5d9;margin-top:18px}.cards{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin:20px 0}.card{padding:15px;border:1px solid #eaded4;border-radius:12px;background:#fffaf5}.card span{display:block;color:#887568;font-size:10px;text-transform:uppercase;letter-spacing:.7px}.card strong{display:block;font-size:20px;margin-top:8px;color:#60331f}.card.balance{background:#fff0e7;border-color:#edc6ae}.section{margin-top:24px}.section h2{font-size:15px;margin:0 0 10px;color:#60331f}.section p{font-size:11px;color:#806f64;margin:-3px 0 10px}table{width:100%;border-collapse:collapse;font-size:10px}th{text-align:left;background:#f5e9df;color:#76513e;padding:9px 8px;font-size:9px;text-transform:uppercase;letter-spacing:.4px}td{padding:9px 8px;border-bottom:1px solid #eee5de;vertical-align:top}td small{display:block;color:#958477;margin-top:3px}.num{text-align:right;white-space:nowrap}.paid{color:#39754c}.due{color:#b34c2d;font-weight:bold}.empty{text-align:center;color:#8b7b70;padding:18px}.footer{border-top:1px solid #eaded4;margin-top:28px;padding-top:12px;color:#927f72;font-size:9px;display:flex;justify-content:space-between}.note{margin-top:18px;padding:12px;background:#faf4ee;border-radius:9px;color:#806f64;font-size:10px;line-height:1.5}@page{size:A4;margin:0}@media print{body{background:#fff}.sheet{width:auto;min-height:0;margin:0;padding:15mm;box-shadow:none}.section{break-inside:avoid}tr{break-inside:avoid}}</style></head><body><main class="sheet>'+
  '<header class="hero"><div class="eyebrow">RESTAURANTE DO RILDO · CONTROLE FINANCEIRO</div><h1>Relatório da conta empresarial</h1><p>'+esc(c.name)+'</p><div class="meta"><span>Gerado em '+new Date().toLocaleString('pt-BR')+'</span><span>'+rows.length+' lançamento(s) · '+people.length+' pessoa(s)</span></div></header>'+
  '<section class="cards"><div class="card"><span>Consumo total</span><strong>'+fmtMoney(total)+'</strong></div><div class="card"><span>Já recebido</span><strong class="paid">'+fmtMoney(received)+'</strong></div><div class="card balance"><span>Saldo em aberto</span><strong class="due">'+fmtMoney(balance)+'</strong></div></section>'+
  '<section class="section"><h2>Resumo por pessoa</h2><p>Veja quanto cada pessoa consumiu, quanto já foi pago e o saldo restante.</p><table><thead><tr><th>Pessoa</th><th class="num">Consumo</th><th class="num">Recebido</th><th class="num">Em aberto</th></tr></thead><tbody>'+(peopleRows||'<tr><td colspan="4" class="empty">Nenhum consumo registrado.</td></tr>')+'</tbody></table></section>'+
  '<section class="section"><h2>Detalhamento dos consumos</h2><p>Todos os lançamentos vinculados à empresa, organizados por data e pessoa.</p><table><thead><tr><th>Data</th><th>Pessoa</th><th>Descrição / observação</th><th class="num">Valor</th><th class="num">Pago</th><th class="num">Saldo</th></tr></thead><tbody>'+(detailRows||'<tr><td colspan="6" class="empty">Nenhum consumo registrado.</td></tr>')+'</tbody></table></section>'+
  '<section class="section"><h2>Histórico de pagamentos</h2><p>Recebimentos registrados para esta conta empresarial.</p><table><thead><tr><th>Data</th><th>Forma</th><th>Observação</th><th class="num">Valor recebido</th></tr></thead><tbody>'+(paymentRows||'<tr><td colspan="4" class="empty">Nenhum pagamento registrado.</td></tr>')+'</tbody></table></section>'+
  '<div class="note">Os valores são calculados com base nos consumos e pagamentos registrados até a data de geração. O saldo em aberto corresponde ao consumo total menos os valores já pagos nos lançamentos.</div><footer class="footer"><span>Documento de conferência · Restaurante do Rildo</span><span>Conta empresarial</span></footer></main><script>window.onload=()=>setTimeout(()=>window.print(),350)<\/script></body></html>';
  win.document.open();win.document.write(report);win.document.close();
 };
 $('#modalContent').querySelectorAll('[data-person-index]').forEach(btn=>btn.onclick=()=>companyPersonProfile(id,names[Number(btn.dataset.personIndex)]));
}
async function companyChargeForm(c){
 const pending=consumptions.filter(x=>x.company_id===c.id).reduce((s,x)=>s+Math.max(0,Number(x.amount)-Number(x.paid_accumulated||0)),0);
 if(!c.email){toast('Cadastre o e-mail da empresa primeiro.');return}
 if(pending<=0){toast('Esta empresa não possui saldo pendente.');return}
 openModal('<p class="eyebrow">COBRANÇA EMPRESARIAL</p><h3>Enviar cobrança para '+esc(c.name)+'</h3><div class="profile-stat" style="margin:18px 0"><span>Saldo pendente</span><strong>'+money(pending)+'</strong></div><p class="muted">O e-mail terá um link para a empresa escolher o valor e a forma de pagamento: Mercado Pago ou dinheiro diretamente no restaurante.</p><p class="muted">Destino: <strong>'+esc(c.email)+'</strong></p><div class="modal-actions"><button class="secondary" id="cancelCompanyCharge">Voltar</button><button class="primary" id="sendCompanyCharge">Enviar e-mail</button></div>',false);
 $('#cancelCompanyCharge').onclick=()=>companyProfile(c.id);
 $('#sendCompanyCharge').onclick=async()=>{const btn=$('#sendCompanyCharge');btn.disabled=true;btn.textContent='Enviando...';try{const {data:{session}}=await sb.auth.getSession();const r=await fetch(SUPABASE_URL+'/functions/v1/create-company-payment',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+session.access_token,'apikey':SUPABASE_ANON_KEY},body:JSON.stringify({company_id:c.id,description:'Consumo empresarial - '+c.name})});const d=await r.json();if(!r.ok)throw new Error(d.error||'Não foi possível enviar o e-mail.');closeModal();toast('Cobrança enviada para '+d.email)}catch(e){toast(e.message);btn.disabled=false;btn.textContent='Enviar e-mail'}};
}
function companyCashForm(c){
 const balance=consumptions.filter(x=>x.company_id===c.id).reduce((s,x)=>s+Math.max(0,Number(x.amount)-Number(x.paid_accumulated||0)),0);
 if(balance<=0){toast('Esta empresa não possui saldo pendente.');return}
 openModal('<p class="eyebrow">RECEBIMENTO EM DINHEIRO</p><h3>Registrar pagamento · '+esc(c.name)+'</h3><p class="muted">Saldo pendente: <strong>'+money(balance)+'</strong>. O valor recebido será abatido dos consumos mais antigos.</p><form id="companyCashForm" class="form-grid"><label>Forma de pagamento<select name="method" required><option value="dinheiro">Dinheiro</option><option value="pix">Pix</option><option value="cartao">Cartão</option><option value="transferencia">Transferência</option><option value="outro">Outro</option></select></label><label>Valor recebido (R$)<input name="amount" type="number" min="0.01" max="'+balance.toFixed(2)+'" step="0.01" required></label><label class="span-all">Observação<input name="notes" placeholder="Opcional"></label><div class="modal-actions span-all"><button type="button" class="secondary" id="cancelCompanyCash">Cancelar</button><button class="primary">Confirmar recebimento</button></div></form>',false);
 $('#cancelCompanyCash').onclick=()=>companyProfile(c.id);
 $('#companyCashForm').onsubmit=async e=>{e.preventDefault();const fd=new FormData(e.target),amount=Number(fd.get('amount'));if(!(amount>0)||amount>balance+0.001){toast('Informe um valor dentro do saldo pendente.');return}
 let remaining=Number(amount.toFixed(2));const rows=consumptions.filter(x=>x.company_id===c.id).sort((x,y)=>new Date(x.period||x.created_at)-new Date(y.period||y.created_at));
 for(const item of rows){if(remaining<=0)break;const due=Math.max(0,Number(item.amount)-Number(item.paid_accumulated||0));if(!due)continue;const applied=Math.min(due,remaining);const up=await sb.from('company_consumptions').update({paid_accumulated:Number(item.paid_accumulated||0)+applied}).eq('id',item.id);if(up.error){toast('Erro ao atualizar consumo: '+up.error.message);return}remaining=Number((remaining-applied).toFixed(2))}
 const ins=await sb.from('company_payments').insert({id:'CASH'+Date.now(),company_id:c.id,company_name:c.name,paid_at:new Date().toISOString(),amount:Number(amount.toFixed(2)),method:fd.get('method'),notes:fd.get('notes')||'Pagamento manual'});
 if(ins.error){toast('O saldo foi atualizado, mas o histórico do pagamento falhou: '+ins.error.message);return}
 await loadAll();companyProfile(c.id);toast('Pagamento em dinheiro registrado.');
 };
}
async function confirmCompanyCashRequest(requestId,companyId){
 const request=paymentRequests.find(x=>x.id===requestId&&x.company_id===companyId&&x.status==='cash_pending');
 if(!request){toast('Esta solicitação não está mais pendente. Atualize o painel.');return}
 const amount=Number(request.metadata?.chosen_amount??request.amount);
 if(!(amount>0)){toast('Valor da solicitação inválido.');return}
 if(!confirm('Confirma que recebeu '+money(amount)+' em dinheiro da empresa?'))return;
 const btn=$('[data-confirm-cash="'+requestId+'"]');if(btn){btn.disabled=true;btn.textContent='Confirmando...'}
 try{
  const {data:{session}}=await sb.auth.getSession();
  const response=await fetch(SUPABASE_URL+'/functions/v1/confirm-cash-payment',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+session.access_token,'apikey':SUPABASE_ANON_KEY},body:JSON.stringify({request_id:requestId})});
  const result=await response.json();if(!response.ok)throw new Error(result.error||'Não foi possível confirmar o recebimento.');
  await loadAll();companyProfile(companyId);toast('Recebimento de '+money(amount)+' confirmado.');
 }catch(error){toast(error.message);if(btn){btn.disabled=false;btn.textContent='Confirmar recebimento'}}
}
async function settleCompanyAccount(c){
 const rows=consumptions.filter(x=>x.company_id===c.id).slice();
 const pending=rows.reduce((sum,x)=>sum+Math.max(0,Number(x.amount)-Number(x.paid_accumulated||0)),0);
 if(!rows.length){toast('Não há lançamentos para encerrar nesta empresa.');return}
 const archive={type:'company_period_settlement_archive',company_id:c.id,company_name:c.name,archived_at:new Date().toISOString(),items:rows.map(x=>({id:x.id,person_name:x.person_name,period:x.period,description:x.description,notes:x.notes,amount:Number(x.amount||0),paid_accumulated:Number(x.paid_accumulated||0)})),payments:companyCurrentPeriodPayments(c.id).map(p=>({id:p.id,paid_at:p.paid_at||p.created_at,amount:Number(p.amount||0),method:p.method,notes:p.notes}))};
 const msg='Confirma a quitação integral de '+money(pending)+' da empresa '+c.name+'? Os lançamentos atuais serão removidos da tela para iniciar um novo período. Um resumo do histórico anterior ficará guardado no registro deste pagamento.';
 if(!confirm(msg))return;
 const btn=$('#companySettle');if(btn){btn.disabled=true;btn.textContent='Processando...'}
 try{
  {
   const ins=await sb.from('company_payments').insert({id:'SET'+Date.now(),company_id:c.id,company_name:c.name,paid_at:new Date().toISOString(),amount:Number(pending.toFixed(2)),method:'quitacao_integral',notes:'Quitação integral do período. Histórico arquivado: '+JSON.stringify(archive)});
   if(ins.error)throw new Error('Não foi possível registrar o pagamento: '+ins.error.message);
  }
  const del=await sb.from('company_consumptions').delete().eq('company_id',c.id);
  if(del.error)throw new Error('O pagamento foi registrado, mas não foi possível limpar os lançamentos: '+del.error.message);
  await loadAll();page('companyArchives');toast('Empresa quitada. Período zerado e histórico salvo em Histórico empresas.');
 }catch(error){toast(error.message);if(btn){btn.disabled=false;btn.textContent='Quitar e zerar período'}await loadAll()}
}
function companyPersonProfile(companyId,personName){
 const company=companies.find(x=>x.id===companyId);if(!company)return;
 const rows=consumptions.filter(x=>x.company_id===companyId&&x.person_name===personName).sort((x,y)=>new Date(y.period||y.created_at)-new Date(x.period||x.created_at));
 const member=companyMembers.find(x=>x.company_id===companyId&&x.person_name===personName&&x.active!==false);
 const linkedClient=member?.client_id?clients.find(x=>x.id===member.client_id):null;
 const total=rows.reduce((s,x)=>s+Number(x.amount||0),0);
 let h='<div class="profile-head"><div><p class="eyebrow">HISTÓRICO INDIVIDUAL · '+esc(company.name)+'</p><h3>'+esc(personName)+'</h3><p>Todos os consumos desta pessoa vinculados à empresa.</p></div></div><div class="profile-stats"><article class="profile-stat"><span>Total consumido</span><strong>'+money(total)+'</strong></article><article class="profile-stat"><span>Quantidade de consumos</span><strong>'+rows.length+'</strong></article><article class="profile-stat"><span>Último consumo</span><strong>'+(rows.length?dateFmt(rows[0].period||rows[0].created_at):'—')+'</strong></article></div><div class="profile-actions"><button class="secondary" id="backCompanyProfile">← Voltar para empresa</button>'+(linkedClient?'<button class="primary" id="openLinkedClient">Abrir ficha do cliente</button>':'')+'</div><div class="profile-section"><div class="section-heading"><div><p class="eyebrow">MOVIMENTAÇÕES</p><h4>Consumos registrados</h4></div></div><div class="company-person-history">';
 rows.forEach(r=>{h+='<div class="timeline-row"><div class="timeline-icon purchase-icon">＋</div><div class="timeline-main"><b>'+esc(r.description||r.notes||'Consumo na empresa')+'</b><small>'+dateFmt(r.period||r.created_at)+(r.notes&&r.description?' · '+esc(r.notes):'')+'</small></div><div class="timeline-value">'+money(r.amount)+'</div></div>'});
 if(!rows.length)h+='<div class="empty">Ainda não há consumos registrados para esta pessoa.</div>';
 h+='</div></div>';
 openModal(h,true);
 $('#backCompanyProfile').onclick=()=>companyProfile(companyId);
 if(linkedClient)$('#openLinkedClient').onclick=()=>clientProfile(linkedClient.id);
}
$('#companiesList').addEventListener('click',e=>{const b=e.target.closest('[data-company]');if(b)companyProfile(b.dataset.company)});
$('#exportBtn').onclick=()=>{const data=[['Data','Cliente','Descrição','Valor','Recebido','Saldo'],...purchases.map(p=>[p.purchased_at,p.client_name,p.description||p.location,p.amount,p.paid_accumulated,Math.max(0,Number(p.amount)-Number(p.paid_accumulated||0))])];const csv=data.map(r=>r.map(v=>'"'+String(v??'').replaceAll('"','""')+'"').join(';')).join('\n');const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}));a.download='historico-fiados.csv';a.click();URL.revokeObjectURL(a.href)};

async function sendAllCharges(){
 const jobs=[];
 clients.filter(c=>c.active!==false&&c.email&&openBalance(c.id)>0).forEach(c=>jobs.push({type:'client',id:c.id,name:c.name}));
 companies.filter(c=>c.active!==false&&c.email).forEach(c=>{const amount=consumptions.filter(x=>x.company_id===c.id).reduce((s,x)=>s+Math.max(0,Number(x.amount)-Number(x.paid_accumulated||0)),0);if(amount>0)jobs.push({type:'company',id:c.id,name:c.name})});
 if(!jobs.length){toast('Não há cobranças com saldo e e-mail cadastrado.');return}
 if(!confirm('Enviar '+jobs.length+' cobrança(s) por e-mail para clientes e empresas?'))return;
 const btn=$('#sendAllCharges'),status=$('#bulkChargeStatus');btn.disabled=true;let sent=0,failed=[];
 for(const job of jobs){
  try{const {data:{session}}=await sb.auth.getSession();const endpoint=job.type==='company'?'create-company-payment':'create-payment';const body=job.type==='company'?{company_id:job.id,description:'Saldo pendente - '+job.name}:{client_id:job.id,description:'Saldo pendente - '+job.name};const r=await fetch(SUPABASE_URL+'/functions/v1/'+endpoint,{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+session.access_token,'apikey':SUPABASE_ANON_KEY},body:JSON.stringify(body)});const data=await r.json();if(!r.ok)throw new Error(data.error||'Falha no envio');sent++}
  catch(e){failed.push(job.name+': '+e.message)}
  status.textContent='Processando '+(sent+failed.length)+' de '+jobs.length+' · enviados '+sent+' · falhas '+failed.length;
 }
 btn.disabled=false;status.textContent='Concluído: '+sent+' enviado(s), '+failed.length+' falha(s). Cadastros sem e-mail não foram incluídos.';toast('Cobranças em lote: '+sent+' enviadas, '+failed.length+' falhas.');if(failed.length)alert('Não foi possível enviar para:\n'+failed.join('\n'));
}
window.addEventListener('beforeunload',()=>{if(realtimeChannel)sb.removeChannel(realtimeChannel);if(refreshTimer)clearInterval(refreshTimer);if(realtimeRefreshTimer)clearTimeout(realtimeRefreshTimer)});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!$('#appView').classList.contains('hidden'))loadAll()});
$('#refreshBtn').onclick=()=>loadAll();$('#sendAllCharges').onclick=sendAllCharges;
$('#quickPurchase').onclick=()=>quickConsumptionForm();
function quickConsumptionForm(){
 openModal('<p class="eyebrow">REGISTRAR CONSUMO</p><h3>Quem realizou o consumo?</h3><form id="quickConsumptionForm" class="form-grid"><label class="span-all">Tipo de cadastro<select id="quickKind"><option value="client">Cliente individual</option><option value="company">Empresa</option></select></label><label class="span-all" id="quickTargetLabel">Cliente<select id="quickTarget" required><option value="">Selecione...</option>'+clients.filter(c=>c.active).map(c=>'<option value="'+esc(c.id)+'">'+esc(c.name)+'</option>').join('')+'</select></label><div class="modal-actions span-all"><button type="button" class="secondary" id="cancelQuick">Cancelar</button><button class="primary">Continuar</button></div></form>',false);
 const fill=()=>{const kind=$('#quickKind').value,list=kind==='company'?companies.filter(c=>c.active!==false):clients.filter(c=>c.active);$('#quickTargetLabel').innerHTML=(kind==='company'?'Empresa':'Cliente')+'<select id="quickTarget" required><option value="">Selecione...</option>'+list.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.name)+'</option>').join('')+'</select>'};
 $('#quickKind').onchange=fill;$('#cancelQuick').onclick=closeModal;
 $('#quickConsumptionForm').onsubmit=e=>{e.preventDefault();const id=$('#quickTarget').value;if($('#quickKind').value==='company'){const c=companies.find(x=>x.id===id);if(c)companyConsumptionForm(c)}else{const c=clients.find(x=>x.id===id);if(c)purchaseForm(c)}};
}
function companyConsumptionForm(c){
 openModal('<p class="eyebrow">CONSUMO DA EMPRESA</p><h3>'+esc(c.name)+'</h3><p class="muted">Informe a pessoa, a data e o valor. O lançamento ficará na conta da empresa.</p><form id="companyConsumptionForm" class="form-grid"><label class="span-all">Nome da pessoa<input name="person" required placeholder="Quem realizou o consumo?"></label><label>Data<input name="date" type="date" required value="'+localDateInputValue()+'"></label><label>Valor (R$)<input name="amount" type="number" min="0.01" step="0.01" required placeholder="0,00"></label><label class="span-all">Descrição<input name="description" required placeholder="Ex.: almoço, marmitex, bebida..."></label><label class="span-all">Observações<input name="notes" placeholder="Opcional"></label><div class="modal-actions span-all"><button type="button" class="secondary" id="cancelCompanyConsumption">Cancelar</button><button class="primary">Salvar consumo</button></div></form>',false);
 $('#cancelCompanyConsumption').onclick=()=>companyProfile(c.id);
 $('#companyConsumptionForm').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target),selectedDate=String(f.get('date')||'');if(!/^\d{4}-\d{2}-\d{2}$/.test(selectedDate)){toast('Informe uma data válida.');return}const r=await sb.from('company_consumptions').insert({id:'CON'+Date.now(),company_id:c.id,company_name:c.name,person_name:f.get('person').trim(),period:selectedDate,amount:Number(f.get('amount')),paid_accumulated:0,notes:[f.get('description'),f.get('notes')].filter(Boolean).join(' · ')});if(r.error){toast(r.error.message);return}await loadAll();companyProfile(c.id);toast('Consumo da empresa registrado.')};
}

boot();