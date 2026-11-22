#!/usr/bin/env bash
set -euo pipefail

CLUSTER=ai-agent
NAMESPACE=ai-agent
IMAGE=ai-agent:local
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

for tool in docker kind kubectl; do
  command -v "$tool" >/dev/null || { echo "Missing '$tool'. See README → Kubernetes (optional)."; exit 1; }
done
[[ -f .env.local ]] || { echo "Missing .env.local (copy .env.example and add your keys)."; exit 1; }

kind get clusters | grep -qx "$CLUSTER" || kind create cluster --name "$CLUSTER"
kubectl config use-context "kind-$CLUSTER" >/dev/null

echo "→ Building and loading the image"
docker build -t "$IMAGE" .
kind load docker-image "$IMAGE" --name "$CLUSTER"

echo "→ Namespace, config and secrets"
kubectl apply -k k8s -l tier=db >/dev/null 2>&1 || true
SECRET_ENV="$(mktemp)"
trap 'rm -f "$SECRET_ENV"' EXIT
grep -E '^[A-Z_]+=' .env.local >"$SECRET_ENV" || true
existing() { kubectl -n "$NAMESPACE" get secret app-secrets -o "jsonpath={.data.$1}" 2>/dev/null | base64 -d 2>/dev/null || true; }
grep -q '^BETTER_AUTH_SECRET=.' "$SECRET_ENV" ||
  echo "BETTER_AUTH_SECRET=$(existing BETTER_AUTH_SECRET | grep . || openssl rand -base64 32)" >>"$SECRET_ENV"
echo "POSTGRES_PASSWORD=$(existing POSTGRES_PASSWORD | grep . || openssl rand -hex 24)" >>"$SECRET_ENV"
kubectl -n "$NAMESPACE" create secret generic app-secrets --from-env-file="$SECRET_ENV" \
  --dry-run=client -o yaml | kubectl apply -f - >/dev/null

echo "→ Postgres"
kubectl apply -k k8s -l tier=db
kubectl -n "$NAMESPACE" rollout status statefulset/postgres --timeout=180s

echo "→ Migrations (Job, before the app starts)"
kubectl -n "$NAMESPACE" delete job migrate --ignore-not-found
kubectl apply -k k8s -l tier=migrate
kubectl -n "$NAMESPACE" wait --for=condition=complete job/migrate --timeout=180s

echo "→ API and workers"
kubectl apply -k k8s -l tier=app
kubectl -n "$NAMESPACE" rollout restart deployment/api deployment/worker >/dev/null
kubectl -n "$NAMESPACE" rollout status deployment/api --timeout=180s
kubectl -n "$NAMESPACE" rollout status deployment/worker --timeout=180s
kubectl -n "$NAMESPACE" get pods

cat <<EOF

Running. Open the app with:
  kubectl -n $NAMESPACE port-forward svc/api 3000:80
then visit http://localhost:3000. Tear down with: pnpm k8s:down
EOF
