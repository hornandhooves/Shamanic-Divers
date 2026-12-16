# CLAUDE.md — Shamanic Divers (Tulum, Riviera Maya & Cozumel)

## 1. Project Overview
Commercial and operational web platform for **Shamanic Divers** (Tulum, Riviera Maya & Cozumel; WhatsApp: `+52 984 212 9312`, Instagram: `@Shamanicdivers`, co-branded with Doma Tulum in legacy materials).
Core capabilities:
1. **Brand & Trust Showcase:** About Shamanic Divers (private tours philosophy, standard inclusions, company story), Photo Gallery, Verified Testimonials, and public profiles for 20+ Divemasters / PADI Instructors.
2. **Dive Site Catalog & Tour Packages:** Rich technical profiles for Tulum/Riviera Maya cenotes (open, cavern, deep sinkhole, delicate cavern) and Cozumel ocean sites (reefs, walls, drift, wrecks), plus 1-, 2-, and 3-tank tour packages and add-ons.
3. **Safety-First Recommender Wizard:** Strictly filters by diver certification level (`cert_rank`) and buoyancy requirements before matching visual highlights (halocline, hydrogen sulfide cloud, light beams, stalactites, turtles, drift walls, wrecks).
4. **Private Booking & Stripe Checkout:** Supports individual or private group bookings, date/slot capacity checks, `briefing_language` selection (`en` | `es`), optional add-ons (Dive Computer `$200 MXN`, GoPro + SD Card `$250 MXN`), and Stripe Checkout + Webhooks.
5. **Hybrid Guide Assignment & Admin Console:** Supports both **Weighted Round-Robin Auto-Assignment** (fair distribution across eligible guides) and **Manual Admin Queue / 1-Click Override**, controlled via a system `assignment_mode` setting.
6. **Transactional Email Notifications:** Sends booking confirmation and operations alert emails upon payment confirmation, plus confirmation when a guide is assigned or reassigned.
7. **Multi-Language UI (`i18n`):** Full portal UI and content localization in **English (`en`), Spanish (`es`), French (`fr`), German (`de`), and Russian (`ru`)**, while spoken dive briefings and Divemaster assignments operate strictly in **English (`en`)** and **Spanish (`es`)**.

## 2. Mandatory Tech Stack
- **Framework:** Next.js 15+ (App Router, strict TypeScript, Server Actions).
- **Styling & UI:** Tailwind CSS + shadcn/ui + Lucide Icons.
- **Database, Auth & Storage:** Supabase (PostgreSQL, Row Level Security, Supabase Auth, Supabase Storage).
- **Payments:** Stripe Checkout + Webhook handler (`/api/webhooks/stripe`).
- **Notifications:** Transactional email service (e.g., Resend) triggered from server-side webhook/assignment flows.
- **Internationalization:** Locale routing (`en`, `es`, `fr`, `de`, `ru`) with JSON dictionaries (`messages/*.json`) for static UI copy and localized JSONB maps (`{ "en": "...", "es": "...", "fr": "...", "de": "...", "ru": "..." }`) with `en` fallback for database records.

## 3. Visual Identity (Design System)
- **Aesthetic:** Boutique, organic, immersive Mayan underworld & Caribbean ocean aesthetic.
- **Color Palette:**
  - Deep Abyss / Primary Dark: `#071923`
  - Cenote Turquoise / Primary Brand: `#0D9488`
  - Warm Sand / Light Surface: `#F8F6F1`
  - Amber Gold / Primary CTA: `#D97706`
- **Typography:** Clean geometric sans-serif (`Plus Jakarta Sans` or `Inter`) supporting Latin diacritics (`es`, `fr`, `de`) and Cyrillic (`ru`).

## 4. Non-Negotiable Business & Safety Rules
1. **Certification Hierarchy (`cert_rank`):**
   - `0`: First Dive Experience / Uncertified (Discover Scuba Diving — shallow open cenotes like Casa Cenote and reef dives up to 10m)
   - `1`: Open Water Diver (OWD) or equivalent (up to 18m — e.g., Dos Ojos, Carwash, Casa Cenote, reef dives)
   - `2`: Advanced Open Water Diver (AOWD) or equivalent (deep cenotes like The Pit & Angelita, delicate/dark caverns like Dreamgate, Taak Bi Luum, Taak Bi Ha, and deeper Cozumel walls/drift/wrecks)
   - `3`: Cavern / Intro to Cave / Full Cave / Technical
   - *Rule:* Never recommend or allow booking a site or package where `min_cert_rank > customer_cert_rank`.
2. **Delicate Cavern & Buoyancy Flag (`requires_buoyancy_check`):**
   - Sites such as **Cenote Dreamgate** require demonstrated buoyancy control and Divemaster approval. Display a clear safety notice on the site card and booking summary.
3. **Cenote Guide & Briefing Language Rules:**
   - If a site or package includes `'cenote_cavern'` or `'cenote_cave'`, only guides with `is_cave_certified === true` are eligible.
   - Guide `languages` are strictly `'en'` and/or `'es'`. Every booking requires `briefing_language` (`'en'` | `'es'`), and eligible/assigned guides must speak that `briefing_language`.
4. **Legal Camera Notice:**
   - Guides cannot film or record video inside cenotes by law/park rules (ocean dives only). Surface this notice clearly whenever the GoPro rental add-on (`$250 MXN`) is displayed.
5. **Standard Tour Inclusions & Add-Ons:**
   - Default standard tour timing is `08:30 AM` pickup with fresh orange juice & fruit, private ground transport, PADI Instructor/Divemaster, entrance fees, Mexican snacks, and scuba gear (including dive lights).
   - Optional add-ons: Dive Computer (`$200 MXN`) and GoPro Camera + SD Card (`$250 MXN`).
6. **Booking & Hybrid Assignment State Machine:**
   - Booking statuses: `'pending_payment'`, `'paid_unassigned'`, `'auto_assigned_pending_confirmation'`, `'guide_assigned'`, `'completed'`, `'cancelled'`.
   - Upon Stripe `checkout.session.completed`:
     - If `system_settings.assignment_mode === 'auto_round_robin'`, atomically select an eligible guide (`is_active`, matching `zones`, `max_cert_rank`, `is_cave_certified`, and `briefing_language`) with the lowest `assigned_count` / oldest `last_assigned_at`, increment their assignment tracking, and set status to `'auto_assigned_pending_confirmation'`.
     - If `system_settings.assignment_mode === 'manual_queue'`, set status to `'paid_unassigned'`.
   - Admins can reassign any eligible guide in 1 click at any time.

## 5. Coding Conventions
- Keep components modular and strongly typed using interfaces in `/types/database.ts`.
- Validate all forms, add-ons, and Server Actions with `zod`.
- Execute all availability checks, round-robin guide selection, email notifications, and payment mutations on the server (Server Actions or Route Handlers).
- Write all code, comments, SQL, environment variables, and documentation in English.