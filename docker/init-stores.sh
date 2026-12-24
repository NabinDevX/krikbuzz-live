#!/bin/sh
# Run from the repository root to initialize production-only store credentials.
set -eu
case "${1:-}" in
  production) project=krikbuzz-production ;;
  *) echo 'Usage: sh docker/init-stores.sh production' >&2; exit 1 ;;
esac
umask 077
dir=".secrets/$project"
mkdir -p "$dir"
chmod 700 .secrets "$dir"

# Compose mounts individual files read-only into containers running as different
# users. The parent directory on the host is accessible only to its owner.
create_secret() {
  file="$dir/$1"
  if [ -e "$file" ]; then
    [ -f "$file" ] && [ -s "$file" ] && [ ! -L "$file" ] || {
      echo "Invalid secret file: $file" >&2
      exit 1
    }
    chmod 444 "$file"
    return
  fi
  value=$(openssl rand -hex 32)
  tmp=$(mktemp "$dir/.new.XXXXXX")
  trap 'rm -f "$tmp"' EXIT
  printf '%s%s\n' "$2" "$value" > "$tmp"
  chmod 444 "$tmp"
  ln "$tmp" "$file"
  rm -f "$tmp"
  trap - EXIT
}

create_secret postgres ''
create_secret redis.conf 'requirepass '
