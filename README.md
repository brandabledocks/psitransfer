# BrandableDocks · PsiTransfer

Build a branded file transfer service from [PsiTransfer](https://github.com/psi-4ward/psitransfer).
Use recent Docker with BuildKit and Buildx. Run these commands from this repository.

```sh
docker build -t my-transfer .
docker run --rm -p 127.0.0.1:3000:3000 -v transfer-data:/data my-transfer
```

Open <http://127.0.0.1:3000/>. The volume retains uploads across runs.
Before exposing the service, review upstream access controls, retention and TLS settings.

## Make your own brand

Edit [branding/branding.json](branding/branding.json) and put your artwork in
[branding/assets](branding/assets). Rebuild and recreate the container after edits.

```json
{
  "version": 1,
  "name": "File Drop",
  "primaryColor": "#3349A2",
  "logo": "logo.svg"
}
```

The [v1 JSON Schema](branding.schema.json) rejects extra keys. All fields above are required.

| Field | Rules and effect |
| --- | --- |
| version | Number 1 |
| name | 1–64 characters of nonblank plain text without ASCII control characters. Sets the title and headings on upload, download, error and admin pages. |
| primaryColor | Six hex digits after #. Colors primary buttons and headings. Light colors get a dark heading on white. Button text switches between black and white for contrast. |
| logo | Square PNG or SVG in assets/. Shown next to the heading. |
| tagline | Optional 1–120 character line of plain text under the upload and download headings. Omit to keep the original layout. |
| homepage | Optional HTTPS domain such as https://example.org. Makes the logo a link and suppresses the referrer to protect shared download URLs. Paths, queries and credentials are rejected. |
| favicon | Optional PNG or SVG in assets/. Defaults to logo. |

Use lowercase extensions and filenames with a 1–64 character stem starting with a
letter or digit, followed by ASCII letters, digits, underscores or hyphens.
Use trusted artwork only. The builder checks file signatures and rejects symlinks,
but does not sanitize SVG or decode images. Only referenced images are published.

## Keep brand files separate

With the wrapper and sibling sample repositories on `feature/branding-browser-upgrades`, select one
directory as the named Docker build context. Any folder containing the same
branding.json and assets/ layout works.

```sh
docker build --build-context brand=../sample-ulties/branding -t ulties-transfer .
docker build --build-context brand=../sample-virket/branding -t virket-transfer .
```

The supplied directory replaces the entire default brand. BuildKit mounts inputs
read-only during a network-disabled step. The adapter checks upstream Pug templates,
writes escaped labels, and creates a dedicated assets/brand directory and stylesheet.
The original footer, startup command and node runtime user remain in place.
Keep credentials out of build contexts. Use upstream runtime settings such as
`PSITRANSFER_ADMIN_PASS` through your deployment's secret management.

## Verify changes

Use Node.js 24 and Docker. Only development checks need npm dependencies.
The production build still uses the upstream image alone. To check a brand
without installing dependencies, run `node scripts/brand.js branding`.

```sh
npm ci --ignore-scripts
npm run lint
npm run typecheck
npm test
npm run build
npx playwright install --with-deps chromium --only-shell
npm run e2e
npm run upgrade
# Optional integration run with both sibling checkouts
node tests/smoke.js ../sample-ulties/branding ../sample-virket/branding
```

The smoke test always builds the default image, then builds each directory passed
on the command line. It starts containers on temporary loopback ports, checks the
upload page and assets over HTTP, renders the remaining templates, and sends a binary
file in two tus upload chunks. It verifies the returned offsets, download page,
metadata, downloaded bytes and branded 404 page. Cleanup removes
test containers, anonymous volumes and tags. CI runs the unit and smoke tests with
an independent custom brand so it can run from a single checkout.
Playwright checks a mobile layout in Chromium, submits a file by keyboard,
opens the resulting share link and downloads it at desktop width. To use a local
Chromium installation, set CHROMIUM_PATH to its executable instead of installing
the Playwright browser. The upgrade test uses the local image from npm run build
and disposable Docker volumes. See the [upgrade and rollback guide](UPGRADE.md).

See the [audit and migration notes](AUDIT.md) before upgrading the base or adding an app.

## Licensing

The Dockerfile, framework and bundled examples use the [MIT license](LICENSE).
PsiTransfer retains its [BSD notice](LICENSE.psitransfer). Both notices ship in
`/usr/share/doc/brandabledocks/`. Dependencies and supplied artwork retain their
own terms. Check redistribution and trademark rights before publishing an image.
