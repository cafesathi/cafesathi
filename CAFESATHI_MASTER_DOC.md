# CafeSathi Master Documentation

Multi-cafe QR ordering, billing and loyalty SaaS. Support: WhatsApp 9813231752.
Live: `cafesathi.github.io/cafesathi` (GitHub Pages). Repo: `cafesathi/cafesathi`, branch `main`.

## 1. Architecture

| Layer | Detail |
|---|---|
| Frontend | One static file `index.html` (vanilla JS, hash routing). Built from `src/*.js` and `src/00_head.html` by `python3 src/build.py`. |
| Backend | Supabase project `fiuyvhceyvlomkxbdame`: Postgres with Row Level Security, `SECURITY DEFINER` RPC functions, PostgREST. The browser only holds the publishable key. |
| Hosting | GitHub Pages. `404.html` redirects `/superadmin` to the hidden admin login. |
| Photos | Stored in `item_photos` and `photo_bank`. Free sources (Unsplash, Wikimedia) are fetched with a Pixabay key kept only in the Supabase secret `PIXABAY_KEY`. |
| Voice | Browser Web Speech API only: SpeechRecognition for voice search, SpeechSynthesis for alerts. No paid service. |
| Payments | Direct UPI deep link `upi://pay?pa=...&am=TOTAL`. No gateway, no fees. Cash and card are recorded by staff. |

All tables have RLS enabled with no public policies. Every read and write goes through an RPC that checks the caller.

## 2. Routes

| Route | Who | Purpose |
|---|---|---|
| `#` (root) | Public | Landing page with "Register Your Cafe (Free Trial)" and "Cafe Owner / Staff Login". |
| `#join`, `#join-CODE` | Public | Cafe registration (optional referral code). |
| `#login` | Owner / Staff | Owner login by mobile + PIN. Staff login by Cafe ID. |
| `#o-<slug>` | Owner, Manager, Waiter | Staff panel. The PIN decides the role. |
| `#k-<slug>` | Chef | Kitchen login and display. |
| `#c-<slug>-t<N>[-k<M>]` | Customer | Table QR. `t0` is takeaway. |
| `#r-<slug>-<rno>-<CODE>` | Customer | Receipt link. |
| `#recover` | Owner | PIN recovery with Master Key. |
| `#team`, `#advertise` | Public | Sales team, advertiser pages. |
| `#admin`, `#/admin`, `/superadmin` | Super Admin only | Hidden login. Not linked anywhere. |

## 3. Roles

| Role | Sign-in | Scope |
|---|---|---|
| Super Admin | Hidden `#admin`, email + password (Supabase Auth) | All cafes, billing, ads, notices, removals, platform settings. |
| Cafe Owner | Mobile + Security PIN | Everything in their cafe. Only role that can change settings, PINs, staff, settlement PIN. |
| Manager | Staff PIN (preset) | Counter and floor. Permissions set by the owner. |
| Waiter | Staff PIN (preset) | Only the assigned table range. No revenue or settings. |
| Chef / Kitchen | Staff PIN at `#k-<slug>` | Approved orders only, timers, stock toggle. |
| Customer | Mobile number (no password) | Own orders, tab, rewards. |
| Sales team / Advertiser | Platform staff and ad company records | Referrals and ad campaigns. |

Security: 5 wrong PINs lock sign-in. The settlement PIN locks for 15 minutes after 5 wrong tries. PINs are stored as bcrypt hashes.

## 4. Permissions (14)

`orders_view`, `orders_manage` (includes view), `orders_cancel` (includes manage), `tables_view`, `tables_manage` (includes view), `billing_view`, `billing_collect` (includes view), `menu_view`, `menu_edit` (includes view), `customers_view`, `customers_reach` (includes view), `reports_view`, `qr_manage`, `offers_manage`.

Presets: Waiter = `orders_manage, tables_manage, menu_view`. Chef = `orders_manage, menu_view` (owner grants `orders_cancel` and `menu_edit` if wanted). Every staff PIN can also carry a table range (from, to).

Gate: the function `_auth(slug, pin, roles)` is the single check. It reads `perm_map(fn, perm, label, logit)`. A `perm` is a permission name, `*` (any signed-in user) or `OWNER`. `_range_ok` enforces the waiter table range. `logit` writes `cafe_log`.

| Permission | RPC functions |
|---|---|
| OWNER only | owner_settings, owner_notif_save, owner_profile_save, owner_brand_save, owner_staff_save/list/delete/reset_pin, owner_set_pins, owner_set_mode, owner_settle_pin_set, owner_backup, owner_lockdown, owner_guard_save, owner_sec_save, owner_visit_rules_save, owner_renew_submit |
| orders_manage | owner_order_status, owner_add_items, owner_set_ordering, owner_tab_add |
| orders_cancel | owner_cancel_order |
| tables_manage | owner_call_accept, owner_call_done, owner_move_table, owner_reset_session, owner_guard_newcode |
| billing_collect | owner_pay_session, owner_pay_table, owner_settle_tab, owner_bday_verify |
| billing_view | owner_payments, owner_tab_list |
| menu_edit | owner_menu_save, owner_photo_save, owner_item_off, owner_combo_save, owner_combo_delete |
| reports_view | owner_report, owner_hisaab, owner_feedback |
| customers_view / reach | owner_crm / owner_crm_save, owner_wa_url, owner_visit_redeem |
| offers_manage | owner_deals_save |
| qr_manage | owner_qr_reprint, owner_qr_vers |
| any signed-in | owner_data, owner_extra, owner_login_log |

## 5. Database tables

| Table | Purpose |
|---|---|
| `cafes` | One row per cafe: slug, name, plan, menu (jsonb), brand (jsonb: UPI ID, review link, GST), deals (happy hours), notif (alert modes), mode (`smart` or `menu`), PIN hashes, settlement PIN hash and lockout. |
| `cafe_staff` | Staff: name, preset, PIN hash, perms, table range (`tbl_from`, `tbl_to`), active. |
| `cafe_log` | Audit trail of staff actions. |
| `perm_map` | Permission for each RPC. |
| `sessions` | One open bill per customer per cafe (table, code, token, paid state). |
| `orders` | Orders with `lines` (jsonb), status (new, accepted, prep, ready, served, rejected), ETA, reason, station. |
| `calls` | Waiter calls with reason, accepted time and accepted-by. |
| `payments` | Paid receipts (number, code, mode, amount, slip). |
| `tabs`, `tab_lines` | Running tab for digital menu cafes. Lines are append-only: a database trigger blocks any update or delete. |
| `guests` | Customer records: visits, stamps, birthday, promo consent. |
| `visit_log`, `visit_claims`, `bday_coupons`, `claims`, `promos` | Loyalty, rewards, birthday codes and offers. |
| `feedback` | Star ratings and comments. Private to the owner. |
| `item_photos`, `photo_bank` | Menu photos and the shared photo bank. |
| `crm_sent`, `guard_fail`, `pin_attempts` | Reminders sent, table-code failures, PIN lockouts. |
| `join_requests`, `removal_requests`, `renewals` | Registrations, cafe removal and plan renewals. |
| `platform_payments`, `platform_settings`, `platform_staff`, `admins` | Platform billing, settings, sales team, super admins. |
| `platform_ads`, `ad_companies`, `ad_requests`, `ad_payments`, `ad_events` | Advertising module. |
| `notices`, `audit_log`, `app_secret` | Admin notices, admin audit, server-side secrets. |

## 6. Workflows

**Order (smart mode).** Customer scans `#c-slug-tN`, checks in with a mobile number, adds items (options, notes, voice search), places the order. The owner or manager accepts (or auto-accept is on). The chef sees only approved orders and sets a preparation time. The chef marks Ready. The waiter for that table sees it in Ready to Serve and taps Mark Served. Payment is collected at the counter (cash, UPI, card) and a receipt is issued.

**Waiter call.** Customer picks Water, Cutlery, Cleaning or Ask for Bill. Staff in range get an alert, tap Accept Call, then Mark Completed. An escalated call is shown first with a Priority tag.

**Alert modes.** Owner: Classic Ting or Silent. Waiter: Alarm Ring Tone, Polite Voice (Urdu or English script) or Silent. Settings, "Apply the same to both" and Test buttons are in Notification Settings and the bell menu. Voice uses the phone's free speech engine and falls back to Hindi or English if no Urdu voice is installed.

**Running tab (digital menu mode).** Customer or waiter adds items and taps Confirm and Lock Items. Prices are recomputed on the server. Locked lines can only be added to. Scanning any QR of the cafe and entering the same mobile number reloads the full unpaid tab. After payment, the owner or waiter enters the 4-digit Settlement PIN (on the counter screen or on the customer's phone). The tab is archived as Paid with a receipt number and the customer's tab resets to zero.

**UPI.** The owner saves a UPI ID in the menu editor. Checkout and the live bill show "Pay Online via UPI (GPay / PhonePe / Paytm)" with the amount pre-filled, next to "Pay Cash / Counter".

**Combos.** The owner bundles 2 or more menu items at a special price. A combo is stored as a special menu item in the category "Combo Offers", so carts, orders, kitchen tickets and tabs work unchanged. Customers always see the category. With no active combo it shows "No Combo Offers Available Right Now".

**Growth.** Happy hours (daily windows, days and items) switch offers on and off automatically. "Your Usual / Order Again" re-orders a guest's last order. "Pairs Well With" suggests a drink or dessert in the cart. Split Bill shows the share for 2 to 6 people. A 4 or 5 star rating shows a thank-you with a Google review button only if the owner saved a link. Ratings of 1 to 3 stay private.

**Subscription.** Cafes have a plan end date. Expired cafes show as closed. Owners submit renewal by UPI with a transaction ID. The Super Admin verifies it and extends the plan.

## 7. Deployment

1. Run the SQL files `v2.sql` to `v19.sql` in order in the Supabase SQL editor (each ends with "Success").
2. Upload `index.html` (and `404.html`) to the repo root. If GitHub names the file `index (N).html`, rename it to `index.html`.
3. Wait one to two minutes for GitHub Pages to publish.

Custom domain: add a `CNAME` file and set the domain in repo Settings, Pages. The hash routes keep working.

## 8. Security rules

- Never put a Supabase service_role key, database password or any admin password in the frontend or repo.
- The Pixabay key lives only in the Supabase secret `PIXABAY_KEY`.
- The Super Admin login is not linked from any public page.
- SMS or OTP two-factor sign-in is intentionally not provided.
