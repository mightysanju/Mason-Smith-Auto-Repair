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

## Before going live

- Host it over HTTPS and set `BASE_URL` (all canonical, share and sitemap addresses use it) and `SETUP_CODE`.
- Submit `/sitemap.xml` in Google Search Console and Bing Webmaster Tools.
- Back up `data/`, including `secret.key`, which decrypts the saved connections.
- Behind a proxy, set Express `trust proxy` so per-visitor limits work.
- Add a privacy policy.

## Editing the 3D wheel

Edit `public/wheel.js`. `npm start` packs it into `public/wheel.min.js` (or run `npm run build`), so phones download only the 3D code the page uses.
