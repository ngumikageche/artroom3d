#!/usr/bin/env bash
# Kizazi storefront deployment (one brand; ported from the Veronica storefront's two-address script).
#
#   ./deploy.sh setup    first time on a server — asks what it needs
#   ./deploy.sh upgrade  rebuild and restart — asks nothing
#   ./deploy.sh version  what is installed, configured, and running
#   ./deploy.sh uninstall  remove the container, image, nginx site and (asked) the rest
#
# setup and the explicit nginx command configure host nginx and certificates.
# upgrade only rebuilds the container, so code and .env changes are easy to ship.
# Every brand's address reaches the same server; nginx passes the visitor's
# Host unchanged so server.mjs can select the brand from SITES. The brands are
# BRAND_KEYS below (src/shared/brands.mjs): here one, kizazi.
set -euo pipefail

readonly ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
readonly ENV_FILE="$ROOT/.env"
readonly APP_PORT=3000
readonly DEFAULT_HOST_PORT=4100
readonly IMAGE_NAME=kizazi-storefront
readonly CONTAINER_NAME=kizazi-storefront
readonly PROJECT_MATCH=kizazi-storefront
# The brands this storefront serves (src/shared/brands.mjs), and what each is called.
readonly BRAND_KEYS="kizazi"
brand_title() {
  case "$1" in
    kizazi) printf 'Kizazi' ;;
    *) printf '%s' "$1" ;;
  esac
}
readonly DEFAULT_API_URL=https://api.regisamtech.co.ke

ARGS=()

if [ -t 1 ]; then
  readonly B=$'\033[1m' DIM=$'\033[2m' RED=$'\033[31m' YEL=$'\033[33m' GRN=$'\033[32m' OFF=$'\033[0m'
else
  readonly B='' DIM='' RED='' YEL='' GRN='' OFF=''
fi

step() { printf '\n%s==>%s %s%s%s\n' "$GRN" "$OFF" "$B" "$*" "$OFF"; }
info() { printf '    %s\n' "$*"; }
note() { printf '    %s%s%s\n' "$DIM" "$*" "$OFF"; }
warn() { printf '%s !%s  %s\n' "$YEL" "$OFF" "$*" >&2; }
die()  { printf '%sx%s  %s\n' "$RED" "$OFF" "$*" >&2; exit 1; }

SUDO_NEEDED=false
[ "$(id -u)" -eq 0 ] || SUDO_NEEDED=true
run_root() {
  if $SUDO_NEEDED; then sudo "$@"; else "$@"; fi
}

env_get() {
  [ -f "$ENV_FILE" ] || return 0
  grep -E "^$1=" "$ENV_FILE" | tail -n 1 | cut -d= -f2- || true
}
env_or() { local value; value=$(env_get "$1"); printf '%s' "${value:-$2}"; }

# Upsert without putting secret values into a sed expression.
env_set() {
  local key=$1 value=$2 tmp
  tmp=$(mktemp)
  if [ -f "$ENV_FILE" ] && grep -qE "^$key=" "$ENV_FILE"; then
    VALUE="$value" awk -v key="$key" '
      $0 ~ "^" key "=" && !done { print key "=" ENVIRON["VALUE"]; done = 1; next }
      { print }
    ' "$ENV_FILE" >"$tmp"
  else
    [ -f "$ENV_FILE" ] && cat "$ENV_FILE" >"$tmp"
    printf '%s=%s\n' "$key" "$value" >>"$tmp"
  fi
  mv "$tmp" "$ENV_FILE"
  chmod 600 "$ENV_FILE"
}

ensure_env() {
  [ -f "$ENV_FILE" ] && return 0
  cat >"$ENV_FILE" <<'HEADER'
# Written by ./deploy.sh. See .env.example for storefront settings.
HEADER
  chmod 600 "$ENV_FILE"
  info "Created .env"
}

ask() {
  local prompt=$1 default=${2:-} answer
  if [ -n "$default" ]; then
    read -r -p "    $prompt [$default]: " answer
    printf '%s' "${answer:-$default}"
  else
    read -r -p "    $prompt: " answer
    printf '%s' "$answer"
  fi
}

# Yes or no, with the default shown in capitals.
yes_no() {
  local answer hint="y/N"
  [ "${2:-n}" = y ] && hint="Y/n"
  read -r -p "    $1 [$hint]: " answer
  [[ "${answer:-${2:-n}}" =~ ^[Yy] ]]
}

valid_domain() {
  [[ "$1" =~ ^[a-zA-Z0-9]([a-zA-Z0-9-]*[a-zA-Z0-9])?(\.[a-zA-Z0-9]([a-zA-Z0-9-]*[a-zA-Z0-9])?)+$ ]]
}

site_domain() {
  local sites=$1 brand=$2 part
  for part in $sites; do
    case "$part" in
      "$brand"=*) printf '%s' "${part#*=}" | sed -E 's#^https?://##; s#/$##'; return 0 ;;
    esac
  done
}

# Every name nginx and the certificate cover: each brand's address, and the www. names setup was told exist
# (WWW_NAMES in .env). A .env from before that question keeps every www. name.
site_names() {
  local sites=$1 brand domains="" www=""
  for brand in $BRAND_KEYS; do
    domains="$domains $(site_domain "$sites" "$brand")"
    www="$www www.$(site_domain "$sites" "$brand")"
  done
  if [ -f "$ENV_FILE" ] && grep -qE '^WWW_NAMES=' "$ENV_FILE"; then
    printf '%s' "$domains $(env_get WWW_NAMES)" | xargs
  else
    printf '%s' "$domains $www" | xargs
  fi
}

# Addresses a brand had before (OLD_ADDRESSES in .env, "kizazi=old.example"; setup adds one
# when an address is changed). nginx answers them with a permanent redirect to the current address, so
# links people kept and search results still arrive; the current names themselves are never listed.
old_names() {
  local brand=$1 sites=${2:-} part name current
  current=" $([ -n "$sites" ] && site_names "$sites") "
  for part in $(env_get OLD_ADDRESSES); do
    case "$part" in "$brand"=*) name=${part#*=} ;; *) continue ;; esac
    valid_domain "$name" && [[ "$current" != *" $name "* ]] && printf '%s\n' "$name"
  done
  return 0
}

# What one brand's certificate covers: its address, its www. name where it has one, its old addresses.
brand_names() {
  local sites=$1 brand=$2 domain name
  domain=$(site_domain "$sites" "$brand")
  printf '%s\n' "$domain"
  for name in $(site_names "$sites"); do [ "$name" = "www.$domain" ] && printf '%s\n' "$name"; done
  old_names "$brand" "$sites"
}

# SITES names every brand once, each with its own valid address, and nothing else.
valid_sites() {
  local sites=$1 part brand address seen_brands=" " seen_addresses=" "
  local -a parts
  read -r -a parts <<<"$sites"
  for part in "${parts[@]}"; do
    brand=${part%%=*}; address=${part#*=}
    [[ " $BRAND_KEYS " == *" $brand "* ]] && [ "$brand" != "$part" ] || return 1
    address=${address#https://}; address=${address#http://}; address=${address%/}
    valid_domain "$address" || return 1
    [[ "$seen_brands" != *" $brand "* && "$seen_addresses" != *" $address "* ]] || return 1
    seen_brands="$seen_brands$brand "; seen_addresses="$seen_addresses$address "
  done
  for brand in $BRAND_KEYS; do [[ "$seen_brands" == *" $brand "* ]] || return 1; done
}

# A missing DNS name must not make certbot reject the names that do resolve.
resolves() {
  if command -v getent >/dev/null 2>&1; then
    getent hosts "$1" >/dev/null 2>&1
  elif command -v host >/dev/null 2>&1; then
    host "$1" >/dev/null 2>&1
  else
    return 0
  fi
}

listening_ports() {
  if command -v ss >/dev/null 2>&1; then
    ss -ltnH 2>/dev/null | awk '{n=split($4,a,":"); print a[n]}'
  elif command -v netstat >/dev/null 2>&1; then
    netstat -ltn 2>/dev/null | awk 'NR>2 {n=split($4,a,":"); print a[n]}'
  fi | grep -E '^[0-9]+$' | sort -un || true
}
port_in_use() { listening_ports | grep -qx "$1"; }
container_on_port() {
  docker ps --format '{{.Names}}|{{.Ports}}|{{.Image}}' 2>/dev/null |
    awk -F'|' -v p=":$1->" '$2 ~ p { print $1 " (" $3 ")" }'
}
port_is_ours() { container_on_port "$1" | grep -q "$PROJECT_MATCH"; }

find_binary() {
  local name=$1 dir
  if command -v "$name" >/dev/null 2>&1; then command -v "$name"; return 0; fi
  for dir in /usr/sbin /usr/local/sbin /sbin /usr/bin /usr/local/bin /snap/bin; do
    if [ -x "$dir/$name" ]; then printf '%s\n' "$dir/$name"; return 0; fi
  done
  return 1
}
NGINX_BIN=""
CERTBOT_BIN=""
resolve_tools() {
  NGINX_BIN=$(find_binary nginx || true)
  CERTBOT_BIN=$(find_binary certbot || true)
}
nginx_site_path() {
  if [ -d /etc/nginx/sites-available ]; then
    printf '/etc/nginx/sites-available/%s' "$CONTAINER_NAME"
  else
    printf '/etc/nginx/conf.d/%s.conf' "$CONTAINER_NAME"
  fi
}

render_site() {
  local port=$1 names=$2
  cat <<NGINX
# Kizazi storefront — generated by deploy.sh.
server {
    listen 80;
    listen [::]:80;
    server_name $names;

    client_max_body_size 12m;
    proxy_http_version 1.1;
    # Keep the incoming address: server.mjs chooses the brand from Host.
    proxy_set_header Host              \$host;
    proxy_set_header X-Forwarded-For   \$proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto \$scheme;
    # The application deliberately ignores this header; clear any value from a prior proxy.
    proxy_set_header X-Forwarded-Host  "";
    proxy_set_header Connection        "";

    location / {
        proxy_pass http://127.0.0.1:$port;
        proxy_connect_timeout 5s;
        proxy_read_timeout 40s;
    }

    location /api/ {
        proxy_pass http://127.0.0.1:$port;
        proxy_connect_timeout 5s;
        proxy_read_timeout 60s;
        proxy_send_timeout 60s;
    }

    # nginx must not buffer or cache the event stream, and must keep it open.
    location = /events {
        proxy_pass http://127.0.0.1:$port;
        proxy_buffering off;
        proxy_cache off;
        proxy_read_timeout 1h;
    }

    location = /webhooks/regex {
        proxy_pass http://127.0.0.1:$port;
        proxy_request_buffering off;
        proxy_read_timeout 15s;
        client_max_body_size 1m;
    }
}
NGINX
}

render_redirects() {
  local sites=$1 brand old new
  for brand in $BRAND_KEYS; do
    new=$(site_domain "$sites" "$brand")
    for old in $(old_names "$brand" "$sites"); do
      cat <<NGINX

# $old was this brand's address before: everything asked of it moves to $new.
server {
    listen 80;
    listen [::]:80;
    server_name $old;
    return 301 \$scheme://$new\$request_uri;
}
NGINX
    done
  done
}

configure_nginx() {
  local sites=$1 port=$2 path tmp backup
  local names
  names=$(site_names "$sites")
  [ -n "$NGINX_BIN" ] || die "nginx is not installed. Install nginx, then run ./deploy.sh nginx."
  path=$(nginx_site_path)
  tmp=$(mktemp)
  { render_site "$port" "$names"; render_redirects "$sites"; } >"$tmp"
  if [ -f "$path" ]; then
    backup="$path.bak-$(date +%Y%m%d%H%M%S)"
    run_root cp "$path" "$backup"
    info "Previous nginx site saved at $backup"
  fi
  run_root cp "$tmp" "$path"
  rm -f "$tmp"
  if [ -d /etc/nginx/sites-enabled ]; then
    run_root ln -sfn "$path" "/etc/nginx/sites-enabled/$CONTAINER_NAME"
  fi
  if run_root "$NGINX_BIN" -t; then
    run_root systemctl reload nginx 2>/dev/null || run_root "$NGINX_BIN" -s reload
    info "Wrote and reloaded $path"
  else
    if [ -n "${backup:-}" ]; then run_root cp "$backup" "$path"; else run_root rm -f "$path"; fi
    die "nginx rejected the site. Restored its previous file; nothing was reloaded."
  fi
}

setup_tls() {
  local sites=$1 allow_prompt=${2:-false} brand email
  [ -n "$CERTBOT_BIN" ] || { warn "certbot is not installed; nginx is serving HTTP."; return 0; }
  email=$(env_get CERTBOT_EMAIL)
  if [ -z "$email" ]; then
    if $allow_prompt; then
      read -r -p "    Email for certificate renewal notices: " email
      [ -n "$email" ] || { warn "No email given; skipping HTTPS."; return 0; }
    else
      warn "CERTBOT_EMAIL is not set; run ./deploy.sh setup to request HTTPS."
      return 0
    fi
    env_set CERTBOT_EMAIL "$email"
  fi
  # One certificate per brand: certbot refuses a whole request when one name fails, so a brand whose
  # DNS has not reached this server yet must not cost another its HTTPS.
  for brand in $BRAND_KEYS; do request_certificate "$sites" "$brand" "$email"; done
}

request_certificate() {
  local sites=$1 brand=$2 email=$3 cert_name name path backup=""
  local -a covered=() skipped=() args
  cert_name=$(site_domain "$sites" "$brand")
  for name in $(brand_names "$sites" "$brand"); do
    if resolves "$name"; then covered+=("$name"); else skipped+=("$name"); fi
  done
  if [ ${#skipped[@]} -gt 0 ]; then
    warn "No DNS answer for: ${skipped[*]}"
    note "Those names are left out of the certificate. Add DNS, then run ./deploy.sh nginx again."
  fi
  [ ${#covered[@]} -gt 0 ] || { warn "None of $cert_name's names resolve; no HTTPS for it yet."; return 0; }

  path=$(nginx_site_path)
  if [ -f "$path" ]; then
    backup="$path.bak-before-certbot-$(date +%Y%m%d%H%M%S)"
    run_root cp "$path" "$backup"
  fi
  args=(--nginx --cert-name "$cert_name" --redirect --agree-tos --no-eff-email --email "$email" --non-interactive)
  [ -d "/etc/letsencrypt/live/$cert_name" ] && args+=(--expand --keep-until-expiring)
  for name in "${covered[@]}"; do args+=(-d "$name"); done

  # certbot edits nginx itself. Keep a copy and test its result before reloading it.
  if run_root "$CERTBOT_BIN" "${args[@]}"; then
    if run_root "$NGINX_BIN" -t; then
      run_root systemctl reload nginx 2>/dev/null || run_root "$NGINX_BIN" -s reload
      info "HTTPS is active for ${covered[*]}"
    else
      [ -n "$backup" ] && run_root cp "$backup" "$path"
      run_root "$NGINX_BIN" -t || true
      warn "certbot left an invalid nginx config for $cert_name; restored the previous site file."
    fi
  else
    if [ -n "$backup" ]; then
      run_root cp "$backup" "$path"
      if run_root "$NGINX_BIN" -t; then
        run_root systemctl reload nginx 2>/dev/null || run_root "$NGINX_BIN" -s reload
      fi
    fi
    warn "certbot did not complete for $cert_name: check its names point at this server, then run ./deploy.sh nginx."
  fi
}

deploy_stack() {
  local port envfile status=0
  port=$(env_or HOST_PORT "$DEFAULT_HOST_PORT")
  step "Building the image"
  docker build -t "$IMAGE_NAME" "$ROOT"

  step "Starting the container"
  if docker inspect "$CONTAINER_NAME" >/dev/null 2>&1; then docker rm -f "$CONTAINER_NAME"; fi
  envfile=$(mktemp)
  chmod 600 "$envfile"
  trap 'rm -f "$envfile"' EXIT
  trap 'rm -f "$envfile"; exit 130' INT TERM
  {
    printf 'PORT=%s\n' "$APP_PORT"
    printf 'PUBLIC_API_BASE_URL=%s\n' "$(env_or PUBLIC_API_BASE_URL "$DEFAULT_API_URL")"
    printf 'PUBLIC_API_KEY=%s\n' "$(env_get PUBLIC_API_KEY)"
    printf 'PUBLIC_TENANT=%s\n' "$(env_get PUBLIC_TENANT)"
    printf 'SITES=%s\n' "$(env_get SITES)"
    printf 'REGEX_WEBHOOK_SIGNING_SECRET=%s\n' "$(env_get REGEX_WEBHOOK_SIGNING_SECRET)"
    printf 'HSTS_MAX_AGE=%s\n' "$(env_or HSTS_MAX_AGE 31536000)"
    printf 'GOOGLE_SIGN_IN=%s\n' "$(env_or GOOGLE_SIGN_IN off)"
  } >"$envfile"
  docker run -d --name "$CONTAINER_NAME" --restart unless-stopped \
    -p "127.0.0.1:$port:$APP_PORT" --env-file "$envfile" "$IMAGE_NAME" || status=$?
  rm -f "$envfile"
  trap - EXIT INT TERM
  return "$status"
}

verify() {
  local port=$1 sites=$2 attempt code body title sitemap host expected brand origin domain
  local -a parts
  step "Verifying"
  for attempt in {1..15}; do
    if curl -sf -o /dev/null "http://127.0.0.1:$port/healthz"; then break; fi
    [ "$attempt" -lt 15 ] || { warn "Container /healthz did not answer at 127.0.0.1:$port."; return 1; }
    sleep 1
  done
  info "container /healthz: 200"

  read -r -a parts <<<"$sites"
  for origin in "${parts[@]}"; do
    brand=${origin%%=*}; origin=${origin#*=}
    domain=${origin#https://}; domain=${domain#http://}; domain=${domain%/}
    resolves "$domain" || { note "$domain does not resolve here; skipped public checks."; continue; }
    body=$(curl -fsS --max-time 45 "https://$domain/" 2>/dev/null) || { warn "https://$domain/ did not answer successfully."; continue; }
    title=$(printf '%s' "$body" | sed -n 's/.*<title>\([^<]*\)<\/title>.*/\1/p' | head -n 1)
    expected=$(brand_title "$brand")
    code=$(curl -sS -o /dev/null -w '%{http_code}' --max-time 45 "https://$domain/" || true)
    if [ "$code" = 200 ] && [[ "$title" == *"$expected"* ]]; then
      info "https://$domain/ : $code, title: $title"
    else
      warn "https://$domain/ : $code, title: ${title:-not found}; expected $expected."
    fi

    sitemap=$(curl -fsS --max-time 30 "https://$domain/sitemap.xml" 2>/dev/null) || sitemap=""
    if [ -n "$sitemap" ]; then
      local wrong=false sitemap_host
      while IFS= read -r sitemap_host; do
        [ -n "$sitemap_host" ] || continue
        if [ "${sitemap_host,,}" != "${domain,,}" ]; then wrong=true; fi
      # Page addresses only: the image entries (Cloudinary) and the XML namespaces name other hosts by design.
      done < <(printf '%s' "$sitemap" | grep -Eo '<loc>https?://[^/<>" ]+' | sed -E 's#^<loc>https?://##' | sort -u || true)
      if $wrong; then warn "https://$domain/sitemap.xml names another address."; else info "https://$domain/sitemap.xml names only $domain"; fi
    else
      warn "https://$domain/sitemap.xml did not answer."
    fi

    code=$(curl -sS -o /dev/null -w '%{http_code}' --max-time 20 "https://$domain/webhooks/regex/health" || true)
    info "https://$domain/webhooks/regex/health: $code"
  done
}

cmd_setup() {
  command -v docker >/dev/null 2>&1 || die "Docker is not installed. Install Docker, then run setup again."
  docker info >/dev/null 2>&1 || die "Docker daemon is not reachable. Try: sudo systemctl start docker"
  ensure_env

  step "Storefront addresses"
  local old_sites port api_base api_key tenant webhook_secret sites="" domain taken=" "
  old_sites=$(env_get SITES)
  for brand in $BRAND_KEYS; do
    domain=$(site_domain "$old_sites" "$brand")
    while true; do
      domain=$(ask "$(brand_title "$brand") domain (bare domain)" "$domain")
      valid_domain "$domain" && [[ "$taken" != *" $domain "* ]] && break
      warn "Give a different, valid bare domain with no scheme or path."
    done
    taken="$taken$domain "
    sites="${sites:+$sites }$brand=https://$domain"
  done
  env_set SITES "$sites"

  # An address replaced here keeps answering: nginx redirects it to the new one (see old_names).
  local brand previous olds=""
  for brand in $BRAND_KEYS; do
    previous=$(site_domain "$old_sites" "$brand")
    [ -n "$previous" ] && [ "$previous" != "$(site_domain "$sites" "$brand")" ] && olds="$olds $brand=$previous"
  done
  env_set OLD_ADDRESSES "$(printf '%s' "$(env_get OLD_ADDRESSES) $olds" | xargs -n1 | awk '!seen[$0]++' | xargs)"

  # www.<address> goes into nginx and the certificate only where it exists; the app sends it to the address.
  local www_names="" old_www domain had
  old_www=" $(env_get WWW_NAMES) "
  for domain in $taken; do
    [[ "$domain" == www.* ]] && continue
    had=n; [[ "$old_www" == *" www.$domain "* ]] && had=y
    if yes_no "Does $domain also have www.$domain?" "$had"; then www_names="${www_names:+$www_names }www.$domain"; fi
  done
  env_set WWW_NAMES "$www_names"

  port=$(env_or HOST_PORT "$DEFAULT_HOST_PORT")
  while true; do
    port=$(ask "Localhost port for the container" "$port")
    if ! [[ "$port" =~ ^[0-9]+$ ]] || [ "$port" -lt 1 ] || [ "$port" -gt 65535 ]; then
      warn "'$port' is not a valid port number."
    elif port_in_use "$port" && ! port_is_ours "$port"; then
      warn "Port $port is already in use. ./deploy.sh ports shows the listeners."
    else break
    fi
  done
  env_set HOST_PORT "$port"

  step "RegEx settings"
  api_base=$(ask "Public API base URL" "$(env_or PUBLIC_API_BASE_URL "$DEFAULT_API_URL")")
  api_key=$(ask "Public API key" "$(env_get PUBLIC_API_KEY)")
  tenant=$(ask "Public tenant" "$(env_get PUBLIC_TENANT)")
  webhook_secret=$(ask "Webhook signing secret (optional)" "$(env_get REGEX_WEBHOOK_SIGNING_SECRET)")
  [ -n "$api_base" ] && env_set PUBLIC_API_BASE_URL "$api_base"
  [ -n "$api_key" ] && env_set PUBLIC_API_KEY "$api_key"
  [ -n "$tenant" ] && env_set PUBLIC_TENANT "$tenant"
  [ -n "$webhook_secret" ] && env_set REGEX_WEBHOOK_SIGNING_SECRET "$webhook_secret"
  info "Saved answers to .env"

  step "Configuring nginx"
  resolve_tools
  configure_nginx "$sites" "$port"
  deploy_stack
  step "Setting up HTTPS"
  setup_tls "$sites" true
  verify "$port" "$sites"
  step "Done"
  info "From now on, deploy code or .env changes with ./deploy.sh upgrade"
}

cmd_upgrade() {
  command -v docker >/dev/null 2>&1 || die "Docker is not installed. Run ./deploy.sh setup first."
  docker info >/dev/null 2>&1 || die "Docker daemon is not reachable. Try: sudo systemctl start docker"
  [ -f "$ENV_FILE" ] || die "No .env here. Run ./deploy.sh setup first."
  local sites port
  sites=$(env_get SITES)
  valid_sites "$sites" || die "SITES must list $(printf '%s=https://domain ' $BRAND_KEYS)in .env. Run ./deploy.sh setup."
  port=$(env_or HOST_PORT "$DEFAULT_HOST_PORT")
  deploy_stack
  verify "$port" "$sites"
}

cmd_nginx() {
  [ -f "$ENV_FILE" ] || die "No .env here. Run ./deploy.sh setup first."
  local sites port
  sites=$(env_get SITES)
  valid_sites "$sites" || die "SITES must list every brand's address in .env. Run ./deploy.sh setup."
  port=$(env_or HOST_PORT "$DEFAULT_HOST_PORT")
  resolve_tools
  step "Configuring the nginx site"
  configure_nginx "$sites" "$port"
  setup_tls "$sites"
}

cmd_version() {
  step "Installed"
  if command -v docker >/dev/null 2>&1; then
    if docker info >/dev/null 2>&1; then info "Docker daemon reachable"; else info "Docker installed, daemon not reachable"; fi
  else info "Docker not installed"; fi
  resolve_tools
  [ -n "$NGINX_BIN" ] && info "nginx     $($NGINX_BIN -v 2>&1 | sed 's|.*/||')" || info "nginx     not installed"
  [ -n "$CERTBOT_BIN" ] && info "certbot   $($CERTBOT_BIN --version 2>&1)" || info "certbot   not installed"

  step "Configured addresses"
  local sites
  sites=$(env_get SITES)
  if valid_sites "$sites"; then
    for brand in $BRAND_KEYS; do info "$(brand_title "$brand"): $(site_domain "$sites" "$brand")"; done
  else info "SITES not configured; run ./deploy.sh setup"; fi
  [ -n "$(env_get OLD_ADDRESSES)" ] && info "Old addresses redirected: $(env_get OLD_ADDRESSES)"
  info "container port 127.0.0.1:$(env_or HOST_PORT "$DEFAULT_HOST_PORT") -> $APP_PORT"
  [ -n "$(env_get PUBLIC_API_BASE_URL)" ] && info "RegEx API base URL set" || info "RegEx API base URL not set"
  [ -n "$(env_get PUBLIC_API_KEY)" ] && info "RegEx API key set" || info "RegEx API key not set"
  [ -n "$(env_get PUBLIC_TENANT)" ] && info "RegEx tenant set" || info "RegEx tenant not set"
  [ -n "$(env_get REGEX_WEBHOOK_SIGNING_SECRET)" ] && info "Webhook signing secret set" || info "Webhook signing secret not set"

  step "Running"
  if command -v docker >/dev/null 2>&1 && docker info >/dev/null 2>&1; then
    docker ps --filter "name=$CONTAINER_NAME" --format '    {{.Names}}  {{.Status}}  {{.Ports}}' | grep . || info "nothing running — ./deploy.sh upgrade starts it"
  else info "Docker is not reachable"; fi
}

cmd_ports() {
  step "Published by containers"
  if command -v docker >/dev/null 2>&1 && docker info >/dev/null 2>&1; then
    docker ps --format '{{.Names}}|{{.Ports}}|{{.Image}}' 2>/dev/null | while IFS='|' read -r name ports image; do
      [ -n "$name" ] || continue
      info "$(printf '%-26s' "$name") ${ports:-none published}"
      note "$(printf '%-26s' '') $image"
    done
  else info "Docker is not reachable"; fi
  step "Listening on this host"
  local ports port mine
  ports=$(listening_ports)
  if [ -z "$ports" ]; then info "could not read listening sockets (ss or netstat not installed)"
  else while read -r port; do [ -n "$port" ] && info "$port"; done <<<"$ports"; fi
  mine=$(env_or HOST_PORT "$DEFAULT_HOST_PORT")
  step "This deployment"
  if port_in_use "$mine" && ! port_is_ours "$mine"; then
    warn "HOST_PORT=$mine is in use by another process. Change it in .env, then run ./deploy.sh upgrade."
  else info "HOST_PORT=$mine — free, or already used by this deployment"; fi
}

cmd_uninstall() {
  resolve_tools
  local sites path cert brand
  local -a certs=()
  sites=$(env_get SITES)
  path=$(nginx_site_path)
  # One certificate per brand, named after its address.
  for cert in $(for brand in $BRAND_KEYS; do site_domain "$sites" "$brand"; printf ' '; done); do
    [ -d "/etc/letsencrypt/live/$cert" ] && certs+=("$cert")
  done

  step "Uninstall removes"
  info "container   $CONTAINER_NAME, and its image $IMAGE_NAME"
  info "nginx site  $path, its enabled link and backups"
  for cert in "${certs[@]}"; do info "certificate $cert — asked about separately"; done
  note ".env and this folder ($ROOT) are asked about at the end."
  yes_no "Uninstall now?" || { note "Nothing changed."; return 0; }

  step "Removing the nginx site"
  if compgen -G "$path*" >/dev/null || [ -L "/etc/nginx/sites-enabled/$CONTAINER_NAME" ]; then
    run_root rm -f "/etc/nginx/sites-enabled/$CONTAINER_NAME" "$path" "$path".bak-*
    if [ -n "$NGINX_BIN" ] && run_root "$NGINX_BIN" -t; then
      run_root systemctl reload nginx 2>/dev/null || run_root "$NGINX_BIN" -s reload
      info "Removed $path and reloaded nginx"
    else
      warn "Removed $path, but nginx -t fails for another reason; nginx was not reloaded."
    fi
  else
    info "No nginx site to remove."
  fi
  for cert in "${certs[@]}"; do
    if [ -z "$CERTBOT_BIN" ]; then
      note "certbot is not installed to delete the certificate for $cert."
    elif yes_no "Delete the TLS certificate for $cert (and the names on it) too?"; then
      run_root "$CERTBOT_BIN" delete --cert-name "$cert" --non-interactive && info "Deleted the certificate for $cert" ||
        warn "certbot could not delete it. Try: sudo certbot delete --cert-name $cert"
    else
      note "Kept it. With the site gone its renewals may fail: sudo certbot delete --cert-name $cert"
    fi
  done

  step "Removing the container"
  if command -v docker >/dev/null 2>&1 && docker info >/dev/null 2>&1; then
    if docker inspect "$CONTAINER_NAME" >/dev/null 2>&1; then docker rm -f "$CONTAINER_NAME" >/dev/null && info "Removed $CONTAINER_NAME"; else info "No container named $CONTAINER_NAME."; fi
    if docker image inspect "$IMAGE_NAME" >/dev/null 2>&1; then docker rmi "$IMAGE_NAME" >/dev/null && info "Removed the image $IMAGE_NAME"; else info "No image named $IMAGE_NAME."; fi
  else
    info "Docker is not reachable; nothing to remove there."
  fi

  step "Settings and files"
  if [ -f "$ENV_FILE" ] && yes_no "Delete .env too? It holds the RegEx key and the setup answers."; then
    rm -f "$ENV_FILE"; info "Deleted .env"
  fi
  if [ "$ROOT" = / ] || [ "$ROOT" = "$HOME" ]; then
    warn "Not offering to delete $ROOT."
  elif yes_no "Delete the whole folder $ROOT, this script included?"; then
    cd / && rm -rf -- "$ROOT" && info "Deleted $ROOT"
  else
    note "Kept $ROOT. ./deploy.sh setup brings the shop back."
  fi
  step "Done"
}

usage() {
  cat <<'HELP'
Kizazi storefront deployment

  ./deploy.sh setup    First server setup. Prompts for the address and RegEx
                       settings and whether each address has www., writes nginx,
                       builds the container, and offers TLS.
  ./deploy.sh upgrade  Rebuild and restart after code or .env changes. No prompts.
  ./deploy.sh nginx    Reconfigure the nginx site and certificates from .env.
  ./deploy.sh version  Installed tools, the address, and running container.
  ./deploy.sh ports    Published containers and listening host ports.
  ./deploy.sh uninstall  Remove the container, its image and the nginx site
                       (shows the list, then asks once); asks separately before
                       deleting the certificate, .env and this folder.
  ./deploy.sh help     Show this help.
HELP
}

main() {
  local command=${1:-help}
  case "$command" in
    setup) cmd_setup ;;
    upgrade|update) cmd_upgrade ;;
    nginx) cmd_nginx ;;
    version|check) cmd_version ;;
    ports) cmd_ports ;;
    uninstall|remove) cmd_uninstall ;;
    help|-h|--help) usage ;;
    *) usage; die "Unknown command: $command" ;;
  esac
}
main "$@"
