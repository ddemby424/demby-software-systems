# demby-software-systems

Demby Software Systems — Central Engine, Aetherium IDE, Games, and the electronics course.

Live site: https://dembysoftwaresystems.com/

## Go-live checklist

Set these on the Render web service, then save so Render redeploys. Nothing here needs a paid Render plan. Leave a variable unset when you do not want that feature. The site still runs.

The contact line in `public/privacy.html` and `public/terms.html` is still a `TODO`. There is no contact email in this repository. Replace that line with a real address before you apply to AdSense.

| Variable | Required | What it does |
| --- | --- | --- |
| `ADMIN_PASSWORD` | Only to post announcements | Password for `/admin/announce`. Compared in constant time. Never written to disk. |
| `ANNOUNCE_GITHUB_TOKEN` | Only to keep announcements across restarts | Fine-grained GitHub token. Contents: Read and write, this repository only. Without it, the announcement stays in memory and a restart clears it. |
| `ANNOUNCE_GITHUB_REPO` | No | Defaults to `ddemby424/demby-software-systems`. |
| `ANNOUNCE_GITHUB_BRANCH` | No | Defaults to `announce-data`. That branch is storage. Do not merge it into `main`, and do not point Render at it. |
| `ANNOUNCE_GITHUB_PATH` | No | Defaults to `announcement.json`. |
| `ANNOUNCE_GITHUB_BASE` | No | Branch the data branch is created from. Defaults to `main`. |
| `ADSENSE_CLIENT_ID` | No | `ca-pub-` plus 16 digits. Unset means no ad script and `/ads.txt` is 404. |
| `ADSENSE_SLOT_CONTENT` | No | Numeric id for the horizontal unit in the hub. Ignored until the client id is valid. |
| `ADSENSE_SLOT_FOOTER` | No | Numeric id for the footer unit. The IDE page and the kids page do not get ads. |
| `AMAZON_ASSOC_TAG` | No | Amazon Associates tag, like `yoursite-20`. Unset means the shop still lists the sample products, without an affiliate tag on the links. |
| `MAILERLITE_FORM_URL` | No | `https` URL of the newsletter form. Unset means the signup box is not rendered. |
| `CLERK_PUBLISHABLE_KEY` | No | Clerk publishable key (`pk_...`). Sign-in stays hidden unless this and the secret are both set. |
| `CLERK_SECRET_KEY` | No | Clerk secret (`sk_...`). Both keys are required before the sign-in button appears. The secret is not sent to the browser. |
| `PORT` | No | Render sets this. Local default is 3000. |

Create the GitHub token under Settings → Developer settings → Fine-grained personal access tokens. Repository access: only this repo. Permission: Contents, Read and write.

After `ADSENSE_CLIENT_ID` is set, turn on Google’s free consent message for the EEA and the UK in AdSense under Privacy & messaging.

`/kids.html` is marked child-directed and does not get ad code or the newsletter box.

## Local check

```bash
npm test
npm start
```

With no optional variables set, the home page, news, shop (sample products), kids page, course, IDE, and `/multiplayer.html` all load. `/admin/announce` will not accept a post until `ADMIN_PASSWORD` is set.

```bash
ADMIN_PASSWORD='a-local-password' npm start
```

Post from `http://localhost:3000/admin/announce`, then reload `/`. Without `ANNOUNCE_GITHUB_TOKEN` the post lives in memory only. Copy `.env.example` for the variable names. Do not commit a filled-in `.env`.
