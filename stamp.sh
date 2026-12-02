#!/bin/sh
# Run before every deploy: stamps index.html with a fingerprint of app.js + styles.css,
# so browsers fetch the new files instead of week-old cached copies.
cd "$(dirname "$0")" || exit 1
v=$(cat app.js styles.css | sha256sum | cut -c1-10)
sed -i -E "s/(app\.js|styles\.css)\?v=[A-Za-z0-9]+/\1?v=$v/g" index.html
grep -o '[a-z]*\.[a-z]*?v=[A-Za-z0-9]*' index.html
