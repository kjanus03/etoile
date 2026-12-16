#!/bin/sh
# Publishes the site: sources to main, the built page to gh-pages. Needs a logged-in gh.
# Usage: tools/publish.sh "what changed"
set -eu
cd "$(dirname "$0")/.."; MSG=${1:?describe the change}; URL=https://github.com/kjanus03/etoile.git
npm test && npm run build
push() { git -c credential.helper= -c credential.helper='!gh auth git-credential' push "$@"; }
case "$(git config user.email)" in *@users.noreply.github.com) ;; *) echo "set a no-reply address first"; exit 1;; esac
git add -A; git diff --cached --quiet || git commit -qm "$MSG

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
push "$URL" main

# gh-pages is always a single commit, without old builds
NAME=$(git config user.name); MAIL=$(git config user.email)
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT; cp -r dist/. "$T"; touch "$T/.nojekyll"; cd "$T"
git init -qb gh-pages; git config user.name "$NAME"; git config user.email "$MAIL"
git add -A; git commit -qm "$MSG"; push --force "$URL" gh-pages
