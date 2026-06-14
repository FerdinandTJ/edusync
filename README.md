# EduSync

EduSync is an offline-first academic grading system for teaching assistants, lecturers, and instructors who need to grade practical assignments in rooms with unreliable internet access.

The app caches course, group, student, and grade data locally, lets graders input scores and feedback while offline, then syncs queued changes to Supabase when the connection is available again.

## Features

- Supabase email/password authentication.
- Course, group, and student management.
- Optional group-based roster filtering per course.
- CSV/XLS/XLSX roster import.
- Offline-first grading with IndexedDB.
- Local pending sync queue.
- Existing grade sync from Supabase to local cache.
- Grade recap view.
- PWA support with manifest, service worker, and iOS web app metadata.
- Supabase PostgreSQL schema included.

## Tech Stack

- React
- TypeScript
- Vite
- Tailwind CSS
- Dexie / IndexedDB
- Supabase Auth
- Supabase PostgreSQL
- Vercel-ready static deployment

## Project Structure

```txt
.
├── public/
│   ├── manifest.webmanifest
│   ├── pwa.svg
│   └── sw.js
├── src/
│   ├── hooks/
│   ├── lib/
│   ├── App.tsx
│   ├── main.tsx
│   └── styles.css
├── supabase/
│   ├── schema.sql
│   └── dev-disable-rls.sql
├── .env.example
└── package.json
```

## Local Setup

Install dependencies:

```bash
npm install
```

Create environment file:

```bash
cp .env.example .env
```

Fill in:

```env
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-supabase-anon-key
```

Run the app:

```bash
npm run dev
```

Build for production:

```bash
npm run build
```

Lint:

```bash
npm run lint
```

## Supabase Setup

1. Create a Supabase project.
2. Open **SQL Editor**.
3. Run the full SQL file:

```txt
supabase/schema.sql
```

This creates:

- `profiles`
- `courses`
- `groups`
- `students`
- `grades`
- auth profile trigger
- basic RLS policies

For local MVP development, RLS can be disabled temporarily by running:

```txt
supabase/dev-disable-rls.sql
```

Do not use disabled RLS for production deployments.

## User Roles

New signed-up users are created as:

```txt
asisten
```

To make a user a lecturer/admin:

```sql
update public.profiles
set role = 'dosen'
where email = 'your-email@example.com';
```

The `dosen` role is intended for academic data management.

## Roster Import Format

EduSync supports `.csv`, `.xls`, and `.xlsx` files.

For courses without groups:

```csv
NIM,NAMA
230001,Budi Santoso
230002,Siti Aminah
```

For courses with groups:

```csv
NIM,NAMA,KELOMPOK
230001,Budi Santoso,Kelompok 1
230002,Siti Aminah,Kelompok 2
```

If the selected course uses groups, missing groups from the import file are created automatically.

Students are upserted by:

```txt
course_id + NIM
```

This means importing the same file again updates existing students instead of creating duplicates.

## Offline Workflow

1. Login while online.
2. Click **Sync** to cache courses, groups, students, and existing grades.
3. Go offline.
4. Open **Grading** and input scores/feedback.
5. EduSync stores changes locally in IndexedDB.
6. When online again, click **Sync** or wait for automatic sync.
7. Pending grade mutations are uploaded to Supabase.

## Deployment on Vercel

Import the GitHub repository into Vercel.

Use these settings:

```txt
Framework Preset: Vite
Build Command: npm run build
Output Directory: dist
Install Command: npm install
```

Add environment variables in Vercel:

```txt
VITE_SUPABASE_URL
VITE_SUPABASE_ANON_KEY
```

After deployment, update Supabase Auth settings:

1. Open Supabase dashboard.
2. Go to **Authentication > URL Configuration**.
3. Set **Site URL** to your Vercel production URL.
4. Add redirect URL:

```txt
https://your-project.vercel.app/**
```

## PWA on iPhone

iOS does not show a separate install prompt like Android Chrome. To install:

1. Open the deployed EduSync URL in Safari.
2. Tap Share.
3. Choose **Add to Home Screen**.
4. Open EduSync from the Home Screen icon.

When launched from the Home Screen, EduSync runs as a standalone web app.

## Current Limitations

- RLS policy should be reviewed before real multi-user production use.
- Conflict handling is simple: newer remote grade data can supersede older local mutations.
- CSV/Excel export is not implemented yet.
- Automated tests are not implemented yet.
- Large spreadsheet parser dependency increases production bundle size.

## License

This project is currently private/unlicensed unless a license file is added.
