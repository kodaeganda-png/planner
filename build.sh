#!/bin/sh
set -e
cd "$(dirname "$0")"
npx esbuild src/fb.js --bundle --format=esm --minify --target=es2020 --outfile=docs/app.js
npx esbuild src/sw.js --bundle --format=iife --minify --target=es2020 --outfile=docs/sw.js
