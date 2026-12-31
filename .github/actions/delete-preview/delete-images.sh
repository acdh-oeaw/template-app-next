#!/usr/bin/env bash

set -euo pipefail

: "${GH_TOKEN:?}" "${GITHUB_REPOSITORY:?}" "${TAG_PREFIX:?}"

if ! [[ "$TAG_PREFIX" =~ ^pr-[1-9][0-9]*-$ ]]; then
  echo "::error::Not deleting images with the tag prefix $TAG_PREFIX, because it is not the prefix of a preview"
  exit 1
fi

package="${GITHUB_REPOSITORY#*/}"
owner_type="$(gh api "repos/$GITHUB_REPOSITORY" --jq '.owner.type')"
path="$([ "$owner_type" = Organization ] && echo orgs || echo users)/${GITHUB_REPOSITORY%/*}/packages/container/${package,,}/versions"

# all tags, because images with the same content are one version.
versions="$(
  gh api --paginate "$path?per_page=100" |
    jq --raw-output --arg prefix "$TAG_PREFIX" '
      .[] | select(.metadata.container.tags | length > 0 and all(startswith($prefix))) | .id
    '
)"

for version in $versions; do
  gh api --method DELETE "$path/$version"
  echo "Deleted version $version of ghcr.io/${GITHUB_REPOSITORY,,}"
done
