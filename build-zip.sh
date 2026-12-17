#!/bin/sh
# ZIP for the TER / the Extension Manager: redaktionshelfer_<version>.zip in the folder above
set -e
cd "$(dirname "$0")"
version=$(sed -n "s/.*'version' => '\([0-9.]*\)'.*/\1/p" ext_emconf.php)
out="$(cd .. && pwd)/redaktionshelfer_$version.zip"; rm -f "$out"
zip -qr -9 "$out" . -x '.svn/*' '.idea/*' 'build-zip.sh' '*.zip'
ls -l "$out"
