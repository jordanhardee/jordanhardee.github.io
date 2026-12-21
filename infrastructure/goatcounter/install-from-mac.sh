#!/bin/bash
# Install or update GoatCounter on the VPS, run from the Mac:
#   bash <(curl -fsSL https://raw.githubusercontent.com/jordanhardee/jordanhardee.github.io/master/infrastructure/goatcounter/install-from-mac.sh)
# Downloads the official prebuilt GoatCounter release on the Mac, checks its
# SHA-256, copies it to the VPS with the setup files and runs setup-vps.sh.
# Nothing is built on the VPS.
set -euo pipefail
VPS=${VPS:-root@100.96.43.17}
VERSION=v2.7.0
RAW=https://raw.githubusercontent.com/jordanhardee/jordanhardee.github.io/master/infrastructure/goatcounter
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

echo "Checking the VPS..."
case $(ssh "$VPS" uname -m) in
  x86_64) arch=amd64; sum=98d221cb9c8ef2bf76d8daa9cca647839f8d8b0bb5bc7400ff9337c5da834511 ;;
  aarch64) arch=arm64; sum=ff5b2670b858bbe48802dfdc74130b6dcde2de9f5c1229b838eb9132769307dd ;;
  *) echo "Unexpected VPS processor type. Stopping."; exit 1 ;;
esac

echo "Downloading GoatCounter $VERSION ($arch) from GitHub..."
curl -fsSL -o "$tmp/goatcounter.gz" "https://github.com/arp242/goatcounter/releases/download/$VERSION/goatcounter-$VERSION-linux-$arch.gz"
echo "$sum  $tmp/goatcounter.gz" | shasum -a 256 -c - >/dev/null || { echo "The download's checksum is wrong. Stopping."; exit 1; }
gunzip "$tmp/goatcounter.gz"
for f in setup-vps.sh goatcounter-helper.py caddy_edit.py; do
  curl -fsSL -o "$tmp/$f" "$RAW/$f"
done

echo "Copying to the VPS..."
ssh "$VPS" 'rm -rf /root/goatcounter-install && install -d -m 700 /root/goatcounter-install'
scp -q "$tmp/goatcounter" "$tmp/setup-vps.sh" "$tmp/goatcounter-helper.py" "$tmp/caddy_edit.py" "$VPS:/root/goatcounter-install/"

echo "Setting up the VPS..."
ssh "$VPS" 'bash /root/goatcounter-install/setup-vps.sh'
