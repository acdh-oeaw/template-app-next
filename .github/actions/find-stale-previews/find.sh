#!/usr/bin/env bash

set -euo pipefail
umask 077

: "${GH_TOKEN:?}" "${GITHUB_OUTPUT:?}" "${GITHUB_REPOSITORY:?}" "${KUBE_CONFIG:?}" "${LABEL:?}" "${NAME_PREFIX:?}" "${NAMESPACE:?}"

directory="$(mktemp --directory)"
trap 'rm -rf -- "${directory:?}"' EXIT

export KUBECONFIG="$directory/kubeconfig"
base64 --decode <<< "$KUBE_CONFIG" > "$KUBECONFIG"

# secrets, because a deployment creates them first, also when it fails before it writes the inventory.
kubectl get configmaps,secrets --namespace "$NAMESPACE" --selector app.kubernetes.io/managed-by=deploy-action --output json |
  jq --raw-output --arg prefix "$NAME_PREFIX" '
    .items[].metadata.labels["app.kubernetes.io/instance"]
    | select(startswith($prefix)) | ltrimstr($prefix) | select(test("^[1-9][0-9]*$"))
  ' > "$directory/numbers"

package="${GITHUB_REPOSITORY#*/}"
owner_type="$(gh api "repos/$GITHUB_REPOSITORY" --jq '.owner.type')"
path="$([ "$owner_type" = Organization ] && echo orgs || echo users)/${GITHUB_REPOSITORY%/*}/packages/container/${package,,}/versions"

# when deleting them failed after everything else was deleted.
if gh api --paginate "$path?per_page=100" > "$directory/versions.json" 2> "$directory/error"; then
  jq --raw-output '.[].metadata.container.tags[] | capture("^pr-(?<number>[1-9][0-9]*)-").number' \
    "$directory/versions.json" >> "$directory/numbers"
elif ! grep --quiet 'HTTP 404' "$directory/error"; then
  cat "$directory/error" >&2
  exit 1
fi

stale=()
for number in $(sort --numeric-sort --unique "$directory/numbers"); do
  is_active="$(
    gh pr view "$number" --repo "$GITHUB_REPOSITORY" --json state,labels |
      jq --arg label "$LABEL" '.state == "OPEN" and any(.labels[]; .name == $label)'
  )"
  if [ "$is_active" = false ]; then
    stale+=("$number")
  fi
done

echo "Stale previews: ${stale[*]:-none}"
echo "pull-requests=$(jq --null-input --compact-output '$ARGS.positional | map(tonumber)' --args "${stale[@]}")" >> "$GITHUB_OUTPUT"
