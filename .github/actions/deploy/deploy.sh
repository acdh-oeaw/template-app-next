#!/usr/bin/env bash

set -euo pipefail
umask 077

: "${ENV_FILE:?}" "${IMAGE:?}" "${KUBE_CONFIG:?}" "${VALUES_FILE:?}"

action_path="${BASH_SOURCE[0]%/*}"

name="$(jq --raw-output --exit-status '.name' "$VALUES_FILE")"
namespace="$(jq --raw-output --exit-status '.namespace' "$VALUES_FILE")"

# only resources with this label are deleted when they are removed.
managed_by="deploy-action"
selector="app.kubernetes.io/instance=$name,app.kubernetes.io/managed-by=$managed_by"

directory="$(mktemp --directory)"
trap 'rm -rf -- "${directory:?}"' EXIT

export KUBECONFIG="$directory/kubeconfig"
base64 --decode <<< "$KUBE_CONFIG" > "$KUBECONFIG"
kubectl config set-context --current --namespace "$namespace" > /dev/null

# in a file, not in arguments, which other processes can read.
jq --null-input --slurpfile env "$ENV_FILE" --slurpfile job_env "${JOB_ENV_FILE:-/dev/null}" \
  '{ env: $env[0], jobEnv: ($job_env[0] // {}) }' > "$directory/env.json"

rendered="$directory/rendered.yaml"
helm template "$name" "$action_path/chart" --namespace "$namespace" --values "$VALUES_FILE" \
  --values "$directory/env.json" --set-string "image=$IMAGE,managedBy=$managed_by" > "$rendered"

# jobs that run before the rollout, like database migrations. with a new name for each deployment, because the image of
# a job cannot change.
run_before_rollout="acdh.oeaw.ac.at/run-before-rollout"
manifests="$directory/manifests.json"
jobs="$directory/jobs.json"
secrets="$directory/secrets.json"

kubectl create --filename "$rendered" --dry-run=client --output json |
  jq --slurp 'map(if .kind == "List" then .items[] else . end)' > "$directory/resources.json"

select_resources() {
  jq --arg annotation "$run_before_rollout" --arg suffix "$(date +%s)" "$1 | { apiVersion: \"v1\", kind: \"List\", items: . }" \
    "$directory/resources.json"
}

select_resources 'map(select(.metadata.annotations[$annotation] != "true"))' > "$manifests"
select_resources 'map(select(.metadata.annotations[$annotation] == "true") | .metadata.name += "-" + $suffix)' > "$jobs"
select_resources 'map(select(.kind == "Secret"))' > "$secrets"

job_names="$(jq --raw-output '.items[].metadata.name' "$jobs")"

# server-side, because client-side apply stores the values of the secret in an annotation. conflicts are with changes
# from outside of the repository, like a rollback.
apply() {
  kubectl apply --server-side --force-conflicts --field-manager "$managed_by" "$@"
}

# rejects all changes when the cluster does not accept one of them.
applied="$(apply --filename "$manifests" --dry-run=server --output name | sort --unique)"

if [ -n "$job_names" ]; then
  kubectl create --filename "$jobs" --dry-run=server > /dev/null
  # the jobs read their variables from them.
  apply --filename "$secrets"
fi

# while the job runs, because Kubernetes deletes its pods, with their logs, at the deadline.
save_job_logs() {
  if kubectl logs --selector "batch.kubernetes.io/job-name=$1" --all-containers --ignore-errors --prefix --tail 200 \
    > "$2.new" 2> /dev/null && [ -s "$2.new" ]; then
    mv "$2.new" "$2"
  fi
}

get_job_result() {
  kubectl get job "$1" --output json |
    jq --raw-output '
      first(.status.conditions[]? | select((.type == "Complete" or .type == "Failed") and .status == "True") | .type) // ""
    '
}

# one after the other, in the order of the chart. the previous version of the app keeps running, also when a job fails.
for job in $job_names; do
  job_file="$directory/job.json"
  job_logs="$directory/$job.log"
  : > "$job_logs"
  jq --arg name "$job" '.items[] | select(.metadata.name == $name)' "$jobs" > "$job_file"
  kubectl create --filename "$job_file"

  # more than the deadline, because Kubernetes takes a moment to stop the job.
  end=$((SECONDS + $(jq '.spec.activeDeadlineSeconds' "$job_file") + 60))
  result=""
  while [ -z "$result" ] && [ "$SECONDS" -lt "$end" ]; do
    sleep 2
    result="$(get_job_result "$job" || true)"
    save_job_logs "$job" "$job_logs"
  done

  echo "::group::Logs of job/$job"
  cat "$job_logs"
  echo "::endgroup::"

  if [ "$result" != Complete ]; then
    kubectl describe job "$job" || true
    echo "::error::job/$job did not complete, so the app was not deployed"
    exit 1
  fi
done

# the resources that deployments applied, so that those removed from the chart are deleted, of any kind. listing each
# kind by label would need permissions for each, and fail for api groups that the cluster does not serve. without
# secrets, which are deleted below, and persistent volume claims, because deleting them deletes their data.
inventory="$name-inventory"

write_inventory() {
  jq --null-input --arg name "$inventory" --arg instance "$name" --arg managed_by "$managed_by" --arg resources "$1" '{
    apiVersion: "v1",
    kind: "ConfigMap",
    metadata: {
      name: $name,
      labels: { "app.kubernetes.io/instance": $instance, "app.kubernetes.io/managed-by": $managed_by }
    },
    data: { resources: $resources }
  }' | apply --filename - > /dev/null
}

tracked="$(grep --invert-match --extended-regexp '^(secret|persistentvolumeclaim)/' <<< "$applied" || true)"
previous="$(kubectl get configmap "$inventory" --ignore-not-found --output 'jsonpath={.data.resources}')"

# before applying, so that a failed deployment does not lose track of the resources it added.
write_inventory "$(printf '%s\n%s\n' "$previous" "$tracked" | sed '/^$/d' | sort --unique)"

previous_revision="$(
  kubectl get deployment "$name" --ignore-not-found \
    --output 'jsonpath={.metadata.annotations.deployment\.kubernetes\.io/revision}'
)"

apply --filename "$manifests"

if ! kubectl rollout status "deployment/$name" --timeout 360s; then
  echo "::group::Pods"
  kubectl describe pods --selector "$selector" || true
  kubectl logs --selector "$selector" --all-containers --ignore-errors --prefix --tail 100 || true
  echo "::endgroup::"

  if [ -n "$previous_revision" ]; then
    echo "::error::Deployment failed, rolling back to revision $previous_revision"
    kubectl rollout undo "deployment/$name" --to-revision "$previous_revision"
    # not `rollout status`, which still sees the failure of the previous rollout.
    kubectl wait "deployment/$name" --for condition=Available --timeout 360s
  else
    echo "::error::First deployment failed, there is no revision to roll back to"
  fi

  exit 1
fi

removed="$(comm -23 <(sed '/^$/d' <<< "$previous" | sort --unique) <(printf '%s\n' "$tracked"))"
xargs --no-run-if-empty kubectl delete --ignore-not-found <<< "$removed"
write_inventory "$tracked"

# secrets of revisions in the history are kept for rollbacks.
used="$(
  kubectl get cronjobs,jobs,replicasets --selector "$selector" --output json |
    jq --raw-output '.. | objects | (.secretRef?.name, .secretKeyRef?.name, .secret?.secretName) // empty | "secret/" + .'
)"
kubectl get secrets --selector "$selector" --output name |
  { grep --invert-match --line-regexp --fixed-strings --file <(printf '%s\n%s\n' "$used" "$applied") || true; } |
  xargs --no-run-if-empty kubectl delete

# cronjobs with this annotation run once after each deployment, like indexing, so that the deployment does not wait for
# their schedule. not while one of their jobs runs, because jobs of a cronjob must not overlap.
run_after_deploy="acdh.oeaw.ac.at/run-after-deploy"
cronjobs="$(
  kubectl get cronjobs --selector "$selector" --output json |
    jq --raw-output --arg annotation "$run_after_deploy" \
      '.items[] | select(.metadata.annotations[$annotation] == "true") | .metadata.name'
)"

for cronjob in $cronjobs; do
  # by owner, because the `active` jobs of a cronjob leave out those that were not scheduled, like from deployments.
  running="$(
    kubectl get jobs --output json |
      jq --raw-output --arg cronjob "$cronjob" '[
        .items[]
        | select(any(.metadata.ownerReferences[]?; .kind == "CronJob" and .name == $cronjob))
        | select(any(.status.conditions[]?; (.type == "Complete" or .type == "Failed") and .status == "True") | not)
      ] | length'
  )"

  if [ "$running" != 0 ]; then
    echo "::warning::Not running cronjob/$cronjob after the deployment, because one of its jobs is running"
    continue
  fi

  # the name of a cronjob has at most 52 characters, so the name of the job fits into 63.
  kubectl create job "$cronjob-$(date +%s)" --from "cronjob/$cronjob"
done

if [ "$(jq --raw-output '.ingress.access' "$VALUES_FILE")" = public ]; then
  origin="$(jq --raw-output '.baseUrl | capture("^(?<origin>[a-z]+://[^/]+)").origin' "$VALUES_FILE")"
  path="$(
    kubectl get deployment "$name" \
      --output 'jsonpath={.spec.template.spec.containers[0].readinessProbe.httpGet.path}'
  )"

  "$action_path/check-url.sh" "$origin$path"

  for host in $(jq --raw-output '.ingress.tls.redirectHosts // [] | .[]' "$VALUES_FILE"); do
    "$action_path/check-url.sh" "https://$host$path" "$origin$path"
  done
fi
