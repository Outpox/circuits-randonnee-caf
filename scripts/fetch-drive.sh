#!/usr/bin/env bash
# Copies the club's Drive folder "Site internet" (GPX, PDF guides, photos)
# to research/drive/Site internet/. Not versioned: /research is gitignored.
# Only new or changed files are downloaded; local files are never deleted.
#
# One-time setup (read-only access, starts at the shared folder):
#   rclone config create caf-drive drive scope=drive.readonly root_folder_id=1x1AhzfViobkF6ngA93A_vqWvAxyHnCZD
set -euo pipefail

REMOTE="${CAF_DRIVE_REMOTE:-caf-drive}"
DEST="$(cd "$(dirname "$0")/.." && pwd)/research/drive/Site internet"

if ! command -v rclone >/dev/null; then
  echo "rclone is missing: brew install rclone" >&2
  exit 1
fi
if ! rclone listremotes | grep -qx "$REMOTE:"; then
  echo "No rclone remote \"$REMOTE\". Run once:" >&2
  echo "  rclone config create $REMOTE drive scope=drive.readonly root_folder_id=1x1AhzfViobkF6ngA93A_vqWvAxyHnCZD" >&2
  exit 1
fi

mkdir -p "$DEST"
rclone copy "$REMOTE:" "$DEST" --stats-one-line --stats 5s -v "$@"
echo "Files in $DEST:"
rclone size "$DEST" | sed 's/^/  /'
