
/* Joebz PFRS Ledger - GitHub Pages frontend + Supabase backend
 * All data operations go through Supabase with Row Level Security.
 */
(() => {
  'use strict';

  const cfg = window.JOEBZ_CONFIG || {};

  const configured =
    /^https:\/\/.+/.test(cfg.SUPABASE_URL || '') &&
    (cfg.SUPABASE_ANON_KEY || '').length > 30 &&
    !String(cfg.SUPABASE_ANON_KEY).includes('PASTE_');

  const client = configured && window.supabase
    ? window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY)
    : null;

  const root = document.getElementById('root');
  const main = root && root.querySelector('main');
  const sidebar = root && root.querySelector('aside');

  if (!root || !main) {
    console.error('Joebz: #root or its <main> element is missing.');
    return;
  }

  const dashboardHTML = main.innerHTML;

  const names = {
    '/': 'Dashboard',
    '/businesses': 'Businesses',
    '/chart-of-accounts': 'Chart of Accounts',
    '/journal-entries': 'Journal Entries',
    '/parties': 'Parties',
    '/inventory': 'Inventory',
    '/locations': 'Locations',
    '/transfers': 'Stock Transfers',
    '/sales-quotes': 'Sales Quotes',
    '/sales-orders': 'Sales Orders',
    '/pos': 'Point of Sale',
    '/receivables': 'Receivables',
    '/purchase-orders': 'Purchase Orders',
    '/payables': 'Payables',
    '/expenses': 'Expenses',
    '/projects': 'Projects',
    '/payroll': 'Payroll',
    '/journal-book': 'Journal Book',
    '/ledger': 'Ledger',
    '/financial-statements': 'Financial Statements',
    '/reports': 'Reports',
    '/user-access': 'User Access'
  };

  let currentUser = null;
  let profile = null;
  let rows = [];
  let editingId = null;

  const $ = (sel, el = document) => el.querySelector(sel);

  // Safely attach event listeners to existing elements.
  function listen(element, event, handler) {
    if (!element) {
      console.warn('Joebz: Cannot attach event listener. Missing element.');
      return false;
    }

    element.addEventListener(event, handler);
    return true;
  }

  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[c]));

  const money = v =>
    new Intl.NumberFormat('en-PH', {
      style: 'currency',
      currency: 'PHP'
    }).format(Number(v || 0));

  const route = () => location.hash.replace(/^#/, '') || '/';

  const isAdmin = () => profile?.role === 'admin';

  const notify = (msg, bad = false) => {
    let n = $('#joebz-toast');

    if (!n) {
      n = document.createElement('div');
      n.id = 'joebz-toast';
      document.body.append(n);
    }

    n.textContent = msg;
    n.className = 'joebz-toast' + (bad ? ' is-error' : '');
    n.hidden = false;

    clearTimeout(notify.timer);

    notify.timer = setTimeout(() => {
      n.hidden = true;
    }, 4200);
  };

  function addStyles() {
    if ($('#joebz-runtime-style')) return;

    const s = document.createElement('style');
    s.id = 'joebz-runtime-style';

    s.textContent = `
      .joebz-module {
        padding: 4px 0;
      }

      .joebz-panel {
        background: #fff;
        border: 1px solid #e5e7eb;
        border-radius: 14px;
        padding: 20px;
        box-shadow: 0 1px 2px #0f172a08;
        margin-bottom: 18px;
      }

      .joebz-toolbar {
        display: flex;
        gap: 10px;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        margin: 18px 0;
      }

      .joebz-btn {
        border: 0;
        border-radius: 9px;
        padding: 10px 14px;
        font-weight: 600;
        font-size: 13px;
        cursor: pointer;
        background: #059669;
        color: white;
      }

      .joebz-btn:hover {
        background: #047857;
      }

      .joebz-btn.secondary {
        background: #eef2f7;
        color: #334155;
      }

      .joebz-btn.danger {
        background: #dc2626;
      }

      .joebz-input,
      .joebz-select,
      .joebz-area {
        width: 100%;
        border: 1px solid #cbd5e1;
        border-radius: 8px;
        padding: 10px 11px;
        background: white;
        color: #0f172a;
        font: inherit;
        font-size: 14px;
      }

      .joebz-field {
        display: grid;
        gap: 6px;
        font-size: 12px;
        font-weight: 600;
        color: #475569;
      }

      .joebz-table-wrap {
        overflow: auto;
      }

      .joebz-table {
        width: 100%;
        border-collapse: collapse;
        font-size: 13px;
        min-width: 680px;
      }

      .joebz-table th,
      .joebz-table td {
        text-align: left;
        padding: 12px;
        border-bottom: 1px solid #e2e8f0;
        vertical-align: top;
      }

      .joebz-table th {
        color: #64748b;
        font-size: 11px;
        text-transform: uppercase;
        letter-spacing: .05em;
        background: #f8fafc;
      }

      .joebz-empty {
        padding: 30px;
        text-align: center;
        color: #64748b;
      }

      .joebz-notice {
        background: #fffbeb;
        border: 1px solid #fde68a;
        color: #92400e;
        padding: 13px 15px;
        border-radius: 10px;
        font-size: 13px;
        margin: 12px 0 18px;
      }

      .joebz-good {
        background: #ecfdf5;
        border: 1px solid #a7f3d0;
        color: #065f46;
        padding: 13px 15px;
        border-radius: 10px;
        font-size: 13px;
        margin: 12px 0 18px;
      }

      .joebz-modal-backdrop {
        position: fixed;
        inset: 0;
        background: #0f172a99;
        z-index: 1000;
        display: grid;
        place-items: center;
        padding: 18px;
      }

      .joebz-modal {
        background: white;
        border-radius: 16px;
        width: min(720px, 100%);
        max-height: 90vh;
        overflow: auto;
        padding: 22px;
        box-shadow: 0 20px 60px #0003;
      }

      .joebz-form-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 14px;
      }

      .joebz-span-2 {
        grid-column: span 2;
      }

      .joebz-modal-actions {
        display: flex;
        justify-content: flex-end;
        gap: 9px;
        margin-top: 20px;
      }

      .joebz-toast {
        position: fixed;
        bottom: 20px;
        right: 20px;
        z-index: 1200;
        background: #0f172a;
        color: white;
        padding: 12px 16px;
        border-radius: 10px;
        box-shadow: 0 8px 30px #0003;
        font-size: 13px;
      }

      .joebz-toast.is-error {
        background: #991b1b;
      }

      .joebz-auth {
        min-height: 100vh;
        display: grid;
        place-items: center;
        background: #f1f5f9;
        padding: 20px;
      }

      .joebz-auth-card {
        width: min(430px, 100%);
        background: white;
        border: 1px solid #e2e8f0;
        border-radius: 18px;
        padding: 28px;
        box-shadow: 0 18px 50px #0f172a12;
      }

      .joebz-auth-card h1 {
        font-size: 24px;
        font-weight: 800;
        color: #0f172a;
      }

      .joebz-auth-card p {
        color: #64748b;
        font-size: 13px;
        margin: 8px 0 20px;
      }

      .joebz-auth-card form {
        display: grid;
        gap: 13px;
      }

      .joebz-auth-card label {
        display: grid;
        gap: 6px;
        font-size: 12px;
        font-weight: 600;
        color: #475569;
      }

      .joebz-auth-error {
        color: #b91c1c;
        font-size: 12px;
      }

      .joebz-userbar {
        position: fixed;
        right: 16px;
        top: 12px;
        z-index: 900;
        display: flex;
        align-items: center;
        gap: 10px;
        font-size: 12px;
        color: #64748b;
        background: #fff;
        border: 1px solid #e2e8f0;
        border-radius: 12px;
        padding: 7px 9px;
        box-shadow: 0 4px 18px #0f172a12;
      }

      .joebz-inline-actions {
        display: flex;
        gap: 7px;
      }

      .joebz-linkbtn {
        border: 0;
        background: none;
        color: #047857;
        font-weight: 600;
        cursor: pointer;
      }

      .joebz-module h2 {
        margin-bottom: 2px;
      }


      .joebz-dashboard-grid {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 14px;
        margin-bottom: 18px;
      }

      .joebz-dashboard-card {
        background: #fff;
        border: 1px solid #e5e7eb;
        border-radius: 14px;
        padding: 18px;
        box-shadow: 0 1px 2px #0f172a08;
        display: grid;
        gap: 7px;
        min-width: 0;
      }

      .joebz-dashboard-card span {
        color: #64748b;
        font-size: 12px;
        font-weight: 600;
      }

      .joebz-dashboard-card strong {
        color: #0f172a;
        font-size: clamp(20px, 2.4vw, 28px);
        line-height: 1.2;
        overflow-wrap: anywhere;
      }

      .joebz-dashboard-card small {
        color: #94a3b8;
        font-size: 11px;
      }

      .joebz-dashboard-modules {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 10px;
      }

      .joebz-dashboard-module {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 8px;
        padding: 12px;
        border: 1px solid #e2e8f0;
        border-radius: 10px;
        color: #334155;
        text-decoration: none;
        font-size: 12px;
      }

      .joebz-dashboard-module:hover {
        background: #f8fafc;
        border-color: #a7f3d0;
      }

      .joebz-dashboard-module strong {
        color: #047857;
        font-size: 15px;
      }

      @media(max-width:900px) {
        .joebz-dashboard-grid,
        .joebz-dashboard-modules {
          grid-template-columns: repeat(2, minmax(0, 1fr));
        }
      }

      @media(max-width:640px) {
        .joebz-dashboard-grid,
        .joebz-dashboard-modules {
          grid-template-columns: 1fr 1fr;
        }
      }

      @media(max-width:640px) {
        .joebz-form-grid {
          grid-template-columns: 1fr;
        }

        .joebz-span-2 {
          grid-column: span 1;
        }

        .joebz-panel {
          padding: 14px;
        }
      }
    `;

    document.head.append(s);
  }

  function authScreen(message = 'Sign in to access your accounting workspace.') {
    document.body.innerHTML = `
      <div class="joebz-auth">
        <section class="joebz-auth-card">
          <div class="w-10 h-10 rounded-xl bg-emerald-600 text-white grid place-items-center font-bold mb-4">J</div>
          <h1>Joebz PFRS Ledger</h1>
          <p>${esc(message)}</p>

          <form id="login-form">
            <label>
              Email address
              <input class="joebz-input" name="email" type="email"
                autocomplete="username" required>
            </label>

            <label>
              Password
              <input class="joebz-input" name="password" type="password"
                autocomplete="current-password" required minlength="6">
            </label>

            <button class="joebz-btn" type="submit">Sign in</button>
            <div id="auth-error" class="joebz-auth-error" role="alert"></div>
          </form>

          <p style="margin-top:18px">
            Accounts are created by your system administrator.
            Public sign-up is disabled.
          </p>
        </section>
      </div>
    `;

    const loginForm = $('#login-form');

    listen(loginForm, 'submit', async e => {
      e.preventDefault();

      if (!client) {
        $('#auth-error').textContent =
          'Supabase is not configured. Check supabase-config.js.';
        return;
      }

      const f = new FormData(e.currentTarget);
      const b = e.currentTarget.querySelector('button');

      b.disabled = true;
      b.textContent = 'Signing inâ€¦';

      try {
        const { error } = await client.auth.signInWithPassword({
          email: f.get('email'),
          password: f.get('password')
        });

        if (error) throw error;

        location.reload();

      } catch (err) {
        $('#auth-error').textContent =
          err.message || 'Unable to sign in.';

      } finally {
        b.disabled = false;
        b.textContent = 'Sign in';
      }
    });
  }

  function setupScreen() {
    document.body.innerHTML = `
      <div class="joebz-auth">
        <section class="joebz-auth-card">
          <div class="w-10 h-10 rounded-xl bg-emerald-600 text-white grid place-items-center font-bold mb-4">J</div>

          <h1>Joebz PFRS Ledger</h1>

          <p>
            GitHub-hosted frontend is ready. Connect the secure database
            backend to activate login, records, reports and file storage.
          </p>

          <div class="joebz-notice">
            Supabase has not been configured yet. Open
            <b>supabase-config.js</b> and enter your Supabase Project URL
            and anon/public key. Do not use a service-role key in browser code.
          </div>

          <ol style="font-size:13px;color:#475569;line-height:1.9;padding-left:20px">
            <li>Create a Supabase project.</li>
            <li>Run <b>supabase/schema.sql</b> in the SQL Editor.</li>
            <li>Paste the Project URL and anon key into <b>supabase-config.js</b>.</li>
            <li>Create your first user in Supabase Authentication.</li>
            <li>Promote that account to admin using the SQL instructions in README.</li>
          </ol>
        </section>
      </div>
    `;
  }

  async function loadProfile() {
    const { data, error } = await client
      .from('profiles')
      .select('id,email,full_name,role,active')
      .eq('id', currentUser.id)
      .maybeSingle();

    if (error) throw error;

    if (!data || !data.active) {
      throw new Error(
        'Your account is not active or your profile could not be found. Ask an administrator.'
      );
    }

    profile = data;
  }

  function shellUserBar() {
    const old = $('#joebz-userbar');

    if (old) old.remove();

    const el = document.createElement('div');

    el.id = 'joebz-userbar';
    el.className = 'joebz-userbar';

    el.innerHTML = `
      <span>${esc(profile.full_name || profile.email)} Â· ${esc(profile.role)}</span>
      <button class="joebz-btn secondary" id="logout-btn">Sign out</button>
    `;

    document.body.append(el);

    listen($('#logout-btn'), 'click', async () => {
      await client.auth.signOut();
      location.reload();
    });
  }

  function activeLink(r) {
    root.querySelectorAll('aside nav a[data-route]').forEach(a => {
      const on = a.dataset.route === r;

      a.classList.toggle('bg-emerald-500/15', on);
      a.classList.toggle('text-emerald-400', on);
      a.classList.toggle('font-medium', on);
      a.classList.toggle('text-slate-300', !on);
      a.classList.toggle('hover:bg-slate-800', !on);
      a.classList.toggle('hover:text-white', !on);
    });
  }

  function moduleFields(r) {
    const common = [
      ['title', 'Name / Description', 'text', true],
      ['reference_no', 'Reference No.', 'text'],
      ['record_date', 'Date', 'date'],
      ['amount', 'Amount (PHP)', 'number'],
      ['status', 'Status', 'text']
    ];

    if (r === '/journal-entries') {
      return [
        ['title', 'Entry description', 'text', true],
        ['reference_no', 'Journal No.', 'text'],
        ['record_date', 'Entry date', 'date'],
        ['debit', 'Total debit (PHP)', 'number'],
        ['credit', 'Total credit (PHP)', 'number'],
        ['status', 'Status', 'text'],
        ['details', 'Notes / line details', 'textarea']
      ];
    }

    if (r === '/chart-of-accounts') {
      return [
        ['title', 'Account name', 'text', true],
        ['reference_no', 'Account code', 'text'],
        ['account_type', 'Account type', 'text'],
        ['normal_balance', 'Normal balance', 'text'],
        ['status', 'Status', 'text'],
        ['details', 'Description', 'textarea']
      ];
    }

    if (r === '/parties' || r === '/businesses') {
      return [
        ['title', 'Name', 'text', true],
        ['reference_no', 'Code / TIN', 'text'],
        ['contact', 'Contact number', 'text'],
        ['email', 'Email', 'email'],
        ['address', 'Address', 'text'],
        ['status', 'Status', 'text'],
        ['details', 'Notes', 'textarea']
      ];
    }

    if (r === '/inventory') {
      return [
        ['title', 'Item name', 'text', true],
        ['reference_no', 'SKU', 'text'],
        ['quantity', 'Quantity', 'number'],
        ['amount', 'Unit cost (PHP)', 'number'],
        ['status', 'Status', 'text'],
        ['details', 'Description', 'textarea']
      ];
    }

    return common.concat([
      ['details', 'Notes / details', 'textarea']
    ]);
  }

  function valOf(row, key) {
    return row.data?.[key] ??
      (
        key === 'title' ? row.title :
        key === 'reference_no' ? row.reference_no :
        key === 'record_date' ? row.record_date :
        key === 'amount' ? row.amount :
        key === 'status' ? row.status : ''
      );
  }

  function modal(fields, row) {
    editingId = row?.id || null;

    const overlay = document.createElement('div');
    overlay.className = 'joebz-modal-backdrop';

    overlay.innerHTML = `
      <section class="joebz-modal" role="dialog" aria-modal="true">
        <h3 style="font-size:19px;font-weight:800;margin-bottom:4px">
          ${row ? 'Edit record' : 'Add record'}
        </h3>

        <p style="font-size:12px;color:#64748b;margin-bottom:18px">
          Changes are saved to the connected database.
        </p>

        <form id="record-form">
          <div class="joebz-form-grid">
            ${fields.map(([k, label, type, req]) => `
              <label class="joebz-field ${type === 'textarea' ? 'joebz-span-2' : ''}">
                ${esc(label)}
                ${
                  type === 'textarea'
                    ? `<textarea class="joebz-area" name="${k}" rows="3">${esc(valOf(row || {}, k))}</textarea>`
                    : `<input class="joebz-input" name="${k}" type="${type}" ${req ? 'required' : ''} ${type === 'number' ? 'step="0.01"' : ''} value="${esc(valOf(row || {}, k))}">`
                }
              </label>
            `).join('')}

            <label class="joebz-field joebz-span-2">
              Attach document (PDF, image, CSV, or XLSX; max 10 MB)
              <input class="joebz-input" name="attachment" type="file"
                accept=".pdf,.png,.jpg,.jpeg,.webp,.csv,.xlsx">
            </label>
          </div>

          <div class="joebz-modal-actions">
            <button type="button" class="joebz-btn secondary" id="cancel-record">
              Cancel
            </button>

            <button class="joebz-btn" type="submit">Save record</button>
          </div>

          <div id="record-error" class="joebz-auth-error"></div>
        </form>
      </section>
    `;

    document.body.append(overlay);

    listen($('#cancel-record', overlay), 'click', () => overlay.remove());

    listen(overlay, 'click', e => {
      if (e.target === overlay) overlay.remove();
    });

    listen($('#record-form', overlay), 'submit', async e => {
      e.preventDefault();

      const b = e.submitter;
      b.disabled = true;

      try {
        const fd = new FormData(e.currentTarget);
        const data = {};

        fields.forEach(([k]) => {
          data[k] = fd.get(k);
        });

        const payload = {
          module: route().slice(1) || 'dashboard',
          title: data.title || data.item || 'Untitled',
          reference_no: data.reference_no || null,
          record_date: data.record_date || null,
          amount: Number(data.amount || 0),
          status: data.status || 'Open',
          data,
          created_by: currentUser.id
        };

        const res = editingId
          ? await client
              .from('joebz_records')
              .update((({ created_by, ...rest }) => rest)(payload))
              .eq('id', editingId)
              .select()
              .single()
          : await client
              .from('joebz_records')
              .insert(payload)
              .select()
              .single();

        if (res.error) throw res.error;

        const file = fd.get('attachment');

        if (file && file.size) {
          if (file.size > 10 * 1024 * 1024) {
            throw new Error('Attachment exceeds the 10 MB limit.');
          }

          const safe = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');

          const path =
            `${currentUser.id}/${route().slice(1)}/${res.data.id}/${Date.now()}-${safe}`;

          const up = await client.storage
            .from('joebz-documents')
            .upload(path, file, { upsert: false });

          if (up.error) throw up.error;

          const meta = await client
            .from('joebz_attachments')
            .insert({
              record_id: res.data.id,
              module: route().slice(1),
              file_name: file.name,
              storage_path: path,
              uploaded_by: currentUser.id
            });

          if (meta.error) throw meta.error;
        }

        overlay.remove();
        notify('Record saved successfully.');
        await loadRecords();

      } catch (err) {
        $('#record-error', overlay).textContent =
          err.message || 'Unable to save record.';

        b.disabled = false;
      }
    });
  }

  async function loadRecords() {
    const r = route().slice(1);

    const { data, error } = await client
      .from('joebz_records')
      .select('*')
      .eq('module', r)
      .order('created_at', { ascending: false })
      .limit(500);

    if (error) throw error;

    rows = data || [];

    if (rows.length) {
      const a = await client
        .from('joebz_attachments')
        .select('id,record_id,file_name,storage_path')
        .in('record_id', rows.map(x => x.id));

      if (!a.error) {
        const byId = {};

        (a.data || []).forEach(f => {
          (byId[f.record_id] ??= []).push(f);
        });

        rows.forEach(x => {
          x.attachments = byId[x.id] || [];
        });
      }
    }

    drawTable();
  }

  function drawTable() {
    const body = $('#records-body');

    if (!body) return;

    body.innerHTML = rows.length
      ? rows.map(row => `
          <tr>
            <td>
              <b>${esc(row.title)}</b>
              <div style="color:#94a3b8;font-size:11px">
                ${esc(row.reference_no || '')}
              </div>
            </td>

            <td>${esc(row.record_date || 'â€”')}</td>
            <td>${money(row.amount)}</td>
            <td>${esc(row.status || 'â€”')}</td>

            <td>
              ${(row.attachments || []).map(f => `
                <button class="joebz-linkbtn" data-file="${f.id}">
                  ${esc(f.file_name)}
                </button>
              `).join('<br>') || 'â€”'}
            </td>

            <td>
              <div class="joebz-inline-actions">
                <button class="joebz-linkbtn" data-edit="${row.id}">
                  Edit
                </button>

                ${
                  isAdmin() || row.created_by === currentUser.id
                    ? `<button class="joebz-linkbtn" style="color:#dc2626" data-delete="${row.id}">Delete</button>`
                    : ''
                }
              </div>
            </td>
          </tr>
        `).join('')
      : `
          <tr>
            <td colspan="6" class="joebz-empty">
              No records yet. Select â€œAdd recordâ€ to create the first one.
            </td>
          </tr>
        `;

    body.querySelectorAll('[data-edit]').forEach(b => {
      listen(b, 'click', () => {
        modal(
          moduleFields(route()),
          rows.find(x => x.id === b.dataset.edit)
        );
      });
    });

    body.querySelectorAll('[data-delete]').forEach(b => {
      listen(b, 'click', async () => {
        if (!confirm('Delete this record permanently?')) return;

        const { error } = await client
          .from('joebz_records')
          .delete()
          .eq('id', b.dataset.delete);

        if (error) {
          notify(error.message, true);
        } else {
          notify('Record deleted.');
          await loadRecords();
        }
      });
    });

    body.querySelectorAll('[data-file]').forEach(b => {
      listen(b, 'click', async () => {
        const f = rows
          .flatMap(r => r.attachments || [])
          .find(x => x.id === b.dataset.file);

        if (!f) return;

        const { data, error } = await client.storage
          .from('joebz-documents')
          .createSignedUrl(f.storage_path, 60);

        if (error) {
          notify(error.message, true);
          return;
        }

        window.open(data.signedUrl, '_blank', 'noopener');
      });
    });
  }

  function exportCSV() {
    const cols = [
      'title',
      'reference_no',
      'record_date',
      'amount',
      'status'
    ];

    const lines = [
      cols.join(','),
      ...rows.map(r =>
        cols.map(k =>
          '"' + String(r[k] ?? '').replace(/"/g, '""') + '"'
        ).join(',')
      )
    ];

    const a = document.createElement('a');

    a.href = URL.createObjectURL(
      new Blob([lines.join('\r\n')], { type: 'text/csv' })
    );

    a.download = `joebz-${route().slice(1) || 'records'}.csv`;
    a.click();

    URL.revokeObjectURL(a.href);
  }

  async function userAccess() {
    if (!isAdmin()) {
      return `
        <div class="joebz-notice">
          Administrator permission is required to view user access.
        </div>
      `;
    }

    const { data, error } = await client
      .from('profiles')
      .select('id,email,full_name,role,active,created_at')
      .order('created_at');

    if (error) throw error;

    return `
      <div class="joebz-panel">
        <h3 style="font-weight:700;margin-bottom:8px">User access</h3>

        <p style="font-size:13px;color:#64748b">
          Create accounts in Supabase Authentication.
          Set roles and activation status here.
          Never share admin credentials.
        </p>

        <div class="joebz-table-wrap">
          <table class="joebz-table">
            <thead>
              <tr>
                <th>User</th>
                <th>Role</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>

            <tbody>
              ${data.map(u => `
                <tr>
                  <td>
                    <b>${esc(u.full_name || u.email)}</b>
                    <div style="color:#94a3b8">${esc(u.email)}</div>
                  </td>

                  <td>
                    <select class="joebz-select"
                      style="min-width:110px"
                      data-role="${u.id}"
                      ${u.id === currentUser.id ? 'disabled' : ''}>
                      <option value="staff" ${u.role === 'staff' ? 'selected' : ''}>
                        Staff
                      </option>
                      <option value="admin" ${u.role === 'admin' ? 'selected' : ''}>
                        Admin
                      </option>
                    </select>
                  </td>

                  <td>${u.active ? 'Active' : 'Disabled'}</td>

                  <td>
                    <button class="joebz-linkbtn"
                      data-active="${u.id}"
                      data-next="${!u.active}"
                      ${u.id === currentUser.id ? 'disabled' : ''}>
                      ${u.active ? 'Disable' : 'Enable'}
                    </button>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }


  async function loadDashboard() {
    const stats = {
      total: 0,
      amount: 0,
      modules: {},
      recent: []
    };

    // Read visible records in pages so totals are not limited to the
    // first 500 rows shown by an individual module.
    const pageSize = 1000;
    let from = 0;

    while (true) {
      const { data, error } = await client
        .from('joebz_records')
        .select('id,module,title,reference_no,amount,status,created_at')
        .order('created_at', { ascending: false })
        .range(from, from + pageSize - 1);

      if (error) throw error;

      const page = data || [];

      page.forEach(record => {
        const moduleName = record.module || 'other';
        stats.total += 1;
        stats.modules[moduleName] = (stats.modules[moduleName] || 0) + 1;
        stats.amount += Number(record.amount || 0);

        if (stats.recent.length < 8) {
          stats.recent.push(record);
        }
      });

      if (page.length < pageSize) break;
      from += pageSize;
    }

    return stats;
  }

  async function renderDashboard() {
    main.innerHTML = `
      <div class="joebz-module">
        <div class="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div>
            <p class="text-xs uppercase tracking-widest text-slate-400">
              PFRS Books / Overview
            </p>
            <h2 class="text-2xl font-bold text-slate-800">Dashboard</h2>
            <p class="text-sm text-slate-500">
              Joebz Computer Sales and Services
            </p>
          </div>
          <button id="refresh-dashboard" class="joebz-btn secondary" type="button">
            Refresh figures
          </button>
        </div>

        <div id="dashboard-loading" class="joebz-panel">
          Loading live figures from Supabaseâ€¦
        </div>
        <div id="dashboard-content" hidden></div>
        <div id="dashboard-error" class="joebz-notice" hidden></div>
      </div>
    `;

    const loadButton = $('#refresh-dashboard');
    const showError = message => {
      const errorBox = $('#dashboard-error');
      if (errorBox) {
        errorBox.textContent = message;
        errorBox.hidden = false;
      }
      const loading = $('#dashboard-loading');
      if (loading) loading.hidden = true;
      const content = $('#dashboard-content');
      if (content) content.hidden = true;
    };

    const refresh = async () => {
      if (loadButton) {
        loadButton.disabled = true;
        loadButton.textContent = 'Refreshingâ€¦';
      }

      const loading = $('#dashboard-loading');
      const errorBox = $('#dashboard-error');
      if (loading) {
        loading.hidden = false;
        loading.textContent = 'Loading live figures from Supabaseâ€¦';
      }
      if (errorBox) errorBox.hidden = true;

      try {
        const stats = await loadDashboard();
        const content = $('#dashboard-content');
        if (!content) return;

        const countFor = moduleName => stats.modules[moduleName] || 0;
        const moduleLabels = {
          businesses: 'Businesses',
          'chart-of-accounts': 'Chart of Accounts',
          'journal-entries': 'Journal Entries',
          parties: 'Parties',
          inventory: 'Inventory',
          locations: 'Locations',
          transfers: 'Stock Transfers',
          'sales-quotes': 'Sales Quotes',
          'sales-orders': 'Sales Orders',
          pos: 'Point of Sale',
          receivables: 'Receivables',
          'purchase-orders': 'Purchase Orders',
          payables: 'Payables',
          expenses: 'Expenses',
          projects: 'Projects',
          payroll: 'Payroll'
        };

        const moduleCards = Object.entries(moduleLabels)
          .map(([key, label]) => `
            <a class="joebz-dashboard-module" href="#/${key}">
              <span>${esc(label)}</span>
              <strong>${countFor(key).toLocaleString('en-PH')}</strong>
            </a>
          `).join('');

        const recentRows = stats.recent.length
          ? stats.recent.map(record => `
              <tr>
                <td>
                  <b>${esc(record.title || 'Untitled')}</b>
                  <div style="font-size:11px;color:#94a3b8">
                    ${esc(record.reference_no || '')}
                  </div>
                </td>
                <td>${esc(moduleLabels[record.module] || record.module || 'Other')}</td>
                <td>${money(record.amount)}</td>
                <td>${esc(record.status || 'â€”')}</td>
                <td>${record.created_at
                  ? esc(new Date(record.created_at).toLocaleDateString('en-PH'))
                  : 'â€”'}</td>
              </tr>
            `).join('')
          : `<tr><td colspan="5" class="joebz-empty">No records have been saved yet.</td></tr>`;

        content.innerHTML = `
          <div class="joebz-dashboard-grid">
            <section class="joebz-dashboard-card">
              <span>Total records</span>
              <strong>${stats.total.toLocaleString('en-PH')}</strong>
              <small>Records visible to your account</small>
            </section>
            <section class="joebz-dashboard-card">
              <span>Chart of Accounts</span>
              <strong>${countFor('chart-of-accounts').toLocaleString('en-PH')}</strong>
              <small>Saved account records</small>
            </section>
            <section class="joebz-dashboard-card">
              <span>Businesses</span>
              <strong>${countFor('businesses').toLocaleString('en-PH')}</strong>
              <small>Saved business records</small>
            </section>
            <section class="joebz-dashboard-card">
              <span>Sum of recorded amounts</span>
              <strong>${money(stats.amount)}</strong>
              <small>Informational total across modules</small>
            </section>
          </div>

          <div class="joebz-notice">
            These figures are live database summaries, not certified accounting
            balances. The amount total combines the generic Amount field across
            different modules and must not be treated as revenue, assets, profit,
            or a financial statement total.
          </div>

          <section class="joebz-panel">
            <h3 style="font-size:16px;font-weight:800;margin-bottom:14px">
              Module records
            </h3>
            <div class="joebz-dashboard-modules">
              ${moduleCards}
            </div>
          </section>

          <section class="joebz-panel">
            <h3 style="font-size:16px;font-weight:800;margin-bottom:14px">
              Recently saved records
            </h3>
            <div class="joebz-table-wrap">
              <table class="joebz-table">
                <thead>
                  <tr>
                    <th>Name / Description</th>
                    <th>Module</th>
                    <th>Amount</th>
                    <th>Status</th>
                    <th>Date added</th>
                  </tr>
                </thead>
                <tbody>${recentRows}</tbody>
              </table>
            </div>
          </section>
        `;

        if (loading) loading.hidden = true;
        content.hidden = false;

      } catch (error) {
        console.error('Joebz dashboard loading error:', error);
        showError(
          `Unable to load live dashboard figures: ${error.message || 'Unknown database error'}. ` +
          'Check that your signed-in role has SELECT permission and an appropriate Row Level Security policy on joebz_records.'
        );
      } finally {
        if (loadButton) {
          loadButton.disabled = false;
          loadButton.textContent = 'Refresh figures';
        }
      }
    };

    listen(loadButton, 'click', refresh);
    await refresh();
  }

  async function render() {
    const r = route();
    const name = names[r] || 'Module';

    activeLink(r);

    if (r === '/') {
      await renderDashboard();
      return;
    }

    if (r === '/user-access') {
      main.innerHTML = `
        <div class="joebz-module">
          <div class="mb-5">
            <p class="text-xs uppercase tracking-widest text-slate-400">
              PFRS Books / Administration
            </p>
            <h2 class="text-2xl font-bold text-slate-800">User Access</h2>
          </div>
          ${await userAccess()}
        </div>
      `;

      wireUserAccess();
      return;
    }

    if ([
      '/financial-statements',
      '/reports',
      '/journal-book',
      '/ledger'
    ].includes(r)) {
      main.innerHTML = `
        <div class="joebz-module">
          <div class="mb-5">
            <p class="text-xs uppercase tracking-widest text-slate-400">
              PFRS Books / Reports
            </p>
            <h2 class="text-2xl font-bold text-slate-800">
              ${esc(name)}
            </h2>
          </div>

          <div class="joebz-notice">
            This report view is not yet a certified accounting report.
            Post and validate journal entries and chart-of-account mappings
            before relying on financial totals.
          </div>

          <div class="joebz-panel">
            <p class="text-sm text-slate-600">
              Use the Journal Entries module to maintain source transactions.
              A full PFRS report engine requires your approved account mapping
              and reporting rules.
            </p>

            <a class="joebz-btn" href="#/journal-entries"
              style="display:inline-block;margin-top:14px;text-decoration:none">
              Open Journal Entries
            </a>
          </div>
        </div>
      `;

      return;
    }

    main.innerHTML = `
      <div class="joebz-module">
        <div class="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div>
            <p class="text-xs uppercase tracking-widest text-slate-400">
              PFRS Books / Module
            </p>
            <h2 class="text-2xl font-bold text-slate-800">
              ${esc(name)}
            </h2>
            <p class="text-sm text-slate-500">
              Joebz Computer Sales and Services
            </p>
          </div>

          <a href="#/" class="joebz-btn secondary"
            style="text-decoration:none">
            Back to Dashboard
          </a>
        </div>

        <div class="joebz-toolbar">
          <input id="record-search" class="joebz-input"
            style="max-width:300px"
            placeholder="Search loaded recordsâ€¦">

          <div class="flex gap-2">
            <button id="export-csv" class="joebz-btn secondary">
              Export CSV
            </button>

            <button id="add-record" class="joebz-btn">
              + Add record
            </button>
          </div>
        </div>

        <div class="joebz-panel">
          <div class="joebz-table-wrap">
            <table class="joebz-table">
              <thead>
                <tr>
                  <th>Name / Description</th>
                  <th>Date</th>
                  <th>Amount</th>
                  <th>Status</th>
                  <th>Files</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody id="records-body">
                <tr>
                  <td colspan="6" class="joebz-empty">Loadingâ€¦</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <p style="font-size:11px;color:#94a3b8">
          Showing up to 500 most recent records.
          Data is stored in your connected Supabase database.
        </p>
      </div>
    `;

    listen($('#add-record'), 'click', () => {
      modal(moduleFields(r));
    });

    listen($('#export-csv'), 'click', exportCSV);

    listen($('#record-search'), 'input', e => {
      const q = e.target.value.toLowerCase();
      const recordsBody = $('#records-body');

      if (!recordsBody) return;

      recordsBody.querySelectorAll('tr').forEach(tr => {
        tr.hidden = !tr.textContent.toLowerCase().includes(q);
      });
    });

    await loadRecords();
  }

  function wireUserAccess() {
    root.querySelectorAll('[data-role]').forEach(s => {
      listen(s, 'change', async () => {
        const { error } = await client
          .from('profiles')
          .update({ role: s.value })
          .eq('id', s.dataset.role);

        if (error) {
          notify(error.message, true);
          return;
        }

        notify('User role updated.');
      });
    });

    root.querySelectorAll('[data-active]').forEach(b => {
      listen(b, 'click', async () => {
        const { error } = await client
          .from('profiles')
          .update({
            active: b.dataset.next === 'true'
          })
          .eq('id', b.dataset.active);

        if (error) {
          notify(error.message, true);
          return;
        }

        notify('User access updated.');
        await render();
      });
    });
  }

  async function boot() {
    try {
      if (!client) {
        setupScreen();
        return;
      }

      const { data, error } = await client.auth.getSession();

      if (error) throw error;

      const session = data?.session;

      if (!session) {
        authScreen();
        return;
      }

      currentUser = session.user;

      await loadProfile();

      // IMPORTANT:
      // Do not replace document.body.innerHTML here.
      // root and main must remain connected to the page.

      addStyles();
      shellUserBar();

      await render();

      window.addEventListener('hashchange', () => {
        render().catch(e => {
          console.error('Joebz page rendering error:', e);
          notify(e.message || 'Unable to load this page.', true);
        });
      });

      client.auth.onAuthStateChange((_event, s) => {
        if (!s) location.reload();
      });

    } catch (e) {
      console.error('Joebz initialization error:', e);

      authScreen(
        e.message || 'Unable to load your user profile.'
      );
    }
  }

  // Handle navigation using the existing sidebar links.
  listen(root, 'click', e => {
    const a = e.target.closest('a[data-route]');

    if (a) {
      e.preventDefault();
      location.hash = a.dataset.route || '/';
    }
  });

  if (!configured || !client) {
    setupScreen();
    return;
  }

  addStyles();
  boot();

})();
