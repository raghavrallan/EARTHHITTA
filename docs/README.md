# Earthhitta documentation

Earthhitta is a botanical apothecary storefront. The public pages follow the Google Stitch project **Earthhitta Botanical Wellness Storefront**. Supabase Auth and Postgres are the backend.

Start here, then read the document that matches the question.

| Question | Document |
| --- | --- |
| What is this product? | [PROJECT_OVERVIEW.md](PROJECT_OVERVIEW.md) |
| How is the code arranged? | [APPLICATION_ARCHITECTURE.md](APPLICATION_ARCHITECTURE.md) |
| What is broken, and what was fixed? | [BUGS.md](BUGS.md) |
| Which Stitch screens exist? | [STITCH_DESIGN_INVENTORY.md](STITCH_DESIGN_INVENTORY.md) |
| What is the storefront design source of truth? | [design.md](design.md) |
| Which routes exist? | [PAGE_INVENTORY.md](PAGE_INVENTORY.md) |
| What happens when someone shops? | [APPLICATION_WORKFLOWS.md](APPLICATION_WORKFLOWS.md) |
| What is in the database? | [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md) |
| How do I run Supabase? | [SUPABASE_CONFIGURATION.md](SUPABASE_CONFIGURATION.md) |
| Who can do what? | [AUTHENTICATION_AND_AUTHORIZATION.md](AUTHENTICATION_AND_AUTHORIZATION.md) |
| Security headers, CSP, redirects, CSRF? | [SECURITY.md](SECURITY.md) |
| Which server actions exist? | [API_AND_SERVICE_DOCUMENTATION.md](API_AND_SERVICE_DOCUMENTATION.md) |
| How do I import the HTTP routes into Apidog? | [apidog/earthhitta.openapi.json](apidog/earthhitta.openapi.json) |
| What are the store rules? | [BUSINESS_LOGIC.md](BUSINESS_LOGIC.md) |
| How do inventory, delivery, payment, and jobs work? | [OPERATIONS.md](OPERATIONS.md) |
| Which features have tests? | [features/FEATURE_MAP.md](features/FEATURE_MAP.md) |
| How is it tested? | [TESTING_STRATEGY.md](TESTING_STRATEGY.md) |
| How is it deployed? | [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md) |
| What is done? | [audit/IMPLEMENTATION_MASTER_AUDIT.md](audit/IMPLEMENTATION_MASTER_AUDIT.md) |
| What should the admin desk change next? | [audit/ADMIN_ROADMAP.md](audit/ADMIN_ROADMAP.md) |
| What is Phase 1 (admin PRs) exactly? | [phases/phase-1.md](phases/phase-1.md) ([phases index](phases/README.md)) — five PRs shipped into `shop-on-supabase` (#30, #32, #23, #24, #25); plus data #29 |
| What is Phase 2 (keys, tracking, stock, pack page, SEO)? | [phases/phase-2.md](phases/phase-2.md) ([phases index](phases/README.md)) — all five PRs shipped (#56, #61, #59, #58, #62) |
| What is Phase 3 (major release, waves 3A–3G)? | [phases/phase-3.md](phases/phase-3.md) ([phases index](phases/README.md)) — Wave **3A shipped 5/5** (#72, #75, #73, #78, #80); Wave **3B shipped 5/5** (#82/#86, #87/#88, #89/#90, #91/#92, #93/#94); Wave **3C shipped 5/5** (#97/#98, #99/#100, #101/#102, #103/#104/#105, #106/#107); Wave **3D shipped 5/5** (#109/#110, #111/#112, #113/#114, #115/#116, #118/#119); Wave **3E shipped 5/5** (#121/#123, #125/#126, #127/#128, #129/#130, #131/#132); Wave **3F shipped 5/5** (#134/#135, #136/#137, #138/#139, #140/#141, #142/#143) — Phase 3 now **30/36** PRs merged (36 PRs total; Wave 3G = 6 remaining); `www.earthhitta.com` cutover deferred until Phase 3 completes |
| What is Phase 4 (Razorpay, Shiprocket & crons, `v3.0.0`)? | [phases/phase-4.md](phases/phase-4.md) ([phases index](phases/README.md)) — Approved (owner sign-off 2026-12-24; 15 PRs in waves 4A–4C); queued to start automatically once Phase 3 wraps |
| What is Phase 5 (full-project security & leak audit, `v4.0.0`)? | [phases/phase-5.md](phases/phase-5.md) ([phases index](phases/README.md)) — Approved (owner sign-off 2026-12-24; 10 PRs in waves 5A–5B); waits for owner's explicit go-ahead after Phase 4 |
| Where is the behavior changelog? | [audit/CHANGELOG.md](audit/CHANGELOG.md) (there is no `docs/CHANGELOG.md`) |
