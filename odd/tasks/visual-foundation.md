# Local visual foundation
Objective: approved minimalist/modern visual system with reusable components, green accent, icon motion, skeletons and spinners across existing local screens.
Route: inline; runner: pnpm test, typecheck, build, Chrome CDP visual checks. No Git/commits/PR/remote services authorized.

## Specs
- S1: User: "quiero q sea minimalista, moderna"; "prefiero verde". Green emerald is the primary accent; orange is out. Light neutral surfaces, white cards, Geist, generous spacing and no decorative gradients/glass.
- S2: "todos los compoentes q hagas sean reutilizables y se reutilicen en toda la app ... unica estetica". All current screens compose shared primitives/patterns; routes do not define local colors, buttons, badges or status messages.
- S3: "los botones tengan iconos con pequenas animaciones al pasar el mousse acorde a la accion". Interactive icons are static at rest and animate semantically on hover/focus/click in 150–250 ms with transform/opacity, respecting prefers-reduced-motion.
- S4: "agrega skeletons o spinners donde consideres". First loads use shaped skeletons; mutations use in-button spinners and disabled controls; admin blocks only the affected card; never both for one operation.
- S5: Reuse approved shadcn/ui + Tailwind v4, preserve all auth/commerce behavior and local-only guards; no catalogue, public listings, cart, favorites, ads or metrics; verify mobile/desktop, no horizontal overflow and persistence after reload.

## Tasks
- T1 [S1,S2,S5] inline — checked: Tailwind v4/shadcn foundation, tokens, app shell and shared components. No commit authorized. Risk: item 5 (toolchain).
- T2 [S2–S4] inline — checked: all current routes rebuilt from shared components with skeletons/spinners and semantic icon motion. No commit authorized. Risk: item 2 (shared UI contract).
- T3 [S1–S5] inline + independent checks — checked: tests/typecheck/build/audit, Chrome screenshots at 390/1280, no overflow, hover transform, spinner, approval persisted after reload. No independent verifier: presentational change with no new security/data boundary. No commit authorized.

## Log
- L1: User approved green, minimalist/modern, reusable components and icon hover animations; reference images remain aesthetic-only.
- L2: Installed Tailwind v4, shadcn source components, lucide, cva, clsx, tailwind-merge. Pinned versions. Audit found vulnerabilities in the shadcn CLI runtime dependency; removed it and vendored the required data-* variants in app.css. Audit clean.
- L3: Components: AppShell, PageHeader, StatusBadge, EmptyState, InlineAlert, SubmitButton, MotionIcon, ListSkeleton, DetailSkeleton. Screens: home, auth, mailbox, my commerces, editor, admin.
- L4: Browser checks via headless Chrome/CDP in an external scratch: 390 and 1280 wide, document scrollWidth equals clientWidth, hydration true, approve hover transform matrix(1.1), pending aria-busy/spinner true, approval persisted after reload, admin history contains approve.
- L5: Final pnpm test 7/7, preview test 7/7, typecheck/build pass, pnpm audit clean, UI detector []. Only local screens changed; auth/commerce guards preserved. No Git, commits or remote operations.
- L6: Remaining: manual review of real content/imagery, final brand decision, public catalogue screens and lower navigation when enough destinations exist.
- L7: Anonymous visits to private pages now redirect to `/auth/login`; non-admin visits to administration redirect to `/commerces`, covered by integration tests. Final checks after the redirect: 7/7 dev, 7/7 preview, typecheck/build, audit clean, UI detector [].
