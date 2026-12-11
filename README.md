# demby-software-systems

Demby Software Systems — Central Engine, Aetherium IDE, and Games.

Live site: https://dembysoftwaresystems.com/

## Google AdSense

Ads stay off until a publisher id is set. Nothing here requires a paid plan.

1. Replace the `TODO` contact line in `public/privacy.html` and `public/terms.html` with a real email address. The repository has no contact email, and AdSense expects a way to reach the site owner.
2. Apply at [Google AdSense](https://www.google.com/adsense/) for https://dembysoftwaresystems.com/ and verify the site. The privacy policy, terms of use, `robots.txt`, `sitemap.xml`, and favicon are already served.
3. In Render, set the environment variable `ADSENSE_CLIENT_ID` to your id (`ca-pub-XXXXXXXXXXXXXXXX`) and redeploy. The server then injects the AdSense auto-ads script on public pages and serves `/ads.txt` as:

   `google.com, pub-XXXXXXXXXXXXXXXX, DIRECT, f08c47fec0942fa0`

   Leave `ADSENSE_CLIENT_ID` unset and the script is not injected. `/ads.txt` returns 404.
4. Optional manual units: create two horizontal display units in AdSense, then set `ADSENSE_SLOT_CONTENT` and `ADSENSE_SLOT_FOOTER` to their numeric ids. The content unit sits in the hub (and on the privacy and terms pages). The footer unit is a banner above the Privacy Policy and Terms of Use links. Neither unit is placed on the Aetherium editor. The footer unit hides while the IDE or chat tab is open. Auto ads still run from the AdSense script on those public pages.
5. In AdSense, open **Privacy & messaging** and turn on Google’s free consent message for the EEA and the UK.

The IDE page (`/ide.html`), the games redirect, and any `/admin` path do not get ad code.

EthicalAds and Carbon Ads are dev-focused networks you can look at later if you want ads aimed at programmers. EthicalAds has a free publisher program. Carbon Ads is a sponsorship network. Neither is wired up in this app.
