# Personal Site
now managed in `index.html`

## Hosting
mhickey.ca is a static site on Cloudflare Workers (`wrangler.jsonc`). Pushing to `master` deploys it, and each PR gets its own preview link. There is no build step: the repo root is the site, and `.assetsignore` lists what stays out of it. Add any new non-site file there.

Run it locally with `npx wrangler dev`.

Keep `CNAME` and leave GitHub Pages on. They only exist so matthickey709.github.io still redirects to mhickey.ca.
