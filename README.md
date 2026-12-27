# Personal Site
now managed in `index.html`

## Hosting
Set up to run as a static site on Cloudflare Workers (`wrangler.jsonc`). There is no build step: the repo root is the site, and `.assetsignore` lists what stays out of it. Add any new non-site file there.

Run it locally with `npx wrangler dev`.
