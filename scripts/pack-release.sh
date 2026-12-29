#!/bin/sh
# Packs a release from a commit, never from the working folder: a clean copy on the quiet machine is type-checked and
# packed, and the tarball comes home. It publishes nothing and runs no tests.
#
#   scripts/pack-release.sh [commit]      default: main
#   → .release/<name>-<version>.tgz, .release/pack.log and .release/pack.exit (0 when it is good)
set -u
host=${PLUMB_TEST_HOST:-vm-agent}; root=$(cd "$(dirname "$0")/.." && pwd); out="$root/.release"; mkdir -p "$out"
sha=$(git -C "$root" rev-parse "${1:-main}") || exit 2
opts="-o BatchMode=yes"; on="ssh -o RemoteCommand=none -o RequestTTY=no $opts $host"
rm -f "$out/pack.exit" "$out/pack.log"
git -C "$root" bundle create "$out/release.bundle" main >/dev/null 2>&1 || { echo 2 > "$out/pack.exit"; exit 2; }
scp -q $opts "$out/release.bundle" "$host:projects/plumb-release.bundle" || { echo 2 > "$out/pack.exit"; exit 2; }
# (sent to sh by name: the machine's own shell is zsh, which stops at a pattern that matches nothing)
# PACK_REHEARSE=1 does every step but the two that compile
$on "sh -s $sha ${PACK_REHEARSE:-0}" > "$out/pack.log" 2>&1 <<'REMOTE'
set -eu
cd ~/projects
[ -d plumb-release/.git ] || git init -q plumb-release
cd plumb-release
git fetch -q ~/projects/plumb-release.bundle main
git checkout -q -f --detach "$1"
[ -e node_modules ] || ln -s ~/projects/plumb-ci/node_modules node_modules
rm -f ./*.tgz
git log --oneline -1; ls node_modules/.bin/tsc
if [ "$2" = 1 ]; then echo rehearsed > rehearsal.tgz; else npm run typecheck; npm pack; fi
ls -la ./*.tgz
REMOTE
code=$?
[ $code = 0 ] && { scp -q $opts "$host:projects/plumb-release/*.tgz" "$out/" || code=3; }
echo $code > "$out/pack.exit"; tail -5 "$out/pack.log"; exit $code
