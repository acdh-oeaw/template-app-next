# Deployment

Pushes to `main` deploy to the `production` environment, and pushes to `development` to the `development` environment,
after the checks and end-to-end tests pass. To redeploy, like after changing a variable, run the workflow by hand:

```sh
gh workflow run build-deploy.yaml --ref main
```

[`.github/workflows/build-deploy.yaml`](../.github/workflows/build-deploy.yaml) runs these steps:

1. `bun run env:deploy` selects the variables in [`lib/env/schema.ts`](../lib/env/schema.ts) from
   [`configs/deployments.ts`](../configs/deployments.ts), and from GitHub variables and secrets with the same name. It fails
   when one is missing, invalid, or defined more than once. Other variables and secrets are ignored. `phases` in the
   metadata of a variable sets whether the build, the container or both need it. The default is the build for public
   variables, and the container for server variables. A server variable that is read while prerendering needs
   `["build", "runtime"]`, one that only jobs of the deployment read, like the key to index, needs `["job"]`, and one
   with `[]` cannot be configured. It also writes the values of the chart, from the
   deployment in `configs/deployments.ts`.
2. [`.github/actions/build-image`](../.github/actions/build-image/action.yaml) builds the image, and pushes it to the GitHub
   container registry. Kubernetes pulls without credentials, so the package must be public, and so is everything that
   the build reads. `bun run env:deploy` therefore rejects GitHub secrets that the build needs. The exception is
   `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY`: Next.js stores a key in the build output anyway, also a generated one.
3. [`.github/actions/deploy`](../.github/actions/deploy/action.yaml) renders its Helm chart with `helm template`, runs the
   jobs with the annotation `acdh.oeaw.ac.at/run-before-rollout: "true"`, like [database migrations](#database-migrations),
   applies the chart with `kubectl`, and waits until the new pods are ready. Then it deletes resources that are no longer in the chart,
   runs the cronjobs with the annotation `acdh.oeaw.ac.at/run-after-deploy: "true"` once, unless one of their jobs is
   running, and requests the public url. Otherwise it prints the logs of the pods, rolls the deployment back, and fails.

Helm only renders the chart: there is no Helm release, whose state can get stuck in `pending-upgrade` and block the next
deployment. Without a release, `deploy.sh` keeps track of the resources it applied in a config map named
`<name>-inventory`, and deletes those that are removed from the chart, of any kind. It never deletes persistent volume
claims, which would delete their data.

The variables of the container are stored in an immutable secret with a hash of its content in the name, so that changed
values restart the pods, and a rollback also restores the previous values. Variables with the phase `job`, like the key
to index, are in a secret of their own, which only resources in `extraResources` reference, by the name from
`{{ include "app.jobEnvSecretName" . }}`, so that the container of the app does not get them. A rollback only covers the deployment, not
other resources, like the ingress or cronjobs.

[`configs/deployments.ts`](../configs/deployments.ts) is the only place with configuration for each deployment: the values
of the chart, like the namespace and the ingress, and the variables that differ between deployments, like the base url,
which determines the host of the ingress. Production has its own namespace, so that nothing that cleans up in the other
one can affect it. Namespaces are not created by the workflow. `bun test` renders the chart for each deployment, which
checks the values against [`values.schema.json`](../.github/actions/deploy/chart/values.schema.json), and checks that
deployments do not share a host or a name.

The deploy action only depends on its inputs, so that it can move to a repository that ACDH apps share: the chart,
`deploy.sh` and `check-url.sh` are in its folder. The chart's defaults are those of the ACDH cluster.

## Set up a new app

1. Set the namespaces, base urls and ingress options in [`configs/deployments.ts`](../configs/deployments.ts).
2. Create both namespaces in Rancher, and add "Service user for GitHub Actions" (`githubactions`) as a member of their
   project. `KUBE_CONFIG` belongs to that user, so the workflow cannot deploy to a project without it.
3. Create the GitHub environments, and only allow the branch that deploys to each, so that workflows on other branches
   cannot read its secrets:

   ```sh
   for deployment in production:main development:development; do
     environment="${deployment%%:*}" branch="${deployment#*:}"
     gh api --method PUT "repos/{owner}/{repo}/environments/$environment" --input - \
       <<< '{"deployment_branch_policy":{"protected_branches":false,"custom_branch_policies":true}}'
     gh api --method POST "repos/{owner}/{repo}/environments/$environment/deployment-branch-policies" -f name="$branch"
   done
   ```

   This only protects secrets of the environments. Secrets of the repository and the organization, like `KUBE_CONFIG`,
   can be read by workflows on any branch, also by those of pull requests from branches of the repository, which run
   their own version of the workflow files.

4. Only allow changes to the branches that deploy through pull requests that pass the
   [checks](development.md#continuous-integration), because the branch policy of an environment checks the branch, not
   who pushed to it:

   ```sh
   gh api --method POST "repos/{owner}/{repo}/rulesets" --input - <<'EOF'
   {
     "name": "Deployed branches",
     "target": "branch",
     "enforcement": "active",
     "conditions": { "ref_name": { "include": ["refs/heads/main", "refs/heads/development"], "exclude": [] } },
     "rules": [
       { "type": "deletion" },
       { "type": "non_fast_forward" },
       {
         "type": "pull_request",
         "parameters": {
           "required_approving_review_count": 0,
           "dismiss_stale_reviews_on_push": false,
           "require_code_owner_review": false,
           "require_last_push_approval": false,
           "required_review_thread_resolution": false
         }
       },
       {
         "type": "required_status_checks",
         "parameters": {
           "strict_required_status_checks_policy": false,
           "do_not_enforce_on_create": true,
           "required_status_checks": [{ "context": "All checks", "integration_id": 15368 }]
         }
       }
     ]
   }
   EOF
   ```

   The `integration_id` is the one of GitHub Actions, so that nothing else can report the check.

   With more than one maintainer, set `required_approving_review_count` to `1`, so that a change needs a review before
   it deploys.

5. Set the variables and secrets, with the name in [`lib/env/schema.ts`](../lib/env/schema.ts):

   | Name                                 | Kind     | Set for                                                                    |
   | ------------------------------------ | -------- | -------------------------------------------------------------------------- |
   | `KUBE_CONFIG`                        | secret   | organization, already set                                                  |
   | `SERVICE_ID`                         | variable | repository                                                                 |
   | `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` | secret   | each environment, optional, needed with replicas                           |
   | Variables of features                |          | see [Contact form](features/contact-form.md), [Search](features/search.md) |

   ```sh
   gh variable set SERVICE_ID --body <redmine id>
   openssl rand -base64 32 | gh secret set NEXT_SERVER_ACTIONS_ENCRYPTION_KEY --env production
   ```

   Set values that must differ between environments only for the environments, not for the repository: GitHub falls back
   to the value of the repository, so an environment without its own would silently use it. Otherwise the deployment
   fails.

6. If the package in the GitHub container registry is private, the first deployment fails, because the image cannot be
   pulled. Make the package public, and run the workflow again.

7. To use previews, follow [Previews of pull requests](#previews-of-pull-requests). Without them, delete
   [`.github/workflows/preview.yaml`](../.github/workflows/preview.yaml), which also runs every night.

## Previews of pull requests

A pull request with the label `preview` is deployed to a url of its own, like
`https://template-app-next-pr-12.acdh-dev.oeaw.ac.at`, which a comment links to, and again with each push. It does not wait
for the checks. [`.github/workflows/preview.yaml`](../.github/workflows/preview.yaml) deletes the preview when the pull
request is closed, or loses the label. Pull requests from forks have no previews, because they get no secrets.

`createPreviewDeployment()` in [`configs/deployments.ts`](../configs/deployments.ts) has the configuration. Previews are in
the namespace of development, and each has its own certificate and search index.

Deployments of a pull request run one after the other. After several quick pushes, the first and the last are deployed, and
those in between are skipped, because they are not the latest commit anymore. Deleting waits in the same queue.

To set them up:

```sh
gh label create preview --description "Deploy a preview of the pull request"
gh api --method PUT "repos/{owner}/{repo}/environments/preview" --input - \
  <<< '{"deployment_branch_policy":{"protected_branches":false,"custom_branch_policies":true}}'
# the ref of workflows that run for a pull request
gh api --method POST "repos/{owner}/{repo}/environments/preview/deployment-branch-policies" -f name="refs/pull/*/merge"
```

Then set the variables and secrets of features for the `preview` environment, like for the others.

Everyone with the triage role can add the label, which GitHub cannot restrict. To decide who may deploy a preview, add
required reviewers to the `preview` environment. They approve each deployment, also after a push. Deleting needs no
approval. A pull request runs its own version of the workflow, so a condition in the workflow would not restrict anyone
who can push a branch.

[`.github/actions/delete-preview`](../.github/actions/delete-preview/action.yaml) deletes a preview, and refuses names that
don't end with `-pr-<number>`:

1. It deletes cronjobs, and their running jobs. Then it runs those with the annotation
   `acdh.oeaw.ac.at/run-before-delete: "true"` once, in the cluster, with the variables of the preview. They delete what
   is outside of the cluster, like the search index. They need `activeDeadlineSeconds`, and `suspend: true`, so that they
   don't run otherwise. When one fails, the rest of the preview is kept, so that it can run again.
2. It deletes the resources in the inventory, and jobs, secrets and persistent volume claims by their labels. Claims from
   the `volumeClaimTemplates` of a stateful set need these labels in the template.
3. It deletes the images of the pull request, whose tags start with `pr-<number>-`. The workflow can only do this when the
   repository has the admin role for the package, which it has when a workflow created the package.

GitHub does not run workflows for a pull request with merge conflicts, so closing one does not delete its preview. Every
night, the workflow deletes previews and images without an open pull request with the label, which also repeats what
failed before. To do this right away, run `gh workflow run preview.yaml`.

## Cluster

The chart and `deploy.sh` expect these in the cluster:

- Traefik, with the ingress classes `traefik` and `traefik-proxy-protocol`, the middlewares `compress`, `hsts` and
  `redirect-https` in the `kube-system` namespace, and, for redirect hosts, the Gateway API with the gateway class
  `traefik` and entrypoints on ports `8000` and `8443`
- cert-manager, with the cluster issuers `acdh-prod` and `letsencrypt-prod`
- A kubeconfig that can manage the resources of the chart in the namespace, and read and delete replica sets, jobs and
  secrets, and, for previews, persistent volume claims

## Ingress

`ingress` in [`configs/deployments.ts`](../configs/deployments.ts) sets what differs between deployments:

- `access`: after deploying, the workflow requests the path of the readiness probe at the base url for up to five
  minutes, and fails unless it responds, like when a middleware does not exist. The deployment is not rolled back. Use
  `"restricted"` when GitHub cannot reach the app, like behind a login
- `className`: `traefik` works for every host. `traefik-proxy-protocol` forwards the addresses of clients, but the proxy in
  front of the cluster must send the host there. Otherwise the url responds with a 404 page of the cluster, and
  cert-manager gets no certificate, so ask the administrators of the cluster first. With `traefik`, the app sees the
  address of a proxy instead, so [rate limits by address](#rate-limiting) must stay off. After changing the class of an
  existing deployment, delete its certificate with
  `kubectl delete certificate <name>-tls -n <namespace>`, so that cert-manager recreates it with the new class. Otherwise
  renewals can fail, which only shows when the old certificate expires
- `tls`: with `terminatedBy: "cluster"`, cert-manager requests a certificate from `certIssuer`, which is `acdh-prod` for
  `oeaw.ac.at` domains, and `letsencrypt-prod` for others, and Traefik redirects http to https. Use
  `terminatedBy: "upstream"` for the few domains whose tls is terminated before the cluster, by the computing center of
  the ÖAW, whose proxy must redirect to https. The base url still starts with `https://`. Its proxy can be an additional
  hop, so check which addresses the app receives in `x-forwarded-for`, and set `TRUSTED_PROXY_COUNT` accordingly, before
  relying on rate limiting
- `annotations`: take precedence over those of the chart. The chart sets the middlewares of Traefik in
  `traefik.ingress.kubernetes.io/router.middlewares`: `compress`, so compression is disabled in
  [`next.config.ts`](../next.config.ts), and `redirect-https` and `hsts` with `terminatedBy: "cluster"`, because with
  `"upstream"` the proxy sets `strict-transport-security`. To add a middleware, set the whole list, separated by commas,
  including `hsts`

## Redirect hosts

Domains outside of `oeaw.ac.at` often have a second host, like `www.example.at` for `https://example.at`. The base url
sets which one is canonical. List the others in `redirectHosts` of `tls`, so that they redirect permanently to it,
keeping the path:

```ts
ingress: {
  access: "public",
  className: "traefik",
  tls: { terminatedBy: "cluster", certIssuer: "letsencrypt-prod", redirectHosts: ["www.example.at"] },
},
```

The chart renders a Gateway and an HTTPRoute of the Kubernetes Gateway API for them, named after the deployment, and
cert-manager requests a certificate for each host. With `terminatedBy: "upstream"`, the proxy before the cluster has to
redirect. The url check after deploying also checks the redirects.

## More resources

Add resources, like a cronjob, to `extraResources` of a deployment in [`configs/deployments.ts`](../configs/deployments.ts).
Strings can use Helm templates, like `{{ .Values.name }}`. Resources get the labels of the app, and are deleted when they
are removed.

- The labels are added to the resource itself, not to the jobs and pods of a cronjob. Give those the
  `app.kubernetes.io/instance` and `app.kubernetes.io/managed-by` labels, so that `deploy.sh` keeps the secrets that
  running jobs use, but their own `app.kubernetes.io/name`, because the service sends requests to pods with the name and
  instance of the app, like `createSearchIndexCronJob()` does
- Jobs that `deploy.sh` creates from a cronjob are not among its `active` jobs, so `concurrencyPolicy: Forbid` does not
  stop a scheduled run while one of them runs. Set `ttlSecondsAfterFinished`, because the history limits of a cronjob
  don't delete them either
- A deployment that mounts a `ReadWriteOnce` volume needs the `Recreate` strategy, because the new pod may not be able to
  mount the volume while the old pod runs
- The image only contains the Next.js server. A script needs to be bundled with `bun build` in the `Dockerfile`, and
  listed in `.dockerignore`, like `scripts/search-index.ts`
- The root filesystem of the container is read-only. The app can write to `/tmp` and `.next/cache`, which are emptied
  when the pod restarts

### Database migrations

A `Job` with the annotation `acdh.oeaw.ac.at/run-before-rollout: "true"` runs in each deployment, with the new image,
before anything else changes. When it fails, the deployment stops, and the previous version of the app keeps running. An
init container would run in every pod instead. Several jobs run one after the other, in their order in `extraResources`.

```ts
const migrationJob: KubernetesResource = {
	apiVersion: "batch/v1",
	kind: "Job",
	metadata: {
		name: "{{ .Values.name }}-migrate",
		labels: { "app.kubernetes.io/name": "migrate" },
		annotations: { "acdh.oeaw.ac.at/run-before-rollout": "true" },
	},
	spec: createJobTemplate({
		name: "migrate",
		command: ["bun", "jobs/migrate.js"],
		backoffLimit: 0,
		activeDeadlineSeconds: 10 * 60,
		resources: { requests: { cpu: "50m", memory: "128Mi" }, limits: { memory: "512Mi" } },
	}).spec,
};
```

- Bundle the script in the `Dockerfile`, and copy the migrations into the image
- Give the connection string of a user that may change the schema the phase `job` in its metadata, so that the app
  doesn't get it
- The deployment waits until `activeDeadlineSeconds`, which is required, so keep it well below the `timeout-minutes` of
  the workflow
- The previous version of the app runs while the job does, and again after a rollback, which does not revert the database.
  So migrations must work with it, like by removing a column only after the version that no longer uses it is deployed

To change what all deployments render, change the chart in
[`.github/actions/deploy/chart/`](../.github/actions/deploy/chart/), and its schema with it.

To remove a deployment, like the one for development:

```sh
kubectl delete configmaps,cronjobs,deployments,gateways,httproutes,ingresses,secrets,services \
  --namespace template-app-next-development \
  --selector app.kubernetes.io/instance=frontend-development,app.kubernetes.io/managed-by=deploy-action
```

This leaves the certificates of cert-manager, and their secrets.

## Health checks

The probes use `/api/health/live` and `/api/health/ready`, which respond with `200` while the server is up.
Liveness failures restart the container, so the liveness endpoint only checks the process itself. Readiness failures
stop traffic to the pod, so checks for dependencies like a database belong in the readiness endpoint.

## Logs and traces

The collector of the ACDH cluster sends what containers write to stdout and stderr to
[SigNoz](https://signoz.logcluster.acdh-dev.oeaw.ac.at), with their namespace, deployment and pod as attributes, see
[Logging](logging.md). Unlike `kubectl logs`, it keeps the logs of pods that no longer exist, like those of a deployment
that was rolled back. The app also sends its traces there, named after `OTEL_SERVICE_NAME`, see
[OpenTelemetry](features/opentelemetry.md).

To read logs and traces from a script or an agent, use a service account rather than a personal login. A SigNoz admin creates it
in Settings → Service Accounts, with the read-only role `signoz-viewer`, and adds a key in its Keys tab, ideally with an
expiration date. The key is only shown once. The app does not use it, so it is not in `lib/env/schema.ts`: keep it in
your shell or a password manager, not in the repository.

```sh
export SIGNOZ_URL=https://signoz.logcluster.acdh-dev.oeaw.ac.at
export SIGNOZ_API_KEY=<key>

# responds with 401 for an invalid key
curl --silent --fail-with-body --header "SIGNOZ-API-KEY: $SIGNOZ_API_KEY" "$SIGNOZ_URL/api/v1/service_accounts/me"
```

[`/api/v5/query_range`](https://signoz.io/docs/logs-management/logs-api/overview/) returns log lines or spans, filtered
with an [expression](https://signoz.io/docs/logs-management/logs-api/payload-model/) over their attributes, between
`start` and `end` in milliseconds. The namespace and name of a deployment are those in
[`configs/deployments.ts`](../configs/deployments.ts). For example, the latest 100 lines of production in the last hour:

```sh
end=$(($(date +%s) * 1000))
start=$((end - 60 * 60 * 1000))

curl --silent --fail-with-body "$SIGNOZ_URL/api/v5/query_range" \
  --header "SIGNOZ-API-KEY: $SIGNOZ_API_KEY" \
  --header "Content-Type: application/json" \
  --data @- <<EOF | jq --raw-output '.data.data.results[0].rows[] | [.timestamp, .data.body] | @tsv'
{
  "start": $start,
  "end": $end,
  "requestType": "raw",
  "compositeQuery": {
    "queries": [
      {
        "type": "builder_query",
        "spec": {
          "name": "A",
          "signal": "logs",
          "filter": {
            "expression": "resource.k8s.namespace.name = 'template-app-next' AND resource.k8s.deployment.name = 'frontend'"
          },
          "order": [{ "key": { "name": "timestamp" }, "direction": "desc" }, { "key": { "name": "id" }, "direction": "desc" }],
          "limit": 100,
          "offset": 0
        }
      }
    ]
  }
}
EOF
```

For older lines, increase `offset` by `limit`. Without `resource.`, SigNoz warns that the attributes are ambiguous.

- To only get errors, add `AND severity_text = 'error'`. SigNoz reads the severity from the `level` of a json line, and
  keeps its case, which is lowercase for the [logger](logging.md)
- For the log lines of one request, add `AND body CONTAINS '<trace id>'`. SigNoz only parses the severity of a json
  line, so its `trace_id` is not an attribute
- For spans, set `signal` to `traces`, and filter by `service.name = 'template-app-next'`, or by
  `trace_id = '<trace id>'` for the spans of one request

Agents can also use the [SigNoz MCP server](https://github.com/SigNoz/signoz-mcp-server), which searches logs and
traces, and fetches a trace by its id. Add it for your user rather than the project, so that it doesn't start for
others: `claude mcp add --scope user signoz <path>/signoz-mcp-server -e SIGNOZ_URL=$SIGNOZ_URL -e SIGNOZ_API_KEY=<key>`.

## Docker

[`.dockerignore`](../.dockerignore) is an allowlist: when the build needs a new top-level file or folder, add it there.

The Bun version is passed as `BUN_VERSION` build arg, and has no default: it comes from `devEngines` in `package.json`.
Image tags are exact versions or `canary`, so a range resolves to the newest matching release with `bun pm view`.

Public and build-time variables are passed to `docker build` as a single `dotenv` secret. Secrets don't invalidate the
build cache, so the sha256 hash of the secret must be passed as `DOTENV_HASH` build arg, and the build fails if it
doesn't match.

The deployment id for [version skew protection](https://nextjs.org/docs/app/guides/self-hosting#version-skew) is
passed as `NEXT_DEPLOYMENT_ID` build arg. It must change whenever the build output does, so it combines the git commit
hash with the hash of the `dotenv` secret, which is shortened because the deployment id is added to asset urls.

```sh
bun_version="$(jq -r '.devEngines.runtime.version' package.json)"
[ "$bun_version" = canary ] || bun_version="$(bun pm view "bun@$bun_version" version)"

docker build \
  --secret id=dotenv,src=.env.production.local \
  --build-arg BUN_VERSION="$bun_version" \
  --build-arg DOTENV_HASH="$(sha256sum .env.production.local | cut -d " " -f 1)" \
  --build-arg NEXT_DEPLOYMENT_ID="$(git rev-parse HEAD)-$(sha256sum .env.production.local | cut -c 1-12)" \
  .
```

In GitHub Actions, [`.github/actions/build-image`](../.github/actions/build-image/action.yaml) does the same, see
[Deployment](#deployment).

Server variables that are only read at runtime are passed to the container, not to `docker build`.

Search engines may not index the app unless `SEARCH_ENGINE_INDEXING` is `allowed`: every response sets
`x-robots-tag: noindex, nofollow`, and `robots.txt` leaves out the sitemap. `robots.txt` still allows crawling, because
a crawler that may not fetch a page never sees its `noindex`, and can list the url when other sites link to it. Set it
in `configs/deployments.ts` only for the production deployment on its public domain. The build reads it, so changing it
needs a new image.

To verify the app in Google Search Console, prefer a domain property, which is verified with a DNS record and needs no
change to the app. Without access to the DNS, add a url-prefix property, choose the HTML tag method, and set
`GOOGLE_SITE_VERIFICATION` in `configs/deployments.ts` to the `content` of the tag. It is not a secret, because every
page includes it. The build reads it, so it needs a new image. Keep it set, because Google checks it again regularly.

## Rate limiting

Rate limits by address, like the one of the contact form, are off by default, because with the ingress class `traefik`
the app does not receive the addresses of clients, so all of them would share one limit. Limits by another key, like the
id of a user, are always on. To turn on limits by address:

1. Ask the administrators of the cluster whether the host can use the ingress class `traefik-proxy-protocol`
2. After they approve, set `className: "traefik-proxy-protocol"` for the deployment in
   [`configs/deployments.ts`](../configs/deployments.ts), see [Ingress](#ingress) for what to do when it already exists
3. Set `TRUSTED_PROXY_COUNT: "1"` in its `env`. This is the number of reverse proxies that append to the
   `x-forwarded-for` header. It is `1` on the ACDH cluster, although there is another proxy in front of it, because
   Traefik replaces the header of the client, so it only has one address. With a higher number than there are addresses,
   the app finds none, and rate limited actions fail
4. Deploy, and check that the app receives the addresses of clients in `x-forwarded-for`, and not the one of a proxy

The default store of rate limiters is in memory, so each replica counts on its own. With several replicas, use a
shared store, like Valkey, see `RateLimitStore` in [`lib/rate-limit/rate-limiter.ts`](../lib/rate-limit/rate-limiter.ts).
