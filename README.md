# onlybraums.com

Static site built with Astro, Tailwind, and MDX. Use Node 24.

## Run

```sh
npm ci
npm run dev
```

Open <http://localhost:4321>.

## Build

```sh
npm run build
```

The output is in `dist/`. The large source images in `ogbraums/` are not published.

## Braums

Each file in `src/content/braum/` is one card. `src/content/config.ts` has the rules, and the build
fails if a value is wrong or a picture is missing.

The card pictures come from the originals in `ogbraums/`. For a new picture, add its name and the
size of its white frame to `scripts/make-braum-pictures.ts`, and then run:

```sh
npm run pictures
```

## Deploy

The site is a Cloudflare Worker with static assets only. `wrangler.jsonc` has the settings, and
`public/_headers` has the response headers.

A push to `main` builds and deploys the site with `.github/workflows/deploy.yml`. You can also start
the workflow from the Actions tab. Pull requests only run the build.

The workflow needs two repository secrets:

- `CLOUDFLARE_API_TOKEN`: a token that can edit Workers scripts
- `CLOUDFLARE_ACCOUNT_ID`

To upload a preview from your computer without changing the deployed site:

```sh
npm run build
npx wrangler versions upload
```
