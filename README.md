# Joebz PFRS Ledger — GitHub Edition

This package replaces the old Base44-hosted page with a static frontend for **GitHub Pages** and an independent **Supabase** backend for authentication, database records, access control, and private document storage.

## What is included

- Original Joebz dashboard layout and stylesheet retained.
- GitHub Pages entry point: `index.html`.
- No Base44 SDK, Base44 API, Base44 account, or Base44 host is used by this package.
- Supabase email/password sign-in (public sign-up is intentionally disabled).
- Staff/admin profiles and row-level security (RLS).
- Generic create, read, update, and delete records for the existing navigation modules.
- CSV export for module records, with dashboard printing for Journal Entries.
- Private file attachments (PDF, PNG/JPG/WEBP, CSV, XLSX; 10 MB maximum) with short-lived signed download links.
- SQL setup for private document storage bucket and access policies.
- `supabase/schema.sql` creates the database objects and security policies.

## Important: hosting is not the database

GitHub Pages only serves the HTML, CSS, and JavaScript. It does not run a private database or secure server code. Supabase is the separate backend in this build. Do not place a database password or Supabase `service_role` key in frontend files.

## Setup

### 1. Create Supabase backend

1. Create a project at https://supabase.com/.
2. Open **SQL Editor** in the Supabase dashboard.
3. Paste and run the complete `supabase/schema.sql` file.
4. Open **Project Settings → API** and copy the Project URL and `anon` / publishable public key.
5. Edit `supabase-config.js` and replace the two placeholder values.
   - `SUPABASE_URL`: your project URL.
   - `SUPABASE_ANON_KEY`: your anon/publishable public key.
   - Never use the `service_role` / secret key here.

### 2. Create the first administrator

1. In Supabase, open **Authentication → Users**.
2. Add a user with your administrator email and a strong password.
3. The SQL trigger automatically creates a staff profile for the new account.
4. In **SQL Editor**, run this command after replacing the email:

```sql
update public.profiles
set role = 'admin'
where email = 'YOUR-ADMIN-EMAIL@example.com';
```

5. Sign in to Joebz using that email and password.
6. Create staff accounts in Supabase **Authentication → Users**. They receive the `staff` role by default. The in-app User Access screen lets an administrator change staff/admin roles and disable accounts.

### 3. Publish on GitHub Pages

1. Create a GitHub repository, for example `joebz-pfrs-ledger`.
2. Upload the contents of this folder to the repository root (not the ZIP file itself).
3. Commit the files to the `main` branch.
4. Open **Settings → Pages**.
5. Under **Build and deployment**, select **Deploy from a branch**.
6. Choose branch `main` and folder `/ (root)`, then save.
7. Wait for GitHub Pages to finish deploying. The URL will look like:

   `https://YOUR-GITHUB-USERNAME.github.io/joebz-pfrs-ledger/`

## Existing modules and current implementation scope

The original supplied archive contains a saved dashboard page, a stylesheet, and a small navigation script. It does not contain the original Base44 source project, backend functions, database schema, authentication configuration, or historical database records. Therefore this package rebuilds the visible navigation modules using a common secure record store. It does **not** recreate undocumented Base44 workflows or migrate old Base44 data.

The Journal Entries module currently stores flexible journal-entry fields and notes, but it is not a complete double-entry posting engine. The Financial Statements, Ledger, Journal Book, and Reports screens are explicitly marked as not certified / not yet implemented. Do not use this package as a production accounting system until account mapping, debit/credit validation, posting controls, audit trail, backups, and report calculations have been reviewed and tested by a qualified accounting professional.

## Security checklist

- Keep the GitHub repository private if you do not want source code/configuration exposed. GitHub Pages availability and repository plan rules may vary; do not assume a private repository makes a published site private.
- The Supabase anon/public key is designed for browser use; RLS is the actual data-access boundary.
- Never commit Supabase service-role keys, database passwords, or private credentials.
- Enable MFA for administrator accounts.
- Configure Supabase backups and review authentication/session settings.
- Restrict Supabase Auth user creation to administrators; disable public sign-ups in Supabase Auth settings.
- Test staff and admin permissions with separate accounts before entering real records.

## Local preview

You can open `index.html` directly for the setup screen, but use VS Code Live Server or another static server for normal testing. Once configured, the app requires internet access to reach Supabase and its CDN library.
