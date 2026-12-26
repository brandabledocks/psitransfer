# Rehearse a PsiTransfer data upgrade

Run `npm run build && npm run upgrade` to test the v2.1.1 to v2.4.8
transition with generated data. The test only uses fresh Docker volumes.
It uploads a regular file, stops the legacy instance, copies its data, reads
the existing transfer on the new image and adds a second file. It restarts
the new image and verifies both downloads, then reopens the original with
the old image and checks that the new transfer is absent.

## Stage a copy of an existing local volume

Use an isolated host and a restored backup for rehearsal. The helper supports
plain local Docker volumes only. For bind mounts, external drivers, encrypted
storage or custom upload directories, use your storage provider's snapshot
and restore tooling. It copies file contents and standard ownership and modes.
It does not migrate deployment settings, passwords, certificates or ACLs.

1. Record the current image digest, environment, retention rules, UID/GID,
   data mount and external URL. Verify a separate backup and enough free space
   for another full copy. Check the upstream release notes before changing versions.
2. Stop writes and all containers using the source. Keep them stopped throughout
   copying. The helper checks Docker containers once and cannot detect host writers.
3. Build the new image and clone the volume. Replace transfer-data with the
   actual source name. The helper mounts it read-only and uses a new destination
   on every run. Record the printed volume ID and protect it from volume pruning.

```sh
npm run build
copy=$(node scripts/clone-volume.js transfer-data) && printf '%s\n' "$copy"
```

4. Only after a successful copy, start a temporary instance with the same
   relevant settings and secrets as the original. This example assumes default
   settings and an isolated test machine. The new server can expire files on
   startup. Only run it on the copy.

```sh
docker run --rm -p 127.0.0.1:3100:3000 \
  --mount "type=volume,source=${copy:?missing clone ID},target=/data" \
  branded-psitransfer:local
```

5. Check known transfer links, file hashes, protected downloads, expiration,
   a new upload and a restart. Use disposable fixtures for single-use links.
   Check logs for permission and metadata errors. The automated test covers
   ordinary unprotected files only.

## Cutover and rollback

Rehearse first. For an approved cutover, pause writes, repeat the copy from the
final stopped source, and verify the replacement before routing traffic. Keep
the original volume and previous image available. To roll back, stop the new
instance and restore the old image, settings and original volume. Writes made
after cutover exist only on the new volume. Preserve that volume and reconcile
new uploads before reopening writes. Never run both versions on one writable
volume. The helper does not change traffic or deployment configuration.
