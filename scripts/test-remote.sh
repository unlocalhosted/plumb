#!/bin/sh
# The full suite on the quiet machine, in one command (docs/briefs/test-system.md, layer 5).
#
#   scripts/test-remote.sh                 this branch's last commit, every file
#   scripts/test-remote.sh browser         arguments go to scripts/test.mjs on the other side
#   PLUMB_TEST_HOST=other scripts/test-remote.sh
#   PLUMB_TEST_LANE=name scripts/test-remote.sh    a folder of its own (default: the branch's name)
#   PLUMB_SM_TRACE=1 scripts/test-remote.sh …   also send sm (../sm, its last commit), record every step the overlay's
#                                               machines take, and bring the runs back to .test-logs-remote/sm-runs/
#                                               for `npm run sm -- conform .test-logs-remote/sm-runs/runs.jsonl`; a
#                                               recorded run of every browser file becomes the test map (.test-map/)
#   scripts/test-remote.sh --changed main  only the files the commits since main can reach, chosen here (by area,
#                                          then by the test map) from the commits alone, since only commits are sent
#
# Each branch runs in its own folder on the box (projects/ci/<lane>/plumb): two sessions sharing one folder replaced
# each other's checkout in the middle of a run (2026-11-13).
#
# Sends the commit with its history (some tests read git), installs when the lockfile changed, builds, runs, and
# brings the log and the per-file logs back to .test-logs-remote/. Uncommitted changes are not sent.
set -eu
host=${PLUMB_TEST_HOST:-vm-agent}
# the checkout's folder is named plumb: a test reads the project's folder name in a message
branch=$(git rev-parse --abbrev-ref HEAD)
lane=$(printf '%s' "${PLUMB_TEST_LANE:-$branch}" | tr -c 'A-Za-z0-9._-' '-')
dir=projects/ci/$lane/plumb
ssh_="ssh -o RemoteCommand=none -o RequestTTY=no -o BatchMode=yes $host"
root=$(git rev-parse --show-toplevel)
sha=$(git rev-parse HEAD)
[ -z "$(git status --porcelain --untracked-files=no)" ] || echo "Note: uncommitted changes are not sent; running $sha."

# --changed: choose the files here, where the test map is, and send their names; the budget options go along
if printf '%s\n' "$@" | grep -qx -- '--changed'; then
  picked=$(node "$root/scripts/test.mjs" "$@" --committed --files) || exit $?
  printf '%s\n' "$picked" | grep -v -e '^e2e/' -e '^# all$' || true
  opts=""; take=""
  for a in "$@"; do
    if [ -n "$take" ]; then [ "$take" = keep ] && opts="$opts $a"; take=""; continue; fi
    case "$a" in --changed) take=drop ;; --cores|--memory|--timeout) opts="$opts $a"; take=keep ;; --serial) opts="$opts $a" ;; esac
  done
  if printf '%s\n' "$picked" | grep -qx '# all'; then
    # shellcheck disable=SC2086
    set -- $opts
  else
    files=$(printf '%s\n' "$picked" | grep '^e2e/' | sort -u | tr '\n' ' ')
    [ -n "$files" ] || { echo "No test can see this change: nothing runs on $host."; exit 0; }
    echo "Sending $(printf '%s\n' $files | wc -l | tr -d ' ') files to $host."
    # shellcheck disable=SC2086
    set -- $opts $files
  fi
fi

bundle=$(mktemp -t plumb-bundle.XXXXXX)
trap 'rm -f "$bundle"' EXIT
git bundle create "$bundle" "refs/heads/$branch" refs/remotes/origin/main >/dev/null 2>&1
$ssh_ "mkdir -p projects/ci/$lane"
scp -q -o BatchMode=yes "$bundle" "$host:projects/ci/$lane/plumb.bundle"
trace=${PLUMB_SM_TRACE:-}
if [ -n "$trace" ]; then
  sm=$(cd "$root/../sm" && pwd)
  smbundle=$(mktemp -t sm-bundle.XXXXXX)
  git -C "$sm" bundle create "$smbundle" HEAD >/dev/null 2>&1
  scp -q -o BatchMode=yes "$smbundle" "$host:projects/ci/$lane/sm.bundle"
  rm -f "$smbundle"
fi

# The remote side is a script file, never an inline command: an inline `pkill -f` matches its own shell.
$ssh_ "cat > projects/ci/$lane/run.sh" <<'REMOTE'
#!/bin/sh
set -eu
branch=$1; sha=$2; lane=$3; trace=$4; shift 4
mkdir -p ~/projects/ci/$lane
cd ~/projects/ci/$lane
if [ "$trace" = 1 ]; then
  # sm beside plumb, where plumber looks for it (hosts/client.ts); installed when its lockfile changed
  [ -d sm/.git ] || git clone -q sm.bundle sm
  smlock=$(sha1sum sm/package-lock.json 2>/dev/null || true)
  git -C sm fetch -q ../sm.bundle HEAD && git -C sm reset -q --hard FETCH_HEAD
  [ -d sm/node_modules ] && [ "$smlock" = "$(sha1sum sm/package-lock.json)" ] || (cd sm && npm ci > ../sm-ci.log 2>&1)
fi
[ -d plumb/.git ] || git clone -q plumb.bundle plumb 2>/dev/null || { git init -q plumb; }
cd plumb
if [ -f test.pid ] && kill -0 "$(cat test.pid)" 2>/dev/null; then echo "A run is already going here (pid $(cat test.pid)). Stop it first."; exit 3; fi
before=$(sha1sum package-lock.json 2>/dev/null || true)
git fetch -q ../plumb.bundle "+refs/heads/$branch:refs/remotes/bundle/$branch"
# this checkout is only ever a copy of a commit: whatever an install left changed in it is dropped
git reset -q --hard
git checkout -q --detach "$sha"
[ -d node_modules ] && [ "$before" = "$(sha1sum package-lock.json)" ] || npm ci > ci.log 2>&1
npm run build > build.log 2>&1
# the two folders with dependencies of their own, as CI installs them; without them their tests cannot start
[ ! -f site/package.json ] || [ -d site/node_modules ] || npm ci --prefix site > site-ci.log 2>&1 || true
[ ! -f overlay/showcase/package.json ] || [ -d overlay/showcase/node_modules ] || npm ci --prefix overlay/showcase > showcase-ci.log 2>&1 || true
rm -rf test.log test.exit mem.log sm-runs
if [ "$trace" = 1 ]; then export PLUMBER_SM_TRACE="$PWD/sm-runs"; else unset PLUMBER_SM_TRACE; fi
nohup sh -c 'while [ ! -f test.exit ]; do echo "$(date +%s) used_mb=$(free -m | awk "/Mem:/{print \$3}") chrome=$(pgrep -c -f chrom) load=$(cut -d" " -f1 /proc/loadavg)" >> mem.log; sleep 20; done' > /dev/null 2>&1 &
nohup sh -c 'node scripts/test.mjs "$@" > test.log 2>&1; echo $? > test.exit' sh "$@" > /dev/null 2>&1 &
echo $! > test.pid
REMOTE
$ssh_ "sh projects/ci/$lane/run.sh '$branch' '$sha' '$lane' '${trace:+1}' $*"

echo "Running $sha on $host…"
# The run is detached over there: a dropped connection here loses nothing. Every step that talks to the box is tried
# again, and a result that could not be fetched is a failure of this script, never a pass.
ssh_="$ssh_ -o ConnectTimeout=20"
until $ssh_ "test -f $dir/test.exit" 2>/dev/null; do sleep 30; done
code=""
for try in 1 2 3 4 5 6; do code=$($ssh_ "cat $dir/test.exit" 2>/dev/null) && [ -n "$code" ] && break; sleep 10; done
[ -n "$code" ] || { echo "The run finished on $host but its result could not be fetched. Read it there: $dir/test.log"; exit 2; }
rm -rf "$root/.test-logs-remote"; mkdir -p "$root/.test-logs-remote"
fetched=""
for try in 1 2 3 4 5 6; do scp -q -r -o BatchMode=yes -o ConnectTimeout=20 "$host:$dir/test.log" "$host:$dir/mem.log" "$host:$dir/.test-logs" "$root/.test-logs-remote/" 2>/dev/null && fetched=1 && break; sleep 10; done
[ -n "$fetched" ] || { echo "The run exited $code on $host but its logs could not be fetched. Read them there: $dir/test.log"; exit 2; }
[ -z "$trace" ] || scp -q -r -o BatchMode=yes -o ConnectTimeout=20 "$host:$dir/sm-runs" "$root/.test-logs-remote/" 2>/dev/null || echo "No steps were recorded (sm-runs is missing on $host)."
# a recorded run of every browser file (no file names, the browser tier in it) is the new test map (sm spec 19.2)
if [ -n "$trace" ] && [ -f "$root/.test-logs-remote/sm-runs/loads.jsonl" ]; then
  whole=1; tiers=""; take=""
  for a in "$@"; do
    if [ -n "$take" ]; then take=""; continue; fi
    case "$a" in --cores|--memory|--timeout) take=1 ;; --*) ;; cli|browser|host|alone) tiers="$tiers $a" ;; *) whole="" ;; esac
  done
  case " $tiers " in *" browser "*|"  ") ;; *) whole="" ;; esac
  if [ -n "$whole" ]; then
    rm -rf "$root/.test-map" && mkdir -p "$root/.test-map"
    cp "$root/.test-logs-remote/sm-runs/runs.jsonl" "$root/.test-logs-remote/sm-runs/loads.jsonl" "$root/.test-map/"
    printf '{"commit":"%s","date":"%s","words":"%s"}\n' "$(git rev-parse --short "$sha")" "$(date +%Y-%m-%d)" "$*" > "$root/.test-map/meta.json"
    echo "The test map is now this run's (.test-map/)."
  fi
fi
sed -n '/ runs in /,$p' "$root/.test-logs-remote/test.log"
echo "Peak memory: $(sed -E 's/.*used_mb=([0-9]+).*/\1/' "$root/.test-logs-remote/mem.log" | sort -n | tail -1) MB. Logs: .test-logs-remote/"
exit "$code"
