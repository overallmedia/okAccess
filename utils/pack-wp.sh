#!/usr/bin/env bash
# Builds dist/okaccess-wp.zip: the WordPress plugin with the current okaccess.js inside.
set -euo pipefail
cd "$(dirname "$0")/.."
rm -rf temp/okaccess dist/okaccess-wp.zip
mkdir -p temp/okaccess dist
cp wordpress/okaccess/okaccess.php okaccess.js temp/okaccess/
(cd temp && zip -q -r ../dist/okaccess-wp.zip okaccess)
echo "dist/okaccess-wp.zip ($(wc -c < dist/okaccess-wp.zip | tr -d ' ') bytes)"
