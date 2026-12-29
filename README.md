# Mason Smith Auto Repair: website prototype

Public site, online booking and an owner's admin panel. Node 22.9 or newer. All data lives in `data/` (SQLite).

```bash
npm install
npm start
```

- Site: http://localhost:4310
- Admin: http://localhost:4310/admin/ (the first visit asks you to create the owner password)
- Research: [docs/user-research.md](docs/user-research.md)
- Tests: `npm test`

## Search and sharing

Pages are finished HTML from the server, so search and answer engines can read them without running scripts.

- `/sitemap.xml`, `/robots.txt` and `/llms.txt` are generated from live content. A page list for people is in [docs/sitemap.xlsx](docs/sitemap.xlsx).
- Structured data covers the business, hours, holidays, services with prices, questions and breadcrumbs. Star ratings are left out on purpose: Google does not allow a business to mark up its own rating.
- Titles, descriptions, the share image and extra questions are edited in Admin, Website.
- `npm run links -- http://localhost:4310` checks every link. `npm run images` redraws the share image and icons (needs Google Chrome).
- `/services` and `/tires` keep the same addresses as the current msautorepair.com, so existing links and rankings carry over.

## Turning on the connections

| What | One-time setup | Then |
|---|---|---|
| Google (Gmail + Calendar) | Create a web OAuth client, enable the Gmail and Calendar APIs, put `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in `.env` | Admin, Connections, Connect Google |
| Microsoft (Outlook + calendar) | Register an app in Entra, put `MICROSOFT_CLIENT_ID` and `MICROSOFT_CLIENT_SECRET` in `.env` | Admin, Connections, Connect Microsoft |
| Yahoo, iCloud, Zoho, others | None | Email address and app password |
| Google reviews | A Places API key | Paste it in Connections |

Gmail read access is a "restricted" Google permission. While the OAuth client is in Testing mode the sign-in expires after 7 days, so publish it (or make it Internal on Google Workspace) before relying on it.

## How email replies work

Each enquiry and booking has a reference such as `[MS-EAB12CD]` in the subject. The shop's notice has the customer as its reply address, so replying from the inbox goes straight to them. Once a minute the site reads the connected mailbox for those references and files both sides of the conversation in Messages.

## Putting it online

[render.yaml](render.yaml) describes the hosting for Render: one small web service in Ohio with a 1 GB disk mounted at `data/`. The free plan can't hold a disk, and without one every booking is lost on restart.

1. Create a Render account and add a payment method.
2. Open https://render.com/deploy?repo=https://github.com/mightysanju/Mason-Smith-Auto-Repair and approve the setup.
3. When it is live, open the service, then Environment, and copy `SETUP_CODE`.
4. Go to `/admin/` on the new address and create the owner password with that code.

Every push to `main` updates the site, with a few seconds of downtime. A new site starts with an empty database: bookings, banners and settings made on another computer do not come along.

**Your own domain:** add it under Settings, Custom Domains, follow the DNS steps, then set `BASE_URL` to `https://your-domain` under Environment. Until then the site uses its `onrender.com` address and asks search engines not to list it.

**After launch**

- Submit `/sitemap.xml` in Google Search Console and Bing Webmaster Tools, once the real domain works.
- For Google or Microsoft sign-in, add the client ID and secret under Environment and register the redirect address shown in Admin, Connections.
- Have the owner read `/privacy` (text in `views/privacy.html`) and confirm it matches how the shop works.
- Render copies the disk once a day and keeps each copy for seven days. Anything older needs your own backup of `data/`, including `secret.key`, which decrypts the saved connections.

**Another host:** it needs Node 22, HTTPS and a permanent folder for `DATA_DIR`. Set `NODE_ENV=production`, `BASE_URL`, `SETUP_CODE` and `TRUST_PROXY`.

## Static showcase (this branch)

The `showcase` branch adds a version that any static host can serve. `npm run static` writes it to `dist/`, and [netlify.toml](netlify.toml) tells Netlify to do that by itself. To try it locally, run `node tools/serve-static.mjs` and open http://localhost:4320.

Booking, forms and the admin panel run inside the visitor's own browser with made-up customers. Nothing reaches the shop, no email is sent, and nobody else sees the changes. Every page says so, and search engines are asked not to list it. For a site that takes real bookings, use the `main` branch on a Node host.

## Editing the 3D wheel

Edit `public/wheel.js`. `npm start` packs it into `public/wheel.min.js` (or run `npm run build`), so phones download only the 3D code the page uses.
