# Branding audit and migration

Scope covers the three supplied BrandableDocks repositories at psitransfer
06f3082, sample-ulties a75925a and sample-virket e762675.

| Baseline finding | MVP change |
| --- | --- |
| All three lacked a license. The image included BSD-licensed PsiTransfer. | MIT covers the new wrapper and template work. The image carries the original upstream notice separately. |
| The JSON had trailing commas, inconsistent paths and a password replacement example. The shell script ignored the file. | A strict v1 schema describes public identity fields. The adapter owns destination paths and never rewrites authentication settings. |
| The build replaced the footer and appended CSS unconditionally. The env examples defined a different color token from the CSS. | Build once from clean upstream templates and serve a separate stylesheet and selected assets. Preserve the upstream credit. |
| The README described unfinished build arguments. Neither sample contained a usable brand. | Use a default directory or a named BuildKit context. Both samples have editable config and original placeholder artwork. |
| No build or runtime checks guarded upstream changes. | Pin v2.4.8 by digest in place of v2.1.1. Test schema constraints, real image builds, rendered pages and HTTP responses. |

## Moving from the prototype

1. Start from branding/branding.json. Replace the old color variable with
   primaryColor in hex, set name and copy your logo into branding/assets/.
2. Remove reliance on BRANDING_ENVFILE and the draft files, append and replace
   lists. These never drove the old build. Move any app-specific template changes
   into a reviewed adapter. Keep passwords in runtime configuration.
3. Review [upstream release changes](https://github.com/psi-4ward/psitransfer/releases)
   and back up existing data before upgrading a deployment. Test with a separate
   volume first. The follow-up suite verifies a live upload and download.
   The [upgrade rehearsal](UPGRADE.md) covers disposable data and rollback.
   Verify your own backup and access settings separately.

## Supporting another app

Reuse the v1 schema and readBrand validation. Implement a separate injection step
for that app's templates, static routes and escaping rules. Verify the upstream
license, notices, branding restrictions, runtime user and supported base version.
Pin the image digest and fail if expected template markers change. Exercise both
default and custom contexts against the app's actual HTTP routes before release.
Only PsiTransfer has an adapter in this MVP.
