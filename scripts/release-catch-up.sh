#!/usr/bin/env bash
# Run by release.yml between the release gate and semantic-release.
#
# semantic-release publishes nothing, with a green run, when main has moved past
# the checkout. A newer commit normally has a release run of its own that picks
# the version up, but the roadmap export from the Agentic OS is a [skip ci]
# commit without one, so a release would be lost whenever an export lands while
# the tests run. ROADMAP.md is not part of the npm package: when it is all that
# changed since the tested commit, move on to the newest commit and release.
set -euo pipefail

git fetch --quiet origin main
if [ "$(git rev-parse HEAD)" = "$(git rev-parse FETCH_HEAD)" ]; then
  echo "main is still at the tested commit"
  exit 0
fi
if ! git merge-base --is-ancestor HEAD FETCH_HEAD; then
  echo "::error::main no longer contains the tested commit"
  exit 1
fi
# Every path any newer commit touched, not only the net difference.
changed="$(git log --format= --name-only --no-renames -m HEAD..FETCH_HEAD | sort -u | sed '/^$/d')"
if [ "$changed" = "ROADMAP.md" ]; then
  git merge --quiet --ff-only FETCH_HEAD
  echo "main moved on by ROADMAP.md only: releasing from $(git rev-parse --short HEAD)"
else
  echo "::notice::main moved on to $(git rev-parse --short FETCH_HEAD): its own release run publishes this version"
fi
