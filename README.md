# Workgrid

Offline-first desktop project tracker with Sheet, Board, and Timeline views. Built with React + Vite, packaged with Electron for Windows, and optionally synced through your own Supabase Postgres database.

- **Starts empty.** No sample workspaces — first install creates a clean library.
- **Instant & offline.** Every edit is saved on the device immediately, even with no internet.
- **Team sync, optional.** Everyone who pastes the same Supabase connection string works on the same workspaces.
- **No SQL setup.** The sync table is created automatically on first connect.
- **Per-item merging.** Two people editing different work items keep both changes.

## Run it

Requires Node.js 20+.

```bash
npm install

# Desktop app with live reload
npm run dev:desktop

# Production build in the desktop app
npm run desktop

# Browser preview (local only, no Supabase sync)
npm run dev
```

## Build the Windows installer

```bash
npm run dist:win
```

Output: `release/Workgrid-Setup-1.0.0.exe` (x64 NSIS installer).

- Can be built on Windows directly, or from Linux/macOS with Wine installed.
- No code signing certificate is configured. Windows SmartScreen may show a warning until you sign the installer.

## Connect Supabase (2 minutes)

1. Create a project at [supabase.com](https://supabase.com) (any plan works).
2. In the dashboard open **Connect** and copy the **Session pooler** connection string (port `5432`):

   ```text
   postgresql://postgres.<project>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres
   ```

3. In Workgrid, click the sync status at the bottom of the left sidebar → paste the string → **Connect & Sync**.
4. The app creates `public.workgrid_workspaces` automatically. Nothing is uploaded until you create your first workspace.
5. Give the same connection string to every teammate. Each person pastes it into their own desktop app once.

> Use **Session pooler**, not the direct `db.<project>.supabase.co` host: direct connections can be IPv6-only and have low connection limits. The transaction pooler (port `6543`) normally works too, but session mode is the safest with the Node Postgres driver.

### What happens on first connect

- With an empty database and an empty library: the table is created, no rows are written.
- With existing team workspaces: they are pulled into the app.
- With workspaces created offline: they are uploaded and merged into the shared library.

## Offline & collaboration rules

- Sync polls every ~5 seconds while online; edits trigger a sync within ~1 second.
- Offline changes stay on the device and are sent automatically when the connection returns.
- The merge is a three-way merge per workspace, using the last synced state as the base.
- Work items, collaborators, and comments merge by id, so edits to different items never overwrite each other.
- If the same field was changed on both sides, the local edit wins deterministically. The other side picks it up on the next pull (no ping-pong).
- Every workspace row carries a version number. A save only applies if the row is still at the version that was merged, so two people saving at the same instant cannot silently overwrite each other; the app re-pulls, merges again, and retries.
- Deletions propagate. If someone deletes an item while another person is editing it, the edit is kept (resurrected) instead of being silently lost.
- The merge base is stored per database (fingerprinted) in local storage.
- The connection string is stored only on each device in Electron user data:
  - Windows: `%APPDATA%\Workgrid\workgrid-desktop.json`
  - Linux: `~/.config/Workgrid/workgrid-desktop.json`

## Security notes

- The connection string grants full access to the database. Share it only with trusted teammates.
- There is no user authentication: this is a small-team tool, not a public multi-tenant service. Use a dedicated Supabase project.
- For a public or larger deployment, put Supabase Auth + Row Level Security (or an API layer) in front of the database.

## Project layout

```text
electron/
  main.cjs        Electron window + app lifecycle
  preload.cjs     Safe bridge exposing the sync API
  sync.cjs        Postgres pool, auto schema, pull/push handlers
src/
  hooks/
    useWorkspaces.ts  Local library state (localStorage)
    useSync.ts        Polling, offline handling, sync status
  utils/syncMerge.ts  Three-way merge engine
  components/SyncModal.tsx
```

### Sync table

```sql
create table if not exists public.workgrid_workspaces (
  id text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by text,
  version bigint not null default 1
);
```

The app creates this itself and upgrades older tables with the `version` column, but you can run the SQL manually if your database user lacks create-table permissions.

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Browser dev server, local-only mode |
| `npm run dev:desktop` | Vite + Electron with live reload |
| `npm run desktop` | Production web build opened in Electron |
| `npm run build` | Web build into `dist/` |
| `npm run dist:win` | Build the Windows NSIS installer |
| `npm run dist:linux` | Build a Linux AppImage |
| `npm run lint` | TypeScript check |
