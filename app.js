/* Joebz PFRS Ledger - GitHub Pages frontend + Supabase backend
 * All data operations go through Supabase with Row Level Security.
 */
(() => {
  'use strict';
  const cfg = window.JOEBZ_CONFIG || {};
  const configured = /^https:\/\/.+/.test(cfg.SUPABASE_URL || '') &&
    (cfg.SUPABASE_ANON_KEY || '').length > 30 && !String(cfg.SUPABASE_ANON_KEY).includes('PASTE_');
  const client = configured && window.supabase
    ? window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY)
    : null;
  const root = document.getElementById('root');
  const main = root && root.querySelector('main');
  const sidebar = root && root.querySelector('aside');
  if (!root || !main) return;
  const dashboardHTML = main.innerHTML;
  const names = {
    '/':'Dashboard','/businesses':'Businesses','/chart-of-accounts':'Chart of Accounts',
    '/journal-entries':'Journal Entries','/parties':'Parties','/inventory':'Inventory',
    '/locations':'Locations','/transfers':'Stock Transfers','/sales-quotes':'Sales Quotes',
    '/sales-orders':'Sales Orders','/pos':'Point of Sale','/receivables':'Receivables',
    '/purchase-orders':'Purchase Orders','/payables':'Payables','/expenses':'Expenses',
    '/projects':'Projects','/payroll':'Payroll','/journal-book':'Journal Book',
    '/ledger':'Ledger','/financial-statements':'Financial Statements','/reports':'Reports',
    '/user-access':'User Access'
  };
  let currentUser = null;
  let profile = null;
  let rows = [];
  let journalAccounts = [];
  let editingId = null;
  let businesses = [];
  let selectedBusinessId = localStorage.getItem('joebz_selected_business_id') || null;
  let businessMenuOpen = false;
  const selectedBusiness = () => businesses.find(b => b.id === selectedBusinessId) || null;
  const $ = (sel, el=document) => el.querySelector(sel);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const money = v => new Intl.NumberFormat('en-PH',{style:'currency',currency:'PHP'}).format(Number(v||0));
  const route = () => location.hash.replace(/^#/, '') || '/';
  const isAdmin = () => profile?.role === 'admin';
  const notify = (msg, bad=false) => {
    let n=$('#joebz-toast'); if(!n){n=document.createElement('div');n.id='joebz-toast';document.body.append(n)}
    n.textContent=msg; n.className='joebz-toast'+(bad?' is-error':''); n.hidden=false;
    clearTimeout(notify.timer); notify.timer=setTimeout(()=>n.hidden=true,4200);
  };
  function addStyles(){
    if($('#joebz-runtime-style')) return;
    const s=document.createElement('style');s.id='joebz-runtime-style';s.textContent=`
      .joebz-module{padding:30px 28px}.joebz-panel{background:#fff;border:1px solid #e5e7eb;border-radius:14px;padding:20px;box-shadow:0 1px 2px #0f172a08;margin-bottom:18px}
      .joebz-toolbar{display:flex;gap:10px;flex-wrap:wrap;align-items:center;justify-content:space-between;margin:18px 0}
      .joebz-btn{border:0;border-radius:9px;padding:10px 14px;font-weight:600;font-size:13px;cursor:pointer;background:#059669;color:white}.joebz-btn:hover{background:#047857}.joebz-btn.secondary{background:#eef2f7;color:#334155}.joebz-btn.danger{background:#dc2626}.joebz-input,.joebz-select,.joebz-area{width:100%;border:1px solid #cbd5e1;border-radius:8px;padding:10px 11px;background:white;color:#0f172a;font:inherit;font-size:14px}.joebz-field{display:grid;gap:6px;font-size:12px;font-weight:600;color:#475569}.joebz-table-wrap{overflow:auto}.joebz-table{width:100%;border-collapse:collapse;font-size:13px;min-width:680px}.joebz-table th,.joebz-table td{text-align:left;padding:12px;border-bottom:1px solid #e2e8f0;vertical-align:top}.joebz-table th{color:#64748b;font-size:11px;text-transform:uppercase;letter-spacing:.05em;background:#f8fafc}.joebz-empty{padding:30px;text-align:center;color:#64748b}.joebz-notice{background:#fffbeb;border:1px solid #fde68a;color:#92400e;padding:13px 15px;border-radius:10px;font-size:13px;margin:12px 0 18px}.joebz-good{background:#ecfdf5;border:1px solid #a7f3d0;color:#065f46;padding:13px 15px;border-radius:10px;font-size:13px;margin:12px 0 18px}
      .joebz-business-host{position:relative;padding:10px 12px 12px}
      .joebz-business-trigger{width:100%;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;border:1px solid #334155;border-radius:10px;background:#1e293b;color:#f8fafc;text-align:left;cursor:pointer}
      .joebz-business-trigger:hover{background:#263449}
      .joebz-business-kicker{display:block;color:#94a3b8;font-size:10px;letter-spacing:.08em;text-transform:uppercase;margin-bottom:4px}
      .joebz-business-current{display:block;max-width:190px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px;font-weight:700}
      .joebz-business-menu{position:absolute;z-index:950;left:12px;right:12px;top:calc(100% - 8px);padding:6px;background:#1e293b;border:1px solid #334155;border-radius:10px;box-shadow:0 14px 30px #02061755}
      .joebz-business-menu[hidden]{display:none}
      .joebz-business-option{display:block;width:100%;padding:10px 8px;border:0;border-radius:7px;background:transparent;color:#e2e8f0;text-align:left;font:inherit;font-size:13px;cursor:pointer}
      .joebz-business-option:hover{background:#334155}
      .joebz-account-picker{position:fixed;z-index:2100;background:#fff;border:1px solid #cbd5e1;border-radius:12px;padding:10px;box-shadow:0 18px 45px #0f172a33;max-height:min(360px,70vh);display:flex;flex-direction:column;gap:8px}.joebz-account-picker[hidden]{display:none}.joebz-account-picker .joebz-input{flex:0 0 auto}.joebz-account-results{overflow-y:auto;min-height:40px}.joebz-account-option{display:flex;width:100%;flex-direction:column;align-items:flex-start;gap:3px;padding:10px;border:0;border-radius:8px;background:#fff;text-align:left;cursor:pointer}.joebz-account-option:hover,.joebz-account-option:focus{background:#ecfdf5;outline:none}.joebz-account-option-name{font-size:13px;font-weight:700;color:#1e293b}.joebz-account-option-subtype{font-size:11px;color:#64748b}.joebz-account-empty{padding:16px 10px;color:#64748b;font-size:12px;text-align:center}
      .joebz-business-option[aria-current="true"]{color:#34d399}
      .joebz-business-manage{display:block;width:100%;margin-top:4px;padding:10px 8px;border:0;border-top:1px solid #334155;background:transparent;color:#94a3b8;text-align:left;font:inherit;font-size:12px;cursor:pointer}
      .joebz-business-manage:hover{color:#fff}
      .joebz-dashboard{width:100%;max-width:1350px;margin:0 auto;padding:46px 0 36px;box-sizing:border-box}
      .joebz-dashboard-head{margin:4px 0 28px}
      .joebz-dashboard-head h2{font-size:26px;line-height:1.2;font-weight:800;color:#172033}
      .joebz-dashboard-subtitle{margin-top:6px;color:#64748b;font-size:14px}
      .joebz-dashboard-metrics{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:18px;margin-bottom:34px}
      .joebz-metric-card{min-height:112px;padding:22px 22px 18px;background:#fff;border:1px solid #edf0f3;border-radius:17px;box-shadow:0 2px 5px #0f172a08}
      .joebz-metric-label{font-size:12px;font-weight:700;letter-spacing:.035em;color:#64748b;text-transform:uppercase}
      .joebz-metric-value{margin-top:15px;color:#172033;font-size:25px;line-height:1.15;font-weight:800}
      .joebz-dashboard-grid{display:grid;grid-template-columns:minmax(0,1.8fr) minmax(280px,.9fr);gap:24px}
      .joebz-dashboard-card{background:#fff;border:1px solid #edf0f3;border-radius:17px;padding:24px;box-shadow:0 2px 5px #0f172a08;min-height:465px}
      .joebz-dashboard-card h3{font-size:16px;font-weight:700;color:#263244;margin-bottom:20px}
      .joebz-journal-item{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:17px 0;border-bottom:1px solid #f1f5f9}
      .joebz-journal-item:last-child{border-bottom:0}
      .joebz-journal-title{font-size:13px;font-weight:600;color:#334155}
      .joebz-journal-meta{font-size:11px;color:#94a3b8;margin-top:5px}
      .joebz-journal-amount{white-space:nowrap;font-size:13px;font-weight:700;color:#334155}
      .joebz-quick-action{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:15px 0;color:#475569;text-decoration:none;font-size:13px;border-bottom:1px solid #f1f5f9}
      .joebz-quick-action:last-child{border-bottom:0}
      .joebz-quick-action:hover{color:#059669}
      .joebz-dashboard-note{margin-top:16px;color:#94a3b8;font-size:11px;line-height:1.5}
      @media(max-width:1050px){.joebz-dashboard-metrics{grid-template-columns:repeat(2,minmax(0,1fr))}.joebz-dashboard-grid{grid-template-columns:1fr}}
      @media(max-width:640px){.joebz-dashboard-metrics{grid-template-columns:1fr}.joebz-dashboard-head h2{font-size:22px}.joebz-dashboard-card{padding:17px}.joebz-business-current{max-width:190px}}
      .joebz-modal-backdrop{position:fixed;inset:0;background:#0f172a99;z-index:1000;display:grid;place-items:center;padding:18px}.joebz-modal{background:white;border-radius:16px;width:min(720px,100%);max-height:90vh;overflow:auto;padding:22px;box-shadow:0 20px 60px #0003}.joebz-form-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}.joebz-span-2{grid-column:span 2}.joebz-modal-actions{display:flex;justify-content:flex-end;gap:9px;margin-top:20px}.joebz-toast{position:fixed;bottom:20px;right:20px;z-index:1200;background:#0f172a;color:white;padding:12px 16px;border-radius:10px;box-shadow:0 8px 30px #0003;font-size:13px}.joebz-toast.is-error{background:#991b1b}.joebz-auth{min-height:100vh;display:grid;place-items:center;background:#f1f5f9;padding:20px}.joebz-auth-card{width:min(430px,100%);background:white;border:1px solid #e2e8f0;border-radius:18px;padding:28px;box-shadow:0 18px 50px #0f172a12}.joebz-auth-card h1{font-size:24px;font-weight:800;color:#0f172a}.joebz-auth-card p{color:#64748b;font-size:13px;margin:8px 0 20px}.joebz-auth-card form{display:grid;gap:13px}.joebz-auth-card label{display:grid;gap:6px;font-size:12px;font-weight:600;color:#475569}.joebz-auth-error{color:#b91c1c;font-size:12px}.joebz-userbar{position:fixed;right:16px;top:12px;z-index:900;display:flex;align-items:center;gap:10px;font-size:12px;color:#64748b;background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:7px 9px;box-shadow:0 4px 18px #0f172a12}.joebz-inline-actions{display:flex;gap:7px;align-items:center}.joebz-icon-btn{display:inline-grid;place-items:center;width:34px;height:34px;border:1px solid #e2e8f0;border-radius:8px;background:#fff;color:#475569;cursor:pointer}.joebz-icon-btn:hover{background:#f1f5f9;color:#047857}.joebz-icon-btn.danger{color:#dc2626}.joebz-icon-btn.danger:hover{background:#fef2f2;color:#b91c1c}.joebz-icon-btn svg{width:16px;height:16px;stroke:currentColor;fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}.joebz-linkbtn{border:0;background:none;color:#047857;font-weight:600;cursor:pointer}.joebz-module h2{margin-bottom:2px}@media(max-width:640px){.joebz-form-grid{grid-template-columns:1fr}.joebz-span-2{grid-column:span 1}.joebz-panel{padding:14px}.joebz-dashboard{padding:24px 16px}.joebz-module{padding:20px 14px}}
    `;document.head.append(s);
  }
  function authScreen(message='Sign in to access your accounting workspace.'){
    document.body.innerHTML=`<div class="joebz-auth"><section class="joebz-auth-card"><div class="w-10 h-10 rounded-xl bg-emerald-600 text-white grid place-items-center font-bold mb-4">J</div><h1>Joebz PFRS Ledger</h1><p>${esc(message)}</p><form id="login-form"><label>Email address<input class="joebz-input" name="email" type="email" autocomplete="username" required></label><label>Password<input class="joebz-input" name="password" type="password" autocomplete="current-password" required minlength="6"></label><button class="joebz-btn" type="submit">Sign in</button><div id="auth-error" class="joebz-auth-error" role="alert"></div></form><p style="margin-top:18px">Accounts are created by your system administrator. Public sign-up is disabled.</p></section></div>`;
    $('#login-form').addEventListener('submit',async e=>{e.preventDefault();const f=new FormData(e.currentTarget);const b=e.currentTarget.querySelector('button');b.disabled=true;b.textContent='Signing in…';try{const {error}=await client.auth.signInWithPassword({email:f.get('email'),password:f.get('password')});if(error)throw error;location.reload()}catch(err){$('#auth-error').textContent=err.message||'Unable to sign in.'}finally{b.disabled=false;b.textContent='Sign in'}});
  }
  function setupScreen(){document.body.innerHTML=`<div class="joebz-auth"><section class="joebz-auth-card"><div class="w-10 h-10 rounded-xl bg-emerald-600 text-white grid place-items-center font-bold mb-4">J</div><h1>Joebz PFRS Ledger</h1><p>GitHub-hosted frontend is ready. Connect the secure database backend to activate login, records, reports and file storage.</p><div class="joebz-notice">Supabase has not been configured yet. Open <b>supabase-config.js</b> and enter your Supabase Project URL and anon/public key. Do not use a service-role key in browser code.</div><ol style="font-size:13px;color:#475569;line-height:1.9;padding-left:20px"><li>Create a Supabase project.</li><li>Run <b>supabase/schema.sql</b> in the SQL Editor.</li><li>Paste the Project URL and anon key into <b>supabase-config.js</b>.</li><li>Create your first user in Supabase Authentication.</li><li>Promote that account to admin using the SQL instructions in README.</li></ol></section></div>`;}
  async function loadProfile(){const {data,error}=await client.from('profiles').select('id,email,full_name,role,active').eq('id',currentUser.id).maybeSingle();if(error)throw error;if(!data||!data.active)throw new Error('Your account is not active. Ask an administrator.');profile=data;}
  async function loadBusinesses(){
    const {data,error}=await client.from('joebz_businesses')
      .select('id,name,entity_type,accounting_framework,tin')
    if(error)throw error;
    businesses=data||[];
    const businessOrder=['B Computer Sales','A Computer Sales','A Corporation'];
    businesses.sort((a,b)=>{
      const ai=businessOrder.indexOf(a.name),bi=businessOrder.indexOf(b.name);
      return (ai<0?999:ai)-(bi<0?999:bi) || a.name.localeCompare(b.name);
    });
    if(!businesses.length)throw new Error('No businesses were found. Check the joebz_businesses table in Supabase.');
    if(!businesses.some(b=>b.id===selectedBusinessId)){
      selectedBusinessId=businesses[0].id;
      localStorage.setItem('joebz_selected_business_id',selectedBusinessId);
    }
    renderBusinessSwitcher();
  }

  function renderBusinessSwitcher(){
    if(!sidebar)return;
    const host=Array.from(sidebar.children).find(el=>{
      const b=el.querySelector('button');
      return b && /Current Business/i.test(b.textContent||'');
    }) || sidebar.querySelector('#joebz-business-switcher');
    let container=host;
    if(!container){
      container=document.createElement('div');
      sidebar.insertBefore(container,sidebar.querySelector('nav'));
    }
    container.id='joebz-business-switcher';
    container.className='joebz-business-host';
    const current=selectedBusiness();
    container.innerHTML=`
      <button type="button" id="joebz-business-trigger" class="joebz-business-trigger"
        aria-haspopup="true" aria-expanded="${businessMenuOpen}">
        <span style="min-width:0">
          <span class="joebz-business-kicker">Current Business</span>
          <span class="joebz-business-current">${esc(current?.name||'Select business')}</span>
        </span>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
      </button>
      <div id="joebz-business-menu" class="joebz-business-menu" ${businessMenuOpen?'':'hidden'}>
        ${businesses.map(b=>`<button type="button" class="joebz-business-option" data-business-choice="${esc(b.id)}" aria-current="${b.id===selectedBusinessId?'true':'false'}">${esc(b.name)}</button>`).join('')}
        <button type="button" class="joebz-business-manage" id="joebz-manage-businesses">Manage businesses →</button>
      </div>`;
    $('#joebz-business-trigger',container).onclick=()=>{
      businessMenuOpen=!businessMenuOpen;
      renderBusinessSwitcher();
    };
    container.querySelectorAll('[data-business-choice]').forEach(button=>{
      button.onclick=async()=>{
        const nextId=button.dataset.businessChoice;
        if(!nextId||nextId===selectedBusinessId){businessMenuOpen=false;renderBusinessSwitcher();return;}
        selectedBusinessId=nextId;
        localStorage.setItem('joebz_selected_business_id',nextId);
        businessMenuOpen=false;
        renderBusinessSwitcher();
        try{
          await render();
          notify(`Switched to ${selectedBusiness()?.name||'selected business'}.`);
        }catch(error){notify(error.message||'Unable to switch business.',true);}
      };
    });
    $('#joebz-manage-businesses',container).onclick=()=>{
      businessMenuOpen=false;
      location.hash='/businesses';
      renderBusinessSwitcher();
    };
  }

  function shellUserBar(){
    let old=$('#joebz-userbar');if(old)old.remove();
    renderBusinessSwitcher();
    const el=document.createElement('div');el.id='joebz-userbar';el.className='joebz-userbar';
    el.innerHTML=`<span>${esc(profile.full_name||profile.email)} · ${esc(profile.role)}</span><button class="joebz-btn secondary" id="logout-btn">Sign out</button>`;
    document.body.append(el);
    $('#logout-btn').addEventListener('click',async()=>{await client.auth.signOut();location.reload()});
  }

  function businessDashboard(){
    const business=selectedBusiness();
    return `
      <div class="joebz-dashboard">
        <header class="joebz-dashboard-head">
          <h2>${esc(business?.name||'Business Dashboard')}</h2>
          <p class="joebz-dashboard-subtitle">${esc(business?.entity_type||'')} ${business?.entity_type&&business?.accounting_framework?' · ':''}${esc(business?.accounting_framework||'')}</p>
        </header>
        <div id="joebz-unassigned-notice"></div>
        <section class="joebz-dashboard-metrics">
          <article class="joebz-metric-card"><div class="joebz-metric-label">Total Assets</div><div class="joebz-metric-value" id="joebz-total-assets">₱0.00</div></article>
          <article class="joebz-metric-card"><div class="joebz-metric-label">Total Liabilities</div><div class="joebz-metric-value" id="joebz-total-liabilities">₱0.00</div></article>
          <article class="joebz-metric-card"><div class="joebz-metric-label">Owner's Equity</div><div class="joebz-metric-value" id="joebz-total-equity">₱0.00</div></article>
          <article class="joebz-metric-card"><div class="joebz-metric-label">Net Income</div><div class="joebz-metric-value" id="joebz-net-income">₱0.00</div></article>
        </section>
        <section class="joebz-dashboard-grid">
          <article class="joebz-dashboard-card">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:12px">
              <h3>Recent Journal Entries</h3><a class="joebz-linkbtn" href="#/journal-entries">View all</a>
            </div>
            <div id="joebz-recent-journals"><p class="joebz-empty">Loading journal entries...</p></div>
          </article>
          <article class="joebz-dashboard-card">
            <h3>Quick Actions</h3>
          <a class="joebz-quick-action" href="#/journal-entries"><span>＋　New Journal Entry</span><span>→</span></a>
          <a class="joebz-quick-action" href="#/chart-of-accounts"><span>▤　View Chart of Accounts</span><span>→</span></a>
          <a class="joebz-quick-action" href="#/parties"><span>♧　Manage Parties</span><span>→</span></a>
          <a class="joebz-quick-action" href="#/financial-statements"><span>▧　Financial Statements</span><span>→</span></a>
            </article>
        </section>
        <p class="joebz-dashboard-note">Financial statement totals will appear when journal entries are posted with account-level debit and credit lines and mapped to the chart of accounts. Figures are not estimated from generic record amounts.</p>
      </div>`;
  }


async function loadDashboard(){
    const target=$('#joebz-recent-journals');
    if(!target||!selectedBusinessId)return;

    // Load current Chart of Accounts balances for the selected business.
    const [accountsResult,balancesResult,journalsResult]=await Promise.all([
      client.from('joebz_chart_accounts')
        .select('id,account_type')
        .order('account_code',{ascending:true}),
      client.from('joebz_chart_account_balances')
        .select('account_id,balance')
        .eq('business_id',selectedBusinessId),
      client.from('joebz_records').select('*')
        .eq('business_id',selectedBusinessId)
        .eq('module','journal-entries')
        .order('created_at',{ascending:false})
        .limit(5)
    ]);

    if(accountsResult.error)throw accountsResult.error;
    if(balancesResult.error)throw balancesResult.error;
    if(journalsResult.error)throw journalsResult.error;

    const accounts=accountsResult.data||[];
    const balances=balancesResult.data||[];

    const balanceByAccount=new Map(
      balances.map(item=>[
        item.account_id,
        Number(item.balance||0)
      ])
    );

    const totals={
      asset:0,
      liability:0,
      equity:0,
      revenue:0,
      expense:0
    };

    accounts.forEach(account=>{
      const type=String(account.account_type||'')
        .trim().toLowerCase();

      const balance=balanceByAccount.get(account.id)||0;

      if(type==='asset'){
        totals.asset+=balance;
      }else if(type==='liability'||type==='liabilities'){
        totals.liability+=balance;
      }else if(type==='equity'){
        totals.equity+=balance;
      }else if(type==='revenue'||type==='income'){
        totals.revenue+=balance;
      }else if(type==='expense'||type==='expenses'){
        totals.expense+=balance;
      }
    });

    const dashboardValues={
      'joebz-total-assets':totals.asset,
      'joebz-total-liabilities':totals.liability,
      'joebz-total-equity':totals.equity,
      'joebz-net-income':totals.revenue-totals.expense
    };

    Object.entries(dashboardValues).forEach(([id,value])=>{
      const element=document.getElementById(id);
      if(element)element.textContent=money(value);
    });

    // Preserve the administrator's unassigned-record notice.
    if(isAdmin()){
      const pending=await client.from('joebz_records')
        .select('id',{count:'exact',head:true})
        .is('business_id',null);

      if(pending.error)throw pending.error;

      const notice=$('#joebz-unassigned-notice');
      if(notice){
        notice.innerHTML=(pending.count||0)>0
          ?`<div class="joebz-notice">${pending.count} existing record(s) still need a business assignment. They are not included in any business workspace yet. Review and assign them individually before relying on the business dashboards.</div>`
          :'';
      }
    }

    // Preserve the five most recent journal entries.
    const data=journalsResult.data||[];

    target.innerHTML=data.length?data.map(record=>{
      const date=record.record_date||record.created_at;
      const dateText=date
        ?new Date(date).toLocaleDateString('en-PH')
        :'';

      return `<div class="joebz-journal-item">
        <div>
          <div class="joebz-journal-title">${esc(record.title||'Journal Entry')}</div>
          <div class="joebz-journal-meta">${esc(record.reference_no||'')}${record.reference_no&&dateText?' · ':''}${esc(dateText)}</div>
        </div>
        <div class="joebz-journal-amount">${money(record.amount||record.data?.debit||0)}</div>
      </div>`;
    }).join(''):`<p class="joebz-empty">No journal entries yet.<br><a class="joebz-linkbtn" href="#/journal-entries">Create your first entry</a></p>`;
}

  function activeLink(r){root.querySelectorAll('aside nav a[data-route]').forEach(a=>{const on=a.dataset.route===r;a.classList.toggle('bg-emerald-500/15',on);a.classList.toggle('text-emerald-400',on);a.classList.toggle('font-medium',on);a.classList.toggle('text-slate-300',!on);a.classList.toggle('hover:bg-slate-800',!on);a.classList.toggle('hover:text-white',!on)});}
  function moduleFields(r){const common=[['title','Name / Description','text',true],['reference_no','Reference No.','text'],['record_date','Date','date'],['amount','Amount (PHP)','number'],['status','Status','text']];if(r==='/journal-entries')return [['title','Entry description','text',true],['reference_no','Journal No.','text'],['record_date','Entry date','date'],['debit','Total debit (PHP)','number'],['credit','Total credit (PHP)','number'],['status','Status','text'],['details','Notes / line details','textarea']];if(r==='/chart-of-accounts')return [['title','Account name','text',true],['reference_no','Account code','text'],['account_type','Account type','text'],['normal_balance','Normal balance','text'],['status','Status','text'],['details','Description','textarea']];if(r==='/parties'||r==='/businesses')return [['title','Name','text',true],['reference_no','Code / TIN','text'],['contact','Contact number','text'],['email','Email','email'],['address','Address','text'],['status','Status','text'],['details','Notes','textarea']];if(r==='/inventory')return [['title','Item name','text',true],['reference_no','SKU','text'],['quantity','Quantity','number'],['amount','Unit cost (PHP)','number'],['status','Status','text'],['details','Description','textarea']];return common.concat([['details','Notes / details','textarea']]);}
  function valOf(row,key){return row.data?.[key] ?? (key==='title'?row.title:key==='reference_no'?row.reference_no:key==='record_date'?row.record_date:key==='amount'?row.amount:key==='status'?row.status:'');}
  function modal(fields,row){editingId=row?.id||null;const overlay=document.createElement('div');overlay.className='joebz-modal-backdrop';overlay.innerHTML=`<section class="joebz-modal" role="dialog" aria-modal="true"><h3 style="font-size:19px;font-weight:800;margin-bottom:4px">${row?'Edit record':'Add record'}</h3><p style="font-size:12px;color:#64748b;margin-bottom:18px">Changes are saved to the connected database.</p><form id="record-form"><div class="joebz-form-grid">${fields.map(([k,label,type,req])=>`<label class="joebz-field ${type==='textarea'?'joebz-span-2':''}">${esc(label)}${type==='textarea'?`<textarea class="joebz-area" name="${k}" rows="3">${esc(valOf(row||{},k))}</textarea>`:`<input class="joebz-input" name="${k}" type="${type}" ${req?'required':''} ${type==='number'?'step="0.01"':''} value="${esc(valOf(row||{},k))}">`}</label>`).join('')}<label class="joebz-field joebz-span-2">Attach document (PDF, image, CSV, or XLSX; max 10 MB)<input class="joebz-input" name="attachment" type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.csv,.xlsx"></label></div><div class="joebz-modal-actions"><button type="button" class="joebz-btn secondary" id="cancel-record">Cancel</button><button class="joebz-btn" type="submit">Save record</button></div><div id="record-error" class="joebz-auth-error"></div></form></section>`;document.body.append(overlay);$('#cancel-record',overlay).onclick=()=>overlay.remove();overlay.addEventListener('click',e=>{if(e.target===overlay)overlay.remove()});$('#record-form',overlay).onsubmit=async e=>{e.preventDefault();const b=e.submitter;b.disabled=true;try{const fd=new FormData(e.currentTarget),data={};fields.forEach(([k])=>data[k]=fd.get(k));const payload={module:route().slice(1)||'dashboard',business_id:selectedBusinessId,title:data.title||data.item||'Untitled',reference_no:data.reference_no||null,record_date:data.record_date||null,amount:Number(data.amount||0),status:data.status||'Open',data,created_by:currentUser.id};const res=editingId?await client.from('joebz_records').update((({created_by,...rest})=>rest)(payload)).eq('id',editingId).select().single():await client.from('joebz_records').insert(payload).select().single();if(res.error)throw res.error;const file=fd.get('attachment');if(file&&file.size){if(file.size>10*1024*1024)throw new Error('Attachment exceeds the 10 MB limit.');const safe=file.name.replace(/[^a-zA-Z0-9._-]/g,'_');const path=`${currentUser.id}/${route().slice(1)}/${res.data.id}/${Date.now()}-${safe}`;const up=await client.storage.from('joebz-documents').upload(path,file,{upsert:false});if(up.error)throw up.error;const meta=await client.from('joebz_attachments').insert({record_id:res.data.id,module:route().slice(1),file_name:file.name,storage_path:path,uploaded_by:currentUser.id});if(meta.error)throw meta.error;}overlay.remove();notify('Record saved successfully.');await loadRecords()}catch(err){$('#record-error',overlay).textContent=err.message||'Unable to save record.';b.disabled=false}};}
  async function journalEntryModal(row=null){
    const accountResult=await client.from('joebz_chart_accounts').select('id,account_code,account_name,account_type,subtype').order('account_code',{ascending:true});
    if(accountResult.error){notify(accountResult.error.message,true);return;}
    const accounts=accountResult.data||[];
    if(!accounts.length){notify('Add accounts to the Chart of Accounts before creating a journal entry.',true);return;}
    const oldLines=Array.isArray(row?.data?.entry_lines)?row.data.entry_lines:[];
    const lines=oldLines.length?oldLines:[{account_id:'',debit:'',credit:''}];
    const overlay=document.createElement('div');overlay.className='joebz-modal-backdrop';
    overlay.innerHTML=`<section class="joebz-modal" role="dialog" aria-modal="true" style="width:min(900px,100%)">
      <h3 style="font-size:20px;font-weight:800;margin-bottom:4px">${row?'Edit Journal Entry':'New Journal Entry'}</h3>
      <p style="font-size:12px;color:#64748b;margin-bottom:18px">Create a balanced entry using accounts from the shared Chart of Accounts for ${esc(selectedBusiness()?.name||'the selected business')}.</p>
      <form id="journal-entry-form">
        <div class="joebz-form-grid">
          <label class="joebz-field">Date<input class="joebz-input" name="entry_date" type="date" required value="${esc(row?.record_date||new Date().toISOString().slice(0,10))}"></label>
          <label class="joebz-field">Reference<input class="joebz-input" name="reference" type="text" placeholder="e.g. JE-0001" value="${esc(row?.reference_no||'')}"></label>
          <label class="joebz-field">Status<select class="joebz-select" name="entry_status"><option value="Draft" ${row?.status==='Draft'?'selected':''}>Draft</option><option value="Posted" ${row?.status==='Posted'?'selected':''}>Posted</option></select></label>
          <label class="joebz-field joebz-span-2">Description<input class="joebz-input" name="description" type="text" required placeholder="Enter journal entry description" value="${esc(row?.title||'')}"></label>
        </div>
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin:22px 0 10px"><h4 style="font-size:15px;font-weight:800;color:#1e293b">Entry Lines</h4><button type="button" class="joebz-btn secondary" id="add-journal-line">+ Add Line</button></div>
        <div class="joebz-table-wrap" style="border:1px solid #e2e8f0;border-radius:10px"><table class="joebz-table" style="min-width:600px;margin:0"><thead><tr><th style="width:54%">Account</th><th style="text-align:right">Debit</th><th style="text-align:right">Credit</th><th style="width:42px"></th></tr></thead><tbody id="journal-lines"></tbody><tfoot><tr style="background:#f8fafc"><th>Totals</th><th id="journal-debit-total" style="text-align:right">₱0.00</th><th id="journal-credit-total" style="text-align:right">₱0.00</th><th></th></tr></tfoot></table></div>
        <p id="journal-balance-state" style="font-size:12px;font-weight:700;margin-top:9px;color:#b45309">Out of balance by ₱0.00</p>
        <label class="joebz-field" style="margin-top:18px">Memo (optional)<textarea class="joebz-area" name="memo" rows="3" placeholder="Additional notes">${esc(row?.data?.memo||'')}</textarea></label>
        <div id="journal-entry-error" class="joebz-auth-error" style="margin-top:10px"></div>
        <div class="joebz-modal-actions"><button type="button" class="joebz-btn secondary" id="cancel-journal-entry">Cancel</button><button class="joebz-btn" type="submit">Save Entry</button></div>
      </form></section>`;
    document.body.append(overlay);
    const closeJournalModal=()=>{document.querySelectorAll('.joebz-account-picker').forEach(p=>p.remove());overlay.remove()};
    const tbody=$('#journal-lines',overlay);
    const accountOptions=accounts.map(a=>({id:a.id,label:[a.account_code,a.account_name].filter(Boolean).join(' — '),subtype:a.subtype||''}));
    const addLine=(line={})=>{
      const tr=document.createElement('tr');
      tr.innerHTML=`<td><div style="min-width:230px"><button type="button" class="joebz-input" data-account-trigger aria-haspopup="listbox" aria-expanded="false" style="display:flex;align-items:center;justify-content:space-between;gap:10px;text-align:left;cursor:pointer"><span data-account-label style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">Select account…</span><span aria-hidden="true">▾</span></button><select data-line-account tabindex="-1" aria-hidden="true" style="position:absolute;width:1px;height:1px;opacity:0;pointer-events:none"><option value="">Select account…</option></select></div></td><td><input class="joebz-input" data-line-debit type="number" min="0" step="0.01" inputmode="decimal" placeholder="0.00" style="text-align:right"></td><td><input class="joebz-input" data-line-credit type="number" min="0" step="0.01" inputmode="decimal" placeholder="0.00" style="text-align:right"></td><td><button type="button" class="joebz-icon-btn danger" data-remove-line aria-label="Remove line" title="Remove line"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2m-9 0 1 14h8l1-14M10 10v6m4-6v6"/></svg></button></td>`;
      tbody.append(tr);
      const accountSelect=tr.querySelector('[data-line-account]');
      accountSelect.innerHTML='<option value="">Select account…</option>'+accountOptions.map(a=>`<option value="${esc(a.id)}">${esc(a.label)}</option>`).join('');
      const trigger=tr.querySelector('[data-account-trigger]');
      const label=tr.querySelector('[data-account-label]');
      const panel=document.createElement('div');
      panel.className='joebz-account-picker';
      panel.hidden=true;
      panel.innerHTML=`<input class="joebz-input" type="search" data-picker-search placeholder="Search account code or name…" autocomplete="off" aria-label="Search accounts"><div class="joebz-account-results" role="listbox"></div>`;
      document.body.append(panel);
      const search=panel.querySelector('[data-picker-search]'),results=panel.querySelector('.joebz-account-results');
      const renderOptions=(query='')=>{
        const q=query.trim().toLocaleLowerCase();
        const matches=accountOptions.filter(a=>!q||a.label.toLocaleLowerCase().includes(q)||a.subtype.toLocaleLowerCase().includes(q));
        results.innerHTML=matches.length?matches.map(a=>`<button type="button" class="joebz-account-option" role="option" data-account-option="${esc(a.id)}"><span class="joebz-account-option-name">${esc(a.label)}</span>${a.subtype?`<span class="joebz-account-option-subtype">${esc(a.subtype)}</span>`:''}</button>`).join(''):'<div class="joebz-account-empty">No matching accounts found.</div>';
        results.querySelectorAll('[data-account-option]').forEach(option=>option.addEventListener('click',()=>{
          const chosen=accountOptions.find(a=>a.id===option.dataset.accountOption);
          if(!chosen)return;
          accountSelect.value=chosen.id;label.textContent=chosen.label;label.title=chosen.label;
          trigger.setAttribute('aria-expanded','false');panel.hidden=true;trigger.focus();
        }));
      };
      const positionPanel=()=>{
        const rect=trigger.getBoundingClientRect();
        panel.style.left=`${Math.max(8,Math.min(rect.left,window.innerWidth-368))}px`;
        panel.style.width=`${Math.max(300,Math.min(360,window.innerWidth-16))}px`;
        const estimated=310;const below=window.innerHeight-rect.bottom;
        panel.style.top=`${below<estimated&&rect.top>estimated?Math.max(8,rect.top-estimated-6):Math.min(window.innerHeight-260,rect.bottom+6)}px`;
      };
      const closePanel=()=>{panel.hidden=true;trigger.setAttribute('aria-expanded','false')};
      const openPanel=()=>{
        document.querySelectorAll('.joebz-account-picker').forEach(other=>{if(other!==panel)other.hidden=true;});
        renderOptions('');panel.hidden=false;trigger.setAttribute('aria-expanded','true');positionPanel();search.value='';search.focus();
      };
      trigger.addEventListener('click',()=>panel.hidden?openPanel():closePanel());
      search.addEventListener('input',()=>renderOptions(search.value));
      document.addEventListener('pointerdown',event=>{if(!panel.hidden&&!panel.contains(event.target)&&!trigger.contains(event.target))closePanel();});
      window.addEventListener('resize',()=>{if(!panel.hidden)positionPanel()});
      overlay.addEventListener('scroll',()=>{if(!panel.hidden)positionPanel()},true);
      if(line.account_id){const selected=accountOptions.find(a=>a.id===line.account_id);if(selected){accountSelect.value=selected.id;label.textContent=selected.label;label.title=selected.label;}}
      tr.querySelector('[data-line-debit]').value=line.debit??'';tr.querySelector('[data-line-credit]').value=line.credit??'';
      tr.querySelectorAll('input').forEach(el=>el.addEventListener('input',()=>{if(el.hasAttribute('data-line-debit')&&Number(el.value)>0)tr.querySelector('[data-line-credit]').value='';if(el.hasAttribute('data-line-credit')&&Number(el.value)>0)tr.querySelector('[data-line-debit]').value='';updateTotals()}));
      tr.querySelector('[data-remove-line]').onclick=()=>{if(tbody.children.length<=1){notify('Keep at least one entry line.',true);return;}panel.remove();tr.remove();updateTotals()};
    };
    const getLines=()=>Array.from(tbody.querySelectorAll('tr')).map(tr=>({account_id:tr.querySelector('[data-line-account]').value,debit:Number(tr.querySelector('[data-line-debit]').value||0),credit:Number(tr.querySelector('[data-line-credit]').value||0)}));
    const updateTotals=()=>{const ls=getLines(),debit=ls.reduce((n,x)=>n+x.debit,0),credit=ls.reduce((n,x)=>n+x.credit,0),diff=Math.abs(debit-credit);$('#journal-debit-total',overlay).textContent=money(debit);$('#journal-credit-total',overlay).textContent=money(credit);const state=$('#journal-balance-state',overlay);state.textContent=diff<0.005&&debit>0?'Balanced':`Out of balance by ${money(diff)}`;state.style.color=diff<0.005&&debit>0?'#047857':'#b45309';};
    lines.forEach(addLine);updateTotals();
    $('#add-journal-line',overlay).onclick=()=>addLine();
    $('#cancel-journal-entry',overlay).onclick=closeJournalModal;
    overlay.addEventListener('click',e=>{if(e.target===overlay)closeJournalModal()});
    $('#journal-entry-form',overlay).onsubmit=async e=>{
      e.preventDefault();const button=e.submitter;button.disabled=true;const errorBox=$('#journal-entry-error',overlay);
      try{
        const fd=new FormData(e.currentTarget),entryLines=getLines();
        if(entryLines.length<2)throw new Error('Add at least two entry lines.');
        if(entryLines.some(x=>!x.account_id))throw new Error('Select an account for every entry line.');
        if(entryLines.some(x=>x.debit<0||x.credit<0||(x.debit>0&&x.credit>0)))throw new Error('Each line must have either a debit or a credit amount, not both.');
        if(entryLines.some(x=>x.debit===0&&x.credit===0))throw new Error('Enter a debit or credit amount for every entry line.');
        const totalDebit=entryLines.reduce((n,x)=>n+x.debit,0),totalCredit=entryLines.reduce((n,x)=>n+x.credit,0);
        if(totalDebit<=0||totalCredit<=0)throw new Error('Enter at least one debit and one credit.');
        const status=String(fd.get('entry_status')||'Draft');
        if(status==='Posted'&&Math.abs(totalDebit-totalCredit)>=0.005)throw new Error('A journal entry must be balanced before it can be Posted. Save it as Draft or correct the debit and credit totals.');
        const description=String(fd.get('description')||'').trim();if(!description)throw new Error('Description is required.');
        const payload={module:'journal-entries',business_id:selectedBusinessId,title:description,reference_no:String(fd.get('reference')||'').trim()||null,record_date:String(fd.get('entry_date')||''),amount:totalDebit,status,data:{entry_lines:entryLines,total_debit:totalDebit,total_credit:totalCredit,memo:String(fd.get('memo')||'').trim()},created_by:currentUser.id};
        const result=row?await client.from('joebz_records').update((({created_by,...rest})=>rest)(payload)).eq('id',row.id).select().single():await client.from('joebz_records').insert(payload).select().single();
        if(result.error)throw result.error;
        closeJournalModal();notify(`Journal entry saved as ${status}.`);await loadRecords();
      }catch(err){errorBox.textContent=err.message||'Unable to save journal entry.';button.disabled=false;}
    };
  }
  async function loadRecords(){
    const r=route().slice(1);
    const {data,error}=await client.from('joebz_records').select('*').eq('business_id',selectedBusinessId).eq('module',r).order('created_at',{ascending:false}).limit(500);
    if(error)throw error;
    rows=data||[];
    if(r==='journal-entries'){
      const accounts=await client.from('joebz_chart_accounts').select('id,account_code,account_name,subtype');
      if(!accounts.error)journalAccounts=accounts.data||[];
    }
    if(rows.length){
      const a=await client.from('joebz_attachments').select('id,record_id,file_name,storage_path').in('record_id',rows.map(x=>x.id));
      if(!a.error){const byId={};(a.data||[]).forEach(f=>(byId[f.record_id]??=[]).push(f));rows.forEach(x=>x.attachments=byId[x.id]||[]);}
    }
    drawTable();
  }
  const actionIcon=(name)=>({
    view:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>',
    print:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 8V3h10v5M7 17H5a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M7 14h10v7H7z"/><path d="M17 11h.01"/></svg>',
    edit:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5 4 4M4 20l4-.8L19 8a2.8 2.8 0 0 0-4-4L4 15z"/></svg>',
    delete:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2m-9 0 1 14h8l1-14M10 10v6m4-6v6"/></svg>'
  })[name];
  function journalEntryDetails(row){
    const lines=Array.isArray(row.data?.entry_lines)?row.data.entry_lines:[];
    return lines.map(line=>{
      const account=journalAccounts.find(a=>a.id===line.account_id);
      const accountLabel=account?[account.account_code,account.account_name].filter(Boolean).join(' — '):'Account';
      return {accountLabel,debit:Number(line.debit||0),credit:Number(line.credit||0),subtype:account?.subtype||''};
    });
  }
  function showJournalEntry(row){
    const lines=journalEntryDetails(row);
    const debit=Number(row.data?.total_debit??row.amount??0),credit=Number(row.data?.total_credit??0);
    const overlay=document.createElement('div');overlay.className='joebz-modal-backdrop';
    overlay.innerHTML=`<section class="joebz-modal" role="dialog" aria-modal="true" style="width:min(850px,100%)"><div style="display:flex;justify-content:space-between;align-items:center;gap:12px"><h3 style="font-size:20px;font-weight:800">Journal Entry Details</h3><button type="button" class="joebz-icon-btn" data-close-view aria-label="Close">x</button></div><div class="joebz-form-grid" style="margin:16px 0"><div><small style="color:#64748b">Date</small><div><b>${esc(row.record_date||'—')}</b></div></div><div><small style="color:#64748b">Reference</small><div><b>${esc(row.reference_no||'—')}</b></div></div><div class="joebz-span-2"><small style="color:#64748b">Description</small><div><b>${esc(row.title||'—')}</b></div></div><div><small style="color:#64748b">Status</small><div><b>${esc(row.status||'Draft')}</b></div></div></div><div class="joebz-table-wrap"><table class="joebz-table" style="min-width:520px"><thead><tr><th>Account</th><th style="text-align:right">Debit</th><th style="text-align:right">Credit</th></tr></thead><tbody>${lines.map(l=>`<tr><td><b>${esc(l.accountLabel)}</b>${l.subtype?`<div style="font-size:11px;color:#64748b">${esc(l.subtype)}</div>`:''}</td><td style="text-align:right">${l.debit?money(l.debit):'—'}</td><td style="text-align:right">${l.credit?money(l.credit):'—'}</td></tr>`).join('')||'<tr><td colspan="3">No entry lines available.</td></tr>'}</tbody><tfoot><tr><th>Total</th><th style="text-align:right">${money(debit)}</th><th style="text-align:right">${money(credit)}</th></tr></tfoot></table></div>${row.data?.memo?`<p style="margin-top:16px;font-size:13px"><b>Memo:</b> ${esc(row.data.memo)}</p>`:''}<div class="joebz-modal-actions"><button type="button" class="joebz-btn secondary" data-close-view>Close</button><button type="button" class="joebz-btn" data-print-view>Print</button></div></section>`;
    document.body.append(overlay);
    overlay.querySelectorAll('[data-close-view]').forEach(b=>b.onclick=()=>overlay.remove());
    overlay.addEventListener('click',e=>{if(e.target===overlay)overlay.remove()});
    overlay.querySelector('[data-print-view]').onclick=()=>printJournalEntry(row);
  }
  function printJournalEntry(row){
    const lines=journalEntryDetails(row),debit=Number(row.data?.total_debit??row.amount??0),credit=Number(row.data?.total_credit??0);
    const win=window.open('','_blank','width=900,height=700');
    if(!win){notify('Please allow pop-ups to print the journal entry.',true);return;}
    const html=`<!doctype html><html><head><meta charset="utf-8"><title>Journal Entry ${esc(row.reference_no||'')}</title><style>body{font:14px Arial,sans-serif;color:#111827;padding:32px}h1{font-size:22px;margin:0 0 22px}.meta{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-bottom:24px}.meta div{padding:8px 0}table{width:100%;border-collapse:collapse;margin-top:18px}th,td{border:1px solid #d1d5db;padding:10px;text-align:left}th{background:#f3f4f6}td.num,th.num{text-align:right}.memo{margin-top:20px}.sign{display:flex;justify-content:space-between;margin-top:70px}.sign div{width:40%;border-top:1px solid #555;padding-top:8px;text-align:center}@media print{body{padding:0}}</style></head><body><h1>Journal Entry</h1><div class="meta"><div><b>Date:</b> ${esc(row.record_date||'—')}</div><div><b>Reference:</b> ${esc(row.reference_no||'—')}</div><div><b>Description:</b> ${esc(row.title||'—')}</div><div><b>Status:</b> ${esc(row.status||'Draft')}</div></div><table><thead><tr><th>Account</th><th class="num">Debit</th><th class="num">Credit</th></tr></thead><tbody>${lines.map(l=>`<tr><td>${esc(l.accountLabel)}${l.subtype?`<br><small>${esc(l.subtype)}</small>`:''}</td><td class="num">${l.debit?money(l.debit):'—'}</td><td class="num">${l.credit?money(l.credit):'—'}</td></tr>`).join('')}</tbody><tfoot><tr><th>Total</th><th class="num">${money(debit)}</th><th class="num">${money(credit)}</th></tr></tfoot></table>${row.data?.memo?`<div class="memo"><b>Memo:</b> ${esc(row.data.memo)}</div>`:''}<div class="sign"><div>Prepared by</div><div>Approved by</div></div><script>window.onload=()=>window.print()<\/script></body></html>`;
    win.document.open();win.document.write(html);win.document.close();
  }
  function printJournalDashboard(){
    const source=$('#records-body')?.closest('table');
    if(!source){notify('The Journal Entries table is not available to print.',true);return;}
    const table=source.cloneNode(true);
    table.querySelectorAll('tr').forEach(tr=>{
      if(tr.hidden){tr.remove();return;}
      if(tr.lastElementChild)tr.lastElementChild.remove();
    });
    const businessName=selectedBusiness()?.name||'Selected business';
    const win=window.open('','_blank','width=1100,height=750');
    if(!win){notify('Please allow pop-ups to print the Journal Entries dashboard.',true);return;}
    const html=`<!doctype html><html><head><meta charset="utf-8"><title>Journal Entries - ${esc(businessName)}</title><style>body{font:13px Arial,sans-serif;color:#111827;padding:28px}h1{font-size:22px;margin:0 0 6px}.sub{color:#64748b;margin-bottom:20px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #cbd5e1;padding:9px;text-align:left;vertical-align:top}th{background:#f1f5f9;font-size:11px;text-transform:uppercase}td:nth-child(4),td:nth-child(5),th:nth-child(4),th:nth-child(5){text-align:right;white-space:nowrap}@media print{body{padding:0}thead{display:table-header-group}tr{break-inside:avoid}}</style></head><body><h1>Journal Entries</h1><div class="sub">${esc(businessName)} · Printed ${new Date().toLocaleString('en-PH')}</div>${table.outerHTML}<script>window.onload=()=>window.print()<\/script></body></html>`;
    win.document.open();win.document.write(html);win.document.close();
  }
  function drawTable(){
    const body=$('#records-body');if(!body)return;
    if(route()==='/journal-entries'){
      body.innerHTML=rows.length?rows.map(row=>{
        const debit=Number(row.data?.total_debit??row.amount??0),credit=Number(row.data?.total_credit??0);
        const canDelete=isAdmin()||row.created_by===currentUser.id;
        return `<tr><td>${esc(row.record_date||'—')}</td><td>${esc(row.reference_no||'—')}</td><td><b>${esc(row.title||'—')}</b><div style="font-size:11px;color:#94a3b8">${esc(row.status||'Draft')}</div></td><td style="text-align:right;white-space:nowrap">${money(debit)}</td><td style="text-align:right;white-space:nowrap">${money(credit)}</td><td><div class="joebz-inline-actions"><button class="joebz-icon-btn" data-view="${row.id}" title="View" aria-label="View">${actionIcon('view')}</button><button class="joebz-icon-btn" data-print="${row.id}" title="Print" aria-label="Print">${actionIcon('print')}</button><button class="joebz-icon-btn" data-edit="${row.id}" title="Edit" aria-label="Edit">${actionIcon('edit')}</button>${canDelete?`<button class="joebz-icon-btn danger" data-delete="${row.id}" title="Delete" aria-label="Delete">${actionIcon('delete')}</button>`:''}</div></td></tr>`;
      }).join(''):`<tr><td colspan="6" class="joebz-empty">No journal entries yet. Select “+ Entry” to create the first one.</td></tr>`;
      body.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>{const row=rows.find(x=>x.id===b.dataset.view);if(row)showJournalEntry(row)});
      body.querySelectorAll('[data-print]').forEach(b=>b.onclick=()=>{const row=rows.find(x=>x.id===b.dataset.print);if(row)printJournalEntry(row)});
    }else{
      body.innerHTML=rows.length?rows.map(row=>`<tr><td><b>${esc(row.title)}</b><div style="color:#94a3b8;font-size:11px">${esc(row.reference_no||'')}</div></td><td>${esc(row.record_date||'—')}</td><td>${money(row.amount)}</td><td>${esc(row.status||'—')}</td><td>${(row.attachments||[]).map(f=>`<button class="joebz-linkbtn" data-file="${f.id}">${esc(f.file_name)}</button>`).join('<br>')||'—'}</td><td><div class="joebz-inline-actions"><button class="joebz-linkbtn" data-edit="${row.id}">Edit</button>${isAdmin()||row.created_by===currentUser.id?`<button class="joebz-linkbtn" style="color:#dc2626" data-delete="${row.id}">Delete</button>`:''}</div></td></tr>`).join(''):`<tr><td colspan="6" class="joebz-empty">No records yet. Select “Add record” to create the first one.</td></tr>`;
      body.querySelectorAll('[data-file]').forEach(b=>b.onclick=async()=>{const f=rows.flatMap(r=>r.attachments||[]).find(x=>x.id===b.dataset.file);if(!f)return;const {data,error}=await client.storage.from('joebz-documents').createSignedUrl(f.storage_path,60);if(error){notify(error.message,true);return}window.open(data.signedUrl,'_blank','noopener')});
    }
    body.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>{const row=rows.find(x=>x.id===b.dataset.edit);if(route()==='/journal-entries')journalEntryModal(row);else modal(moduleFields(route()),row)});
    body.querySelectorAll('[data-delete]').forEach(b=>b.onclick=async()=>{if(!confirm('Delete this record permanently?'))return;const {error}=await client.from('joebz_records').delete().eq('id',b.dataset.delete);if(error)notify(error.message,true);else{notify('Record deleted.');loadRecords()}});
  }
  async function renderSharedChartOfAccounts(){
    const business=selectedBusiness();
    const [accountsResult,balancesResult]=await Promise.all([
      client.from('joebz_chart_accounts').select('*').order('account_code',{ascending:true}).order('account_name',{ascending:true}),
      client.from('joebz_chart_account_balances').select('account_id,balance').eq('business_id',selectedBusinessId)
    ]);
    if(accountsResult.error)throw accountsResult.error;
    if(balancesResult.error)throw balancesResult.error;
    const accounts=accountsResult.data||[];
    const balanceByAccount=new Map((balancesResult.data||[]).map(x=>[x.account_id,Number(x.balance||0)]));
    const categoryMeta={
      asset:{label:'Assets',order:1},
      liability:{label:'Liabilities',order:2},
      liabilities:{label:'Liabilities',order:2},
      equity:{label:'Equity',order:3},
      revenue:{label:'Revenue',order:4},
      income:{label:'Revenue',order:4},
      expense:{label:'Expenses',order:5},
      expenses:{label:'Expenses',order:5}
    };
    const categoryOf=a=>{
      const key=String(a.account_type||'other').trim().toLowerCase();
      return categoryMeta[key]?key:'other';
    };
    const categoryLabel=key=>categoryMeta[key]?.label||'Other / Unclassified';
    const subtypeOf=a=>String(a.subtype||'').trim()||({asset:'Asset',liability:'Liability',liabilities:'Liability',equity:'Equity',revenue:'Revenue',income:'Revenue',expense:'Expense',expenses:'Expense'}[String(a.account_type||'').trim().toLowerCase()]||'Other');
    main.innerHTML=`<div class="joebz-module">
      <div class="flex flex-wrap items-center justify-between gap-3 mb-5"><div>
        <p class="text-xs uppercase tracking-widest text-slate-400">PFRS Books / Shared Chart of Accounts</p>
        <h2 class="text-2xl font-bold text-slate-800">Chart of Accounts</h2>
        <p class="text-sm text-slate-500">Shared account list · Current balance for ${esc(business?.name||'selected business')}</p>
      </div><a href="#/" class="joebz-btn secondary" style="text-decoration:none">Back to Dashboard</a></div>
      <div class="joebz-toolbar" style="align-items:flex-end">
        <div style="display:flex;gap:10px;flex-wrap:wrap;flex:1;min-width:min(100%,420px)">
          <label class="joebz-field" style="flex:2;min-width:220px">Search accounts
            <input id="shared-account-search" class="joebz-input" type="search" placeholder="Search name, code, type, or status…" autocomplete="off">
          </label>
          <label class="joebz-field" style="flex:1;min-width:170px">Account category
            <select id="shared-account-category" class="joebz-select">
              <option value="all">All categories</option>
              <option value="asset">Assets</option>
              <option value="liability">Liabilities</option>
              <option value="equity">Equity</option>
              <option value="revenue">Revenue</option>
              <option value="expense">Expenses</option>
              <option value="other">Other / Unclassified</option>
            </select>
          </label>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap"><button id="print-shared-accounts" class="joebz-btn secondary" type="button">Print Chart of Accounts</button>${isAdmin()?'<button id="add-shared-account" class="joebz-btn">+ Add shared account</button>':''}</div>
      </div>
      <div id="shared-account-count" style="font-size:12px;color:#64748b;margin:-4px 0 10px"></div>
      <div class="joebz-panel"><div class="joebz-table-wrap"><table class="joebz-table"><thead><tr><th>Account name</th><th>Account code</th><th>Subtype</th><th>Balance (${esc(business?.name||'Selected business')})</th><th>Action</th></tr></thead><tbody id="shared-accounts-body"></tbody></table></div></div>
      <p style="font-size:11px;color:#94a3b8">Accounts are grouped by account type. Search and category filters only change what is displayed; they do not modify your accounts or balances.</p>
    </div>`;

    const body=$('#shared-accounts-body');
    const searchInput=$('#shared-account-search');
    const categorySelect=$('#shared-account-category');
    const countLabel=$('#shared-account-count');
    let visibleAccounts=accounts.slice();
    const bindRowActions=()=>{
      body.querySelectorAll('[data-shared-balance]').forEach(button=>button.onclick=async()=>{
        const account=accounts.find(a=>a.id===button.dataset.sharedBalance);if(!account)return;
        const current=balanceByAccount.get(account.id)||0;
        const value=prompt(`Enter the balance for ${account.account_name} in ${business?.name||'this business'} (PHP):`,String(current));
        if(value===null)return;
        const amount=Number(value);
        if(!Number.isFinite(amount)){notify('Please enter a valid numeric balance.',true);return;}
        const {error}=await client.from('joebz_chart_account_balances').upsert({account_id:account.id,business_id:selectedBusinessId,balance:amount,updated_at:new Date().toISOString()},{onConflict:'account_id,business_id'});
        if(error){notify(error.message,true);return;}
        notify('Business balance updated.');await renderSharedChartOfAccounts();
      });
      body.querySelectorAll('[data-shared-edit]').forEach(button=>button.onclick=()=>{
        const account=accounts.find(a=>a.id===button.dataset.sharedEdit);if(!account)return;
        const overlay=document.createElement('div');overlay.className='joebz-modal-backdrop';
        overlay.innerHTML=`<section class="joebz-modal" role="dialog" aria-modal="true" aria-labelledby="edit-shared-title">
          <h3 id="edit-shared-title" style="font-size:19px;font-weight:800;margin-bottom:4px">Edit shared account</h3>
          <p style="font-size:12px;color:#64748b;margin-bottom:18px">Update the account information shared by all businesses. Business balances will remain unchanged.</p>
          <form id="edit-shared-account-form"><div class="joebz-form-grid">
            <label class="joebz-field">Account name<input class="joebz-input" name="account_name" required value="${esc(account.account_name)}"></label>
            <label class="joebz-field">Account code<input class="joebz-input" name="account_code" value="${esc(account.account_code||'')}"></label>
            <label class="joebz-field">Account type<select class="joebz-select" name="account_type"><option value="asset" ${String(account.account_type).toLowerCase()==='asset'?'selected':''}>Asset</option><option value="liability" ${['liability','liabilities'].includes(String(account.account_type).toLowerCase())?'selected':''}>Liability</option><option value="equity" ${String(account.account_type).toLowerCase()==='equity'?'selected':''}>Equity</option><option value="revenue" ${['revenue','income'].includes(String(account.account_type).toLowerCase())?'selected':''}>Revenue</option><option value="expense" ${['expense','expenses'].includes(String(account.account_type).toLowerCase())?'selected':''}>Expense</option><option value="other" ${!['asset','liability','liabilities','equity','revenue','income','expense','expenses'].includes(String(account.account_type).toLowerCase())?'selected':''}>Other</option></select></label>
            <label class="joebz-field">Subtype<input class="joebz-input" name="subtype" required placeholder="e.g. Current Asset" value="${esc(subtypeOf(account))}"></label>
            <label class="joebz-field">Normal balance<select class="joebz-select" name="normal_balance"><option value="Debit" ${String(account.normal_balance).toLowerCase()==='debit'?'selected':''}>Debit</option><option value="Credit" ${String(account.normal_balance).toLowerCase()==='credit'?'selected':''}>Credit</option></select></label>
            <label class="joebz-field">Status<select class="joebz-select" name="status"><option value="Active" ${String(account.status||'Active').toLowerCase()==='active'?'selected':''}>Active</option><option value="Inactive" ${String(account.status||'').toLowerCase()==='inactive'?'selected':''}>Inactive</option></select></label>
            <label class="joebz-field joebz-span-2">Description<textarea class="joebz-area" name="description" rows="3">${esc(account.description||'')}</textarea></label>
          </div><div class="joebz-modal-actions"><button type="button" class="joebz-btn secondary" id="cancel-shared-edit">Cancel</button><button class="joebz-btn" type="submit">Save changes</button></div><div id="shared-edit-error" class="joebz-auth-error"></div></form></section>`;
        document.body.append(overlay);
        $('#cancel-shared-edit',overlay).onclick=()=>overlay.remove();
        overlay.addEventListener('click',e=>{if(e.target===overlay)overlay.remove()});
        $('#edit-shared-account-form',overlay).onsubmit=async e=>{
          e.preventDefault();const submit=e.submitter;submit.disabled=true;
          const fd=new FormData(e.currentTarget);const payload={account_name:String(fd.get('account_name')||'').trim(),account_code:String(fd.get('account_code')||'').trim()||null,account_type:fd.get('account_type'),subtype:String(fd.get('subtype')||'').trim(),normal_balance:fd.get('normal_balance'),status:fd.get('status'),description:String(fd.get('description')||'').trim()||null};
          if(!payload.account_name){$('#shared-edit-error',overlay).textContent='Account name is required.';submit.disabled=false;return;}
          const {error}=await client.from('joebz_chart_accounts').update(payload).eq('id',account.id);
          if(error){$('#shared-edit-error',overlay).textContent=error.message;submit.disabled=false;return;}
          overlay.remove();notify('Shared account information updated.');await renderSharedChartOfAccounts();
        };
      });
      body.querySelectorAll('[data-shared-delete]').forEach(button=>button.onclick=async()=>{
        const account=accounts.find(a=>a.id===button.dataset.sharedDelete);if(!account)return;
       if(!confirm(`Delete the shared account “${account.account_name}” (${account.account_code||'no code'})? This removes its balance entries for ALL businesses. This cannot be undone.`))return;
        const removedBalances=await client.from('joebz_chart_account_balances').delete().eq('account_id',account.id);
        if(removedBalances.error){notify(`Could not delete account balances: ${removedBalances.error.message}`,true);return;}
        const removedAccount=await client.from('joebz_chart_accounts').delete().eq('id',account.id);
        if(removedAccount.error){notify(`Balances were removed, but the account could not be deleted: ${removedAccount.error.message}. Please contact your administrator before continuing.`,true);return;}
        notify('Shared account deleted.');await renderSharedChartOfAccounts();
      });
    };
    const drawAccounts=()=>{
      const term=searchInput.value.trim().toLowerCase();
      const selectedCategory=categorySelect.value;
      const filtered=accounts.filter(a=>{
        const category=categoryOf(a);
        const matchesCategory=selectedCategory==='all'||category===selectedCategory;
        const haystack=[a.account_name,a.account_code,a.account_type,a.subtype,a.normal_balance,a.status,a.description].join(' ').toLowerCase();
        return matchesCategory&&(!term||haystack.includes(term));
      });
      visibleAccounts=filtered;
      countLabel.textContent=`Showing ${filtered.length} of ${accounts.length} shared account(s)`;
      const groups={};
      filtered.forEach(a=>{const key=categoryOf(a);(groups[key]??=[]).push(a);});
      const keys=Object.keys(groups).sort((a,b)=>(categoryMeta[a]?.order||99)-(categoryMeta[b]?.order||99)||categoryLabel(a).localeCompare(categoryLabel(b)));
      body.innerHTML=filtered.length?keys.map(key=>`
        <tr><td colspan="5" style="background:#f8fafc;color:#334155;font-weight:800;font-size:12px;letter-spacing:.04em;text-transform:uppercase;padding:11px 12px">${esc(categoryLabel(key))} <span style="font-weight:500;color:#94a3b8">(${groups[key].length})</span></td></tr>
        ${groups[key].map(a=>`<tr><td><b>${esc(a.account_name)}</b><div style="color:#94a3b8;font-size:11px">${esc(a.description||'')}</div></td><td>${esc(a.account_code||'—')}</td><td>${esc(subtypeOf(a))}</td><td><b>${money(balanceByAccount.get(a.id)||0)}</b></td><td><div class="joebz-inline-actions">${isAdmin()?`<button type="button" class="joebz-icon-btn" data-shared-balance="${esc(a.id)}" title="Edit this business balance" aria-label="Edit this business balance"><svg viewBox="0 0 24 24"><rect x="2.5" y="5" width="19" height="14" rx="2"/><path d="M2.5 10h19M7 15h3"/></svg></button><button type="button" class="joebz-icon-btn" data-shared-edit="${esc(a.id)}" title="Edit account information" aria-label="Edit account information"><svg viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z"/></svg></button><button type="button" class="joebz-icon-btn danger" data-shared-delete="${esc(a.id)}" title="Delete account" aria-label="Delete account"><svg viewBox="0 0 24 24"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="m19 6-1 14H6L5 6"/><path d="M10 11v5M14 11v5"/></svg></button>`:'View only'}</div></td></tr>`).join('')}
      `).join(''):'<tr><td colspan="5" class="joebz-empty">No accounts match your search or selected category.</td></tr>';
      bindRowActions();
    };
    searchInput.addEventListener('input',drawAccounts);
    categorySelect.addEventListener('change',drawAccounts);
    drawAccounts();

    const printButton=$('#print-shared-accounts');
    if(printButton)printButton.onclick=()=>{
      if(!visibleAccounts.length){notify('There are no accounts to print.',true);return;}
      const businessName=business?.name||'Selected business';
      const printGroups={};
      visibleAccounts.forEach(a=>{const key=categoryOf(a);(printGroups[key]??=[]).push(a);});
      const printKeys=Object.keys(printGroups).sort((a,b)=>(categoryMeta[a]?.order||99)-(categoryMeta[b]?.order||99)||categoryLabel(a).localeCompare(categoryLabel(b)));
      const rowsHTML=printKeys.map(key=>`
        <tr class="category"><th colspan="4">${esc(categoryLabel(key))} (${printGroups[key].length})</th></tr>
        ${printGroups[key].map(a=>`<tr><td>${esc(a.account_code||'—')}</td><td>${esc(a.account_name)}</td><td>${esc(subtypeOf(a))}</td><td class="amount">${esc(money(balanceByAccount.get(a.id)||0))}</td></tr>`).join('')}
      `).join('');
      const popup=window.open('','_blank');
      if(!popup){notify('Please allow pop-ups for this site to print the Chart of Accounts.',true);return;}
      const printedAt=new Date().toLocaleString('en-PH');
      popup.document.open();
      popup.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Chart of Accounts - ${esc(businessName)}</title><style>
        @page{size:A4 portrait;margin:14mm}*{box-sizing:border-box}body{font-family:Arial,sans-serif;color:#172033;margin:0;font-size:11px}
        header{border-bottom:2px solid #334155;padding-bottom:12px;margin-bottom:16px}h1{font-size:22px;margin:0 0 5px}h2{font-size:15px;margin:0 0 5px;color:#334155}
        .meta{color:#64748b;font-size:10px;line-height:1.6}.note{margin:12px 0;padding:9px;border:1px solid #cbd5e1;background:#f8fafc;font-size:10px;line-height:1.5}
        table{width:100%;border-collapse:collapse;margin-top:12px}th,td{border:1px solid #cbd5e1;padding:7px 8px;text-align:left;vertical-align:top}thead th{background:#e2e8f0;font-weight:700}.category th{background:#f1f5f9;text-transform:uppercase;letter-spacing:.04em;color:#334155;padding-top:9px;padding-bottom:9px}.amount{text-align:right;white-space:nowrap}
        footer{margin-top:16px;color:#64748b;font-size:9px;text-align:center}@media print{thead{display:table-header-group}tr{break-inside:avoid}button{display:none}}
      </style></head><body>
      <header><h1>JOEBZ</h1><h2>Chart of Accounts</h2><div class="meta"><b>Business:</b> ${esc(businessName)}<br><b>Printed:</b> ${esc(printedAt)}<br><b>Accounts shown:</b> ${visibleAccounts.length}</div></header>
      <div class="note">This report shows the shared Chart of Accounts and the independent balances for ${esc(businessName)}. Balances for other businesses are not included or changed.</div>
      <table><thead><tr><th style="width:13%">Account Code</th><th>Account Name</th><th style="width:25%">Subtype</th><th style="width:19%;text-align:right">Balance (PHP)</th></tr></thead><tbody>${rowsHTML}</tbody></table>
      <footer>Joebz PFRS Ledger · Chart of Accounts</footer><script>window.addEventListener('load',()=>{window.print();});</script></body></html>`);
      popup.document.close();
    };

    const addButton=$('#add-shared-account');
    if(addButton)addButton.onclick=async()=>{
      const account_name=prompt('New shared account name:');if(account_name===null)return;
      if(!account_name.trim()){notify('Account name is required.',true);return;}
      const account_code=prompt('Account code (optional):','');if(account_code===null)return;
      const account_type=prompt('Account type (asset, liability, equity, revenue, expense):','');if(account_type===null)return;
      const subtype=prompt('Subtype (e.g. Current Asset, Non-current Asset, Current Liability):','');if(subtype===null)return;
      const normal_balance=prompt('Normal balance (Debit or Credit):','');if(normal_balance===null)return;
      const created=await client.from('joebz_chart_accounts').insert({account_name:account_name.trim(),account_code:account_code.trim()||null,account_type:account_type.trim()||null,subtype:subtype.trim()||null,normal_balance:normal_balance.trim()||null,status:'Active'}).select('id').single();
      if(created.error){notify(created.error.message,true);return;}
      const initialBalances=businesses.map(b=>({account_id:created.data.id,business_id:b.id,balance:0}));
      const seeded=await client.from('joebz_chart_account_balances').insert(initialBalances);
      if(seeded.error){notify(`Account created, but initial business balances need attention: ${seeded.error.message}`,true);return;}
      notify('Shared account added with a separate zero balance for each business.');await renderSharedChartOfAccounts();
    };
  }

  function exportCSV(){const cols=['title','reference_no','record_date','amount','status'];const lines=[cols.join(','),...rows.map(r=>cols.map(k=>'"'+String(r[k]??'').replace(/"/g,'""')+'"').join(','))];const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([lines.join('\r\n')],{type:'text/csv'}));a.download=`joebz-${route().slice(1)||'records'}.csv`;a.click();URL.revokeObjectURL(a.href);}
  async function userAccess(){if(!isAdmin())return `<div class="joebz-notice">Administrator permission is required to view user access.</div>`;const {data,error}=await client.from('profiles').select('id,email,full_name,role,active,created_at').order('created_at');if(error)throw error;return `<div class="joebz-panel"><h3 style="font-weight:700;margin-bottom:8px">User access</h3><p style="font-size:13px;color:#64748b">Create accounts in Supabase Authentication. Set roles and activation status here. Never share admin credentials.</p><div class="joebz-table-wrap"><table class="joebz-table"><thead><tr><th>User</th><th>Role</th><th>Status</th><th>Action</th></tr></thead><tbody>${data.map(u=>`<tr><td><b>${esc(u.full_name||u.email)}</b><div style="color:#94a3b8">${esc(u.email)}</div></td><td><select class="joebz-select" style="min-width:110px" data-role="${u.id}" ${u.id===currentUser.id?'disabled':''}><option value="staff" ${u.role==='staff'?'selected':''}>Staff</option><option value="admin" ${u.role==='admin'?'selected':''}>Admin</option></select></td><td>${u.active?'Active':'Disabled'}</td><td><button class="joebz-linkbtn" data-active="${u.id}" data-next="${!u.active}" ${u.id===currentUser.id?'disabled':''}>${u.active?'Disable':'Enable'}</button></td></tr>`).join('')}</tbody></table></div></div>`;}
  async function render(){
    const r=route(),name=names[r]||'Module';
    activeLink(r);
    if(r==='/'){
      main.innerHTML=businessDashboard();
      await loadDashboard();
      return;
    }
   
if(r==='/businesses'){
  main.innerHTML=`<div class="joebz-module">
    <div class="mb-6">
      <p class="text-xs uppercase tracking-widest text-slate-400">PFRS Books / Administration</p>
      <h2 class="text-2xl font-bold text-slate-800">Businesses</h2>
      <p class="text-sm text-slate-500 mt-1">Set up and manage separate books for each business.</p>
    </div>

    <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
      ${businesses.map(b=>`
        <div class="joebz-panel" style="padding:22px;border:1px solid #e2e8f0;border-radius:14px;background:white;">
          <div style="display:flex;align-items:center;gap:12px;margin-bottom:18px;">
            <div style="width:44px;height:44px;border-radius:12px;background:#eff6ff;color:#2563eb;display:flex;align-items:center;justify-content:center;font-size:20px;font-weight:800;">${esc((b.name||'B').charAt(0).toUpperCase())}</div>
            <div style="min-width:0;">
              <h3 style="font-size:17px;font-weight:800;color:#1e293b;">${esc(b.name)}</h3>
              <p style="font-size:12px;color:#64748b;">Business workspace</p>
            </div>
          </div>

          <div style="border-top:1px solid #e2e8f0;padding-top:15px;">
            <p style="font-size:13px;color:#475569;margin-bottom:7px;">
              <strong>Entity Type:</strong> ${esc(b.entity_type||'Not specified')}
            </p>
            <p style="font-size:13px;color:#475569;margin-bottom:7px;">
              <strong>Accounting Framework:</strong> ${esc(b.accounting_framework||'Not specified')}
            </p>
            <p style="font-size:13px;color:#475569;margin-bottom:18px;">
              <strong>TIN:</strong> ${esc(b.tin||'Not yet provided')}
            </p>
          </div>

          <button type="button" class="joebz-linkbtn" data-open-business="${esc(b.id)}"
            style="width:100%;padding:10px 14px;border-radius:8px;background:#1d4ed8;color:white;font-weight:700;">
            Open workspace →
          </button>
        </div>
      `).join('')}
    </div>
  </div>`;

  main.querySelectorAll('[data-open-business]').forEach(button=>button.onclick=async()=>{
    selectedBusinessId=button.dataset.openBusiness;
    localStorage.setItem('joebz_selected_business_id',selectedBusinessId);
    renderBusinessSwitcher();
    location.hash='/';
  });
  return;
}
    if(r==='/chart-of-accounts'){
      await renderSharedChartOfAccounts();
      return;
    }
    if(r==='/user-access'){
      main.innerHTML=`<div class="joebz-module"><div class="mb-5"><p class="text-xs uppercase tracking-widest text-slate-400">PFRS Books / Administration</p><h2 class="text-2xl font-bold text-slate-800">User Access</h2></div>${await userAccess()}</div>`;
      wireUserAccess();return;
    }
    if(['/financial-statements','/reports','/journal-book','/ledger'].includes(r)){
      main.innerHTML=`<div class="joebz-module"><div class="mb-5"><p class="text-xs uppercase tracking-widest text-slate-400">PFRS Books / Reports</p><h2 class="text-2xl font-bold text-slate-800">${esc(name)}</h2></div><div class="joebz-notice">This report view is not yet a certified accounting report. Post and validate journal entries and chart-of-account mappings before relying on financial totals.</div><div class="joebz-panel"><p class="text-sm text-slate-600">Use the Journal Entries module to maintain source transactions. A full PFRS report engine requires your approved account mapping and reporting rules.</p><a class="joebz-btn" href="#/journal-entries" style="display:inline-block;margin-top:14px;text-decoration:none">Open Journal Entries</a></div></div>`;
      return;
    }
    main.innerHTML=`<div class="joebz-module"><div class="flex flex-wrap items-center justify-between gap-3 mb-5"><div><p class="text-xs uppercase tracking-widest text-slate-400">PFRS Books / ${esc(selectedBusiness()?.name||'Business')}</p><h2 class="text-2xl font-bold text-slate-800">${esc(name)}</h2><p class="text-sm text-slate-500">${esc(selectedBusiness()?.accounting_framework||'')}</p></div><a href="#/" class="joebz-btn secondary" style="text-decoration:none">Back to Dashboard</a></div><div class="joebz-toolbar"><input id="record-search" class="joebz-input" style="max-width:300px" placeholder="Search loaded records…"><div class="flex gap-2">${r==='/journal-entries'?'<button id="print-journal-dashboard" class="joebz-btn secondary">Print</button>':'<button id="export-csv" class="joebz-btn secondary">Export CSV</button>'}<button id="add-record" class="joebz-btn">${r==='/journal-entries'?'+ Entry':'+ Add record'}</button></div></div><div class="joebz-panel"><div class="joebz-table-wrap"><table class="joebz-table"><thead><tr>${r==='/journal-entries'?'<th>Date</th><th>Reference</th><th>Description</th><th style="text-align:right">Debit</th><th style="text-align:right">Credit</th><th>Actions</th>':'<th>Name / Description</th><th>Date</th><th>Amount</th><th>Status</th><th>Files</th><th>Actions</th>'}</tr></thead><tbody id="records-body"><tr><td colspan="6" class="joebz-empty">Loading…</td></tr></tbody></table></div></div><p style="font-size:11px;color:#94a3b8">Showing up to 500 most recent records for ${esc(selectedBusiness()?.name||'the selected business')}.</p></div>`;
    $('#add-record').onclick=()=>r==='/journal-entries'?journalEntryModal():modal(moduleFields(r));
    if(r==='/journal-entries')$('#print-journal-dashboard').onclick=printJournalDashboard;else $('#export-csv').onclick=exportCSV;
    $('#record-search').oninput=e=>{const q=e.target.value.toLowerCase();$('#records-body').querySelectorAll('tr').forEach(tr=>tr.hidden=!tr.textContent.toLowerCase().includes(q));};
    await loadRecords();
  }
  function wireUserAccess(){root.querySelectorAll('[data-role]').forEach(s=>s.onchange=async()=>{const {error}=await client.from('profiles').update({role:s.value}).eq('id',s.dataset.role);if(error){notify(error.message,true);return}notify('User role updated.')});root.querySelectorAll('[data-active]').forEach(b=>b.onclick=async()=>{const {error}=await client.from('profiles').update({active:b.dataset.next==='true'}).eq('id',b.dataset.active);if(error){notify(error.message,true);return}notify('User access updated.');render()});}
  async function boot(){try{const {data:{session}}=await client.auth.getSession();if(!session){authScreen();return}currentUser=session.user;await loadProfile();await loadBusinesses();addStyles();shellUserBar();await render();window.addEventListener('hashchange',()=>render().catch(e=>notify(e.message||'Unable to load this page.',true)));client.auth.onAuthStateChange((_event,s)=>{if(!s)location.reload()});}catch(e){authScreen(e.message||'Unable to load your user profile.');}}
  root.addEventListener('click',e=>{const a=e.target.closest('a[data-route]');if(a){e.preventDefault();location.hash=a.dataset.route||'/';}});
  if(!configured||!client){setupScreen();return}addStyles();boot();
})();