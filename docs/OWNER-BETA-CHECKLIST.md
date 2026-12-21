# Indaba Cart — owner's beta checklist

Tick these off yourself before and during the beta. Testers use the
friendlier page at `/beta-test` (share that link on WhatsApp).

## A. Before you invite anyone
- [ ] **Vercel env vars set** (Project → Settings → Environment Variables), then redeploy:
  - [ ] `MONGODB_URI`, `AUTH_SECRET`, `NEXT_PUBLIC_SERVER_URL=https://indabacartv2.vercel.app`
  - [ ] `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` (and the Google console lists `https://indabacartv2.vercel.app/api/auth/callback/google` as a redirect URI)
  - [ ] `RESEND_API_KEY`, and `SENDER_EMAIL` (e.g. `orders@indabacart.com`) on a domain **verified in Resend** — without it emails only reach the Resend account owner
  - [ ] `UPLOADTHING_TOKEN` (product photos)
  - [ ] Paynow integration id/key. While Paynow is in **test mode** also set `PAYNOW_TEST_AUTH_EMAIL` to the merchant's registered Paynow email; remove it once the integration is live
  - [ ] `NEXT_PUBLIC_ECOCASH_NUMBER` and `NEXT_PUBLIC_ECOCASH_NAME`
  - [ ] `ANTHROPIC_API_KEY` (only when you want the AI chat live)
- [x] **Atlas**: uptime ping on `/api/health` every 10 min runs from GitHub Actions (`.github/workflows/uptime.yml`); GitHub emails you if it fails
- [ ] **Admin login works** on the live site (`/admin` loads after signing in)
- [ ] Contact Us, About, Privacy, Returns pages show real details (done — re-read them once)
- [ ] Decide what to do with the seeded demo products (kept for now; vendors will see them)
- [ ] Admin → Settings → payment methods match what you actually accept

## B. Run through it yourself (30 minutes)
Use a private/incognito window for "buyer", your normal one for admin.
- [ ] Sign up on your phone (Safari **and** the WhatsApp/Facebook in-app browser)
- [ ] Guest cart → sign in → cart still there → sign out → cart empty → sign in → cart back
- [ ] Place a Cash On Delivery order; see it in **Admin → Orders**
- [ ] Place a Paynow order with a small amount; confirm it comes back marked paid
- [ ] Place an EcoCash order; confirm the "awaiting confirmation" banner shows in Admin → Orders and you can mark it paid
- [ ] Order emails arrive (buyer receipt)
- [ ] Become a vendor with a second account; add a product; confirm it appears in the shop
- [ ] Vendor WhatsApp number gets verified by you; new order triggers the alert
- [ ] Vendor changes an order status; the buyer sees it
- [ ] Buyer ↔ vendor chat works both ways
- [ ] Open a dispute; it shows in Admin → Disputes
- [ ] Notifications: the bell shows a red count for a new message, order, status change and dispute; opening the chat or `/account/notifications` clears it
- [ ] Notification emails arrive (vendor: new message, problem report; buyer: shipped, report update; support@: EcoCash reference, new report)
- [ ] Account → Login & Security → "Email me about orders and messages" turns those emails off (the bell keeps working)
- [ ] WhatsApp verification codes (once Meta is set up): create an **Authentication** template `verify_code` with a "Copy code" button. Vendors then verify themselves in Vendor → Settings; until then you verify numbers manually in Admin → Vendors
- [ ] WhatsApp alerts (once Meta is set up): create and get approved the templates `new_order` ({{1}} store, {{2}} order no., {{3}} payout), `new_message` ({{1}} store, {{2}} buyer name) and `new_dispute` ({{1}} store, {{2}} order no.)
- [ ] Boost a product; approve it in Admin → Boosts
- [ ] Logged out, open `/admin`, `/vendor`, `/account` → you are sent to sign-in
- [ ] Logged out, open an order link (`/account/orders/<id>`) → 404, not the order

## C. During the beta
- [ ] Watch Admin → Orders, Vendors (verification requests), Disputes, Boosts daily
- [ ] Reply to testers' reports from `/beta-test` and keep a list
- [ ] Check Vercel → Logs for errors once a day
- [ ] Manually pay vendors and mark payouts (EcoCash / bank transfer)
- [ ] Back up the database once a week (Atlas → Backup, or `mongodump`)

## D. Known gaps (decide before wider launch)
- [ ] Rate limiting is per server instance (fine for beta)
- [ ] Settings cache is per instance; after changing settings, expect a short delay
- [ ] Uptime alerts come from the GitHub Actions check; no error tracking (Sentry) yet
- [ ] Zimswitch and direct EcoCash API are scaffolds (manual EcoCash reference flow is what works today)
