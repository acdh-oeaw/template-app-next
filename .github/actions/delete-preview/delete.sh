#!/usr/bin/env bash

# can run again after it failed, and when there is nothing to delete.

set -euo pipefail
umask 077

: "${KUBE_CONFIG:?}" "${NAME:?}" "${NAMESPACE:?}"

# also deletes volumes, so never another deployment.
if ! [[ "$NAME" =~ ^[a-z][-a-z0-9]*-pr-[1-9][0-9]*$ ]]; then
  echo "::error::Not deleting $NAME, because it is not the name of a preview"
  exit 1
fi

# the labels that the chart of the deploy action sets.
selector="app.kubernetes.io/instance=$NAME,app.kubernetes.io/managed-by=deploy-action"

directory="$(mktemp --directory)"
trap 'rm -rf -- "${directory:?}"' EXIT

export KUBECONFIG="$directory/kubeconfig"
base64 --decode <<< "$KUBE_CONFIG" > "$KUBECONFIG"
kubectl config set-context --current --namespace "$NAMESPACE" > /dev/null

# waits until dependents are deleted too, like the jobs of a cronjob, or the certificate of an ingress.
delete() {
  kubectl delete --ignore-not-found --cascade=foreground --timeout 5m "$@"
}

run_before_delete="acdh.oeaw.ac.at/run-before-delete"

list_cronjobs() {
  kubectl get cronjobs --selector "$selector" --output json |
    jq --raw-output --arg annotation "$run_before_delete" \
      ".items[] | select(.metadata.annotations[\$annotation] $1 \"true\") | .metadata.name"
}

# first, so that none of their jobs creates again what the jobs below delete, like a search index.
list_cronjobs '!=' | xargs --no-run-if-empty kubectl delete cronjobs --cascade=foreground --timeout 5m

cronjobs="$(list_cronjobs '==')"

for cronjob in $cronjobs; do
  job="$cronjob-$(date +%s)"
  kubectl create job "$job" --from "cronjob/$cronjob"

  # more than the deadline, because Kubernetes takes a moment to stop the job.
  end=$((SECONDS + $(kubectl get job "$job" --output 'jsonpath={.spec.activeDeadlineSeconds}') + 60))
  result=""
  while [ -z "$result" ] && [ "$SECONDS" -lt "$end" ]; do
    sleep 2
    result="$(
      kubectl get job "$job" --output json |
        jq --raw-output '
          first(.status.conditions[]? | select((.type == "Complete" or .type == "Failed") and .status == "True") | .type) // ""
        ' || true
    )"
  done

  if [ "$result" != Complete ]; then
    kubectl logs --selector "batch.kubernetes.io/job-name=$job" --all-containers --ignore-errors --prefix --tail 200 || true
    kubectl describe job "$job" || true
    # what is left has the variables to try again.
    echo "::error::job/$job did not complete, so $NAME was not deleted"
    exit 1
  fi
done

inventory="$NAME-inventory"
kubectl get configmap "$inventory" --ignore-not-found --output 'jsonpath={.data.resources}' > "$directory/resources"

if [ -s "$directory/resources" ]; then
  # shellcheck disable=SC2046 # names of resources have no spaces.
  delete $(cat "$directory/resources")
fi

# not in the inventory. jobs that ran before the rollout have no owner.
delete jobs --selector "$selector"
delete persistentvolumeclaims,secrets --selector "$selector"
# cert-manager creates it without the labels, and again while the certificate exists, which the ingress owns.
delete secret "$NAME-tls"

# last, so that a run that fails can be repeated.
delete configmap "$inventory"
