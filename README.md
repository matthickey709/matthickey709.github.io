# Personal Site
Plain HTML, CSS and JavaScript, no libraries.

- `index.html`: the portfolio. On its own it is the still version.
- `assets/app.js`: scrolling, and the switch between still and moving. Motion is off for anyone who asks their device for less of it, and there is a button for everyone else.
- `assets/scene.js`: the 3D blocks (WebGL 2). `assets/town.js` generates the harbour.
- `resume.html`: the plain resume at `/resume`. It prints on one page.

Jobs and education are written in three places: `index.html`, `resume.html` and `ROWS` in `assets/app.js`. Change them together.

## Hosting
mhickey.ca is a static site on Cloudflare Workers (`wrangler.jsonc`). Pushing to `master` deploys it, and each PR gets its own preview link. There is no build step: the repo root is the site, and `.assetsignore` lists what stays out of it. Add any new non-site file there.

Run it locally with `npx wrangler dev`.

Keep `CNAME` and leave GitHub Pages on. They only exist so matthickey709.github.io still redirects to mhickey.ca.
