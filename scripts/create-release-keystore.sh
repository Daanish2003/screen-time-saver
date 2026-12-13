#!/usr/bin/env bash
# Generate the release signing keystore and apps/native/keystore.properties.
#
# THE OWNER RUNS THIS, ONCE, on their own machine. Nobody else (and no agent/CI) should create the real
# keystore. The keystore is written OUTSIDE the repo (default ~/.config/screen-time-saver/) and
# keystore.properties is gitignored. Never commit either.
#
# BACK UP THE KEYSTORE AND ITS PASSWORD (password manager + offline copy). If you lose it you cannot
# update an installed release APK: Android refuses an update signed with a different key, and you would
# have to uninstall (losing local data).
#
# Passwords are generated randomly and written only to keystore.properties (mode 600); they are never
# printed. Read them from that file when you back them up.
#
# Usage: scripts/create-release-keystore.sh [keystore-dir]
#   STS_KEYSTORE_DIR / first arg overrides the directory. Refuses to overwrite an existing keystore.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DIR="${1:-${STS_KEYSTORE_DIR:-$HOME/.config/screen-time-saver}}"
KEYSTORE="$DIR/release.jks"
PROPS="$ROOT/apps/native/keystore.properties"
ALIAS="screen-time-saver"

case "$DIR" in "$ROOT"/*) echo "Refusing: keystore dir must be outside the repo ($ROOT)." >&2; exit 1 ;; esac
command -v keytool >/dev/null || { echo "keytool not found (install a JDK 17)." >&2; exit 1; }
[ -e "$KEYSTORE" ] && { echo "Refusing to overwrite existing $KEYSTORE" >&2; exit 1; }
[ -e "$PROPS" ] && { echo "Refusing to overwrite existing $PROPS" >&2; exit 1; }

umask 077
mkdir -p "$DIR"
PASS="$(head -c 32 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 24)"

keytool -genkeypair -v -keystore "$KEYSTORE" -storetype PKCS12 -alias "$ALIAS" \
  -keyalg RSA -keysize 4096 -validity 36500 \
  -storepass "$PASS" -keypass "$PASS" \
  -dname "CN=screen-time-saver, O=screen-time-saver" >/dev/null 2>&1

cat >"$PROPS" <<EOF
storeFile=$KEYSTORE
storePassword=$PASS
keyAlias=$ALIAS
keyPassword=$PASS
EOF
chmod 600 "$PROPS" "$KEYSTORE"

echo "Created keystore:   $KEYSTORE"
echo "Wrote properties:   $PROPS (gitignored, contains the passwords)"
echo
echo "NEXT: back up BOTH files now (password manager / offline). Do not commit them."
echo "Build a signed phone APK (arm64):"
echo "  cd apps/native && bunx expo prebuild --platform android && cd android && ./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a"
