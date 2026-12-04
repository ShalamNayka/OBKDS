# OBKDS Frontend Guide

This guide explains how the React frontend is organised and how it works, in plain language, so you can explain it in a viva.

## 1. Technologies and why we use them

| Technology | What it does in OBKDS |
|---|---|
| **React 18** | Builds the UI out of reusable *components* (functions that return HTML-like JSX). |
| **TypeScript (strict)** | Adds types to JavaScript. If the backend sends `risk_score` and we type `riskScore`, the compiler catches it before the app runs. |
| **Vite** | Dev server with instant reload, and the bundler that produces the production build (`npm run build` → `dist/`). |
| **Tailwind CSS** | Utility CSS classes (`px-4`, `text-sm`, `bg-brand-600`) written directly on elements. Brand colours live in `tailwind.config.js`. |
| **React Router 6** | Maps URLs to pages (`/app/documents/5` → `DocumentDetailPage`). |
| **TanStack Query 5** | Fetches server data, caches it, shows loading/error states and refreshes data after changes. |
| **Recharts** | Line, bar and pie charts on the Dashboard and Risk pages. |
| **React Flow (@xyflow/react)** | The interactive dependency graph. |
| **Lucide React** | Icons. |
| **Vitest + React Testing Library** | Unit and component tests. |

## 2. Folder structure

```
frontend/
├── index.html              # The single HTML page; React mounts into <div id="root">
├── vite.config.ts          # Dev proxy (/api → localhost:8000) + test config
├── tailwind.config.js      # Brand colours (indigo "brand", teal "accent") and font
├── Dockerfile / nginx.conf # Production image: build with Node, serve with nginx
└── src/
    ├── main.tsx            # Entry point: sets up QueryClient, Router, AuthProvider, Toaster
    ├── App.tsx             # Every route of the app in one place
    ├── types/index.ts      # TypeScript interfaces matching the API contract
    ├── lib/
    │   ├── api.ts          # fetch wrapper: token, JSON, ApiError, 401 handling, downloads
    │   └── utils.ts        # date formatting, role checks, risk level helpers…
    ├── api/index.ts        # One typed function per backend endpoint (api.documents.list, …)
    ├── context/AuthContext.tsx  # Who is logged in; login / register / logout
    ├── hooks/              # useDebounce, useRunAnalysis, useFindingMutations
    ├── components/
    │   ├── ui/             # Design system: Button, Card, Badge, Modal, Input, Table, Toast…
    │   ├── Logo.tsx        # Original shield + clock logo (inline SVG)
    │   ├── ProtectedRoute.tsx
    │   ├── FindingCards.tsx     # OutdatedCard and ConflictCard
    │   └── ActionFormModal.tsx  # "Create corrective action" form
    ├── layouts/
    │   ├── PublicLayout.tsx     # Marketing navbar + footer
    │   ├── AppLayout.tsx        # Sidebar, top bar, search, notifications, breadcrumbs
    │   └── navigation.ts        # Sidebar items and which role can see them
    ├── pages/
    │   ├── public/         # Home, Features, How It Works, Solutions, Industries, Security, About, Demo
    │   ├── auth/           # Login, Register
    │   └── app/            # The 14 application pages + Document detail + Demo requests
    └── test/               # Test setup and helpers (mockFetch, renderWithProviders)
```

## 3. How routing works

`App.tsx` declares two groups of routes:

- **Public routes** (`/`, `/features`, `/demo`, …) render inside `PublicLayout` (navbar + footer).
- **Application routes** under `/app/*` are wrapped in `<ProtectedRoute>` and render inside `AppLayout`.

`<Outlet />` inside a layout is the placeholder where the current child page appears.

Some routes need a minimum role, e.g. `<ProtectedRoute minRole="admin">` around User Management.

## 4. How authentication works

1. The user submits the login form → `api.auth.login(email, password)` → backend returns `{ access_token, user }`.
2. `AuthContext` saves the token in `localStorage` (`obkds_token`) and stores the user in React state.
3. Every API call goes through `request()` in `lib/api.ts`, which adds `Authorization: Bearer <token>`.
4. On page refresh, `AuthContext` calls `/api/auth/me` to find out who the token belongs to.
5. If the backend ever answers **401** (token expired), `request()` deletes the token and sends the user to `/login`.
6. `ProtectedRoute` redirects to `/login` when there is no user, and shows "Access restricted" if the role is too low.
7. Role-aware UI: `useAuth().can('analyst')` hides buttons a user is not allowed to use (viewers cannot upload, edit or resolve). The backend still enforces permissions — the UI only hides what would fail anyway.

Role order: `viewer < analyst < manager < admin`.

## 5. How data fetching works (TanStack Query)

Reading data:

```ts
const { data, isLoading, error, refetch } = useQuery({
  queryKey: ['outdated', status, severity],   // cache key – changes trigger a refetch
  queryFn: () => api.outdated.list({ status, severity }),
});
```

Every page uses the same pattern: show `<Spinner/>` while loading, `<ErrorState/>` on error (with a *Try again* button), `<EmptyState/>` when the list is empty, otherwise the data.

Changing data:

```ts
const resolve = useMutation({
  mutationFn: ({ id, status }) => api.outdated.update(id, status),
  onSuccess: () => queryClient.invalidateQueries({ queryKey: ['outdated'] }), // refresh lists
});
```

`invalidateQueries` marks cached data as stale so every list that shows it reloads automatically.

Errors from the backend (`{"detail": "..."}`) are converted into an `ApiError` with a readable message, and shown either inline or as a toast.

## 6. Pages

### Public website
- **Home** – hero with the headline, Get Started / Request Demo buttons, a dashboard preview built from real components (not a screenshot), feature cards, the six-step AI workflow, industry use cases, benefits, FAQ accordion and call-to-action.
- **Features / How It Works / Solutions / Industries / Security / About** – marketing pages sharing `PageHero`, `FeatureCard` and `CtaBand` from `pages/public/shared.tsx`. Copy lives in `content.ts`.
- **Request a Demo** – real form. `validateDemo()` checks the fields in the browser (including "use your business email"), then it posts to `POST /api/public/demo-requests`. Shows success and server-error states.
- **Login / Register** – forms using `AuthContext`. Register validates name, email, password length and confirmation.

### Application (`/app`)
1. **Dashboard** – KPI cards, a knowledge-health gauge (SVG), findings trend line chart, documents-by-department bar chart, risk distribution pie, top-risk documents, recent activity and a **Run full analysis** button (`POST /api/analysis/run`).
2. **Documents** – searchable, filterable, paginated table. **Upload** modal with drag-and-drop (PDF/DOCX/TXT, 20 MB max) sends `multipart/form-data`; **Paste text** creates a document from text. Clicking a title opens **Document detail**: metadata, edit modal, re-analyse, download, delete, and tabs for findings, extracted facts and full content.
3. **Integrations** – create a *Web page* integration (backend fetches the URL) or an *API push* endpoint (shows the API key and a ready-to-copy `curl` example). Sync, pause/resume, delete.
4. **Knowledge Explorer** – semantic search (meaning-based, via embeddings) and a table of every extracted fact with filters; outdated facts are highlighted in red.
5. **AI Knowledge Assistant** – chat interface. Each answer shows a confidence bar, warnings (e.g. "a source is outdated") and numbered sources linking to documents. The conversation lives in component state.
6. **Outdated Information** – each finding shows the old statement (red) next to the current statement (green), why it was flagged, severity, confidence and detection method. Resolve, dismiss, reopen, or create a corrective action pre-filled from the finding.
7. **Conflict Detection** – statement A vs statement B side by side, similarity bar and explanation, with the same actions.
8. **Dependency Mapping** – React Flow graph. `graphLayout.ts` puts each department in its own column. Node border colour = risk level, red ring = contains outdated content, edge style = relation type (references / reuses content / similar topic). Click a node to see the impact list from `/api/dependencies/impact/{id}`.
9. **Risk Analysis** – overall risk score, department risk bar chart and a risk register table with explainable risk factors.
10. **Corrective Actions** – kanban board (Pending / In progress / Completed). Change status or assignee from the card, delete, or create new actions. Overdue due dates are shown in red.
11. **Notifications** – full list with mark-read and mark-all-read. The bell in the top bar polls the unread count every 30 seconds.
12. **Audit Logs** (manager+) – paginated table filterable by action and entity type.
13. **User Management** (admin) – create users, change roles, activate/deactivate, delete. Links to **Demo Requests** (manager+), the admin interface for website demo submissions with status updates.
14. **Settings** – edit profile, change password, and (admin only) analysis settings: similarity threshold, duplicate threshold, stale-after days, auto-analyse and notification toggles.

## 7. Key shared components

- **AppLayout** – responsive shell. On mobile the sidebar becomes a slide-in drawer. Contains `GlobalSearch` (debounced 300 ms, calls `/api/search`), `NotificationBell` and `UserMenu`, plus automatic breadcrumbs built from the URL.
- **ui/** – the design system. Every page uses the same `Button`, `Card`, `Badge`/`SeverityBadge`, `Modal`, form fields, `Table` + `Pagination`, `StatCard`, `PageHeader`, `Spinner`, `EmptyState`, `ErrorState` and `toast`, so the app looks consistent.
- **FindingCards** – reused on the Outdated, Conflicts and Document detail pages.
- **useDebounce** – waits until the user stops typing before searching, to avoid one request per keystroke.

## 8. Running and testing

```bash
cd frontend
npm install
npm run dev          # http://localhost:5173 (backend must run on :8000)
npm run test -- --run
npm run build        # type-check + production build into dist/
```

Tests cover: API error parsing and 401 handling, utilities, badges, the protected route (redirect, role restriction), the demo form (validation, successful submit, server error), the Outdated page (render, resolve via PATCH, empty state, viewer permissions), the Dashboard (render, error state, gauge) and the graph layout.
