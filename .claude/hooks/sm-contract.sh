#!/bin/sh
# Claude Code PostToolUse hook on Read (see .claude/settings.json): when the file just read holds a state machine, the
# state oracle (sm) answers with its contract (the table, its promises, the links it is part of) as context, so the edit
# that follows knows what the machine may do. A file with no machine is silence. sm is found as sm-check.sh finds it.
root="${CLAUDE_PROJECT_DIR:-$PWD}"
common=$(git -C "$root" rev-parse --path-format=absolute --git-common-dir 2>/dev/null)
for sm in "$common/../../sm" "$root/../sm"; do
  if [ -f "$sm/src/bin.mjs" ]; then exec node "$sm/src/bin.mjs" contract --hook --root "$root"; fi
done
exit 0
