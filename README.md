# demby-software-systems

Demby Software Systems — Central Engine, Aetherium IDE, and Games.

Live site: https://dembysoftwaresystems.com/

## Site announcements

A bar at the top of the public pages shows the current announcement. With nothing posted, the bar stays hidden. Visitors can dismiss it, and a new post shows it again.

Open `/admin/announce` to write the message, preview it, and post or clear it. The page sends `noindex`. The password is the Render environment variable `ADMIN_PASSWORD`.

`GET /api/announce` returns `{ "announcement": null }` or the current message as JSON, with `Cache-Control: public, max-age=15`.

### Keep announcements across restarts

Render's disk is wiped on restart and redeploy. The server stores the announcement as one JSON file on a separate GitHub branch (`announce-data`) through the GitHub API. Keep Render auto-deploy pointed at `main`. Posts go to `announce-data`, so the running site stays up. Leave that branch as storage: do not merge it into `main`, and do not point Render at it.

When `ANNOUNCE_GITHUB_TOKEN` is missing, the server keeps the announcement in memory, writes a warning to the log, and says so on the admin page. The site, the IDE, and `/ws` keep running. A restart clears a memory-only announcement.

No extra hosted account is required.

### Render environment

| Variable | Required | Purpose |
| --- | --- | --- |
| `ADMIN_PASSWORD` | Yes, to post | Long random password for `/admin/announce` |
| `ANNOUNCE_GITHUB_TOKEN` | Yes, to survive restarts | Fine-grained GitHub personal access token |
| `ANNOUNCE_GITHUB_REPO` | No | Defaults to `ddemby424/demby-software-systems` |
| `ANNOUNCE_GITHUB_BRANCH` | No | Defaults to `announce-data` |
| `ANNOUNCE_GITHUB_PATH` | No | Defaults to `announcement.json` |
| `ANNOUNCE_GITHUB_BASE` | No | Branch the data branch is created from. Defaults to `main` |

Create the token under GitHub → Settings → Developer settings → Fine-grained personal access tokens:

1. Repository access: only `demby-software-systems`.
2. Permissions: Contents, Read and write. That covers the JSON file and creating the `announce-data` branch.
3. Put the token in Render → the web service → Environment → `ANNOUNCE_GITHUB_TOKEN`.
4. Add `ADMIN_PASSWORD` in the same place. Use a long random password.
5. Save the environment so Render redeploys once and picks up the variables.
6. Open `https://dembysoftwaresystems.com/admin/announce` and post. The first post creates `announce-data`.

Sign-in is limited to 15 attempts per 15 minutes per address, and posts to 30. When the token expires, create a new one and update `ANNOUNCE_GITHUB_TOKEN`. Keep both values in Render only.

If a post says GitHub rejected the token, replace `ANNOUNCE_GITHUB_TOKEN` with a fine-grained token that has Contents read and write on this repository.

### Local check

```bash
npm test
ADMIN_PASSWORD='a-local-password' npm start
```

Open `http://localhost:3000/admin/announce`, post a message, then reload `/` and `/ide.html`. The bar should show on both. Dismiss it, post a different message, and confirm the bar comes back. Clear it and confirm the bar is gone.

Without `ANNOUNCE_GITHUB_TOKEN`, this local server uses memory only. Copy `.env.example` if you want the variable names in one place. Do not commit a filled-in `.env`.
