# SPDX-License-Identifier: MIT
# Override this stage with --build-context brand=path/to/branding
FROM scratch AS brand
COPY branding/ /

FROM psitrax/psitransfer:v2.4.8@sha256:36efbaa5b41154e2212a7035cd3f656ff2a74a15195fef0f2b0d1a8cdaa1a07c
COPY --chmod=0644 LICENSE LICENSE.psitransfer /usr/share/doc/brandabledocks/
COPY --chmod=0644 lang/da.js /app/lang/da.js
USER root
RUN --network=none --mount=from=brand,target=/brand --mount=type=bind,target=/framework \
    node /framework/scripts/brand.js /brand /app/public
USER node
