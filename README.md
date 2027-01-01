# onlybraums.com

Static site built with Astro, Tailwind, and MDX. Use Node 24 and pnpm.

## Run

```sh
pnpm install
pnpm dev
```

Open <http://localhost:4321>.

## Build

```sh
pnpm build
```

The output is in `dist/`. The large source images in `ogbraums/` are not published.

## Braums

Each file in `src/content/braum/` is one card. `src/content/config.ts` has the rules, and the build
fails if a value is wrong or a picture is missing.

The card pictures come from the originals in `ogbraums/`. For a new picture, add its name and the
size of its white frame to `scripts/make-braum-pictures.ts`, and then run:

```sh
pnpm pictures
```

## Blog

Each file in `src/content/blog/` is one post on `/blog`. The `author` is the file name of a Braum in
`src/content/braum/`, such as `4-zac`. The picture, name, and color come from that Braum.

## Careers

Each file in `src/content/job/` is one joke job on `/careers`, with three facts and a color. Add
`filled: true` when somebody has the job.

## 3D scene

The top of `/` and `/careers` shows a still picture, and then the Three.js scene in `src/scene/`
replaces it. The still picture stays for reduced motion, data saver, no WebGL2, or an error. The 404
page has only a still picture.

On `/`, visitors can comb the large mustache with a drag or with the "Comb the mustache" button. When
about 80% of the hair is neat, the page celebrates and starts again from zero.
`src/scene/comb-field.ts` keeps the bend and the neatness of the hair in a small grid, and the hair
shader in `src/scene/mustache.ts` reads it as a texture. `src/scene/comb.ts` is the comb. At rest the
grid changes nothing, so the still pictures show the hair without it.

`src/scene/scenes.ts` sets the poros, the neckties, and the large mustache for each page. After a
change to the look of a scene, make the still pictures again. This needs Google Chrome:

```sh
pnpm scene-pictures
```

## Test

```sh
pnpm test
```

## Deploy

The site is a Cloudflare Worker with static assets only. `wrangler.jsonc` has the settings, and
`public/_headers` has the response headers.

A push to `main` builds and deploys the site with `.github/workflows/deploy.yml`. You can also start
the workflow from the Actions tab. Pull requests only run the tests and the build.

The workflow needs two repository secrets:

- `CLOUDFLARE_API_TOKEN`: a token that can edit Workers scripts
- `CLOUDFLARE_ACCOUNT_ID`

To upload a preview from your computer without changing the deployed site:

```sh
pnpm build
pnpm dlx wrangler versions upload
```
