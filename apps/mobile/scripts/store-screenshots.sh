#!/usr/bin/env bash
# Takes the store-listing screenshots of a release APK on an Android emulator.
# Run by .github/workflows/mobile-screenshots.yml inside
# reactivecircus/android-emulator-runner, which has already booted the device.
#
#   API_URL=https://api.naas-zarify.shop [PRODUCT_ID=<uuid>] store-screenshots.sh <apk> <out-dir>
#
# Guest screens only, opened by deep link (scheme `zarify`, app.config.js): the
# Home tab asks for the buyer's orders and sends a guest to sign in, so it is
# not shot. The content is the production catalog, in Russian: PRODUCT_ID and
# its category, or the newest product with a photo when it is unset or gone.
set -euo pipefail

APK="$1"
OUT="$2"
PKG=com.zarify.shop
API_URL="${API_URL:?set API_URL to the production API}"
# Fonts, API answers and product photos over the runner's network.
SETTLE_SECONDS=15
mkdir -p "$OUT"

boot_completed() { [ "$(adb shell getprop sys.boot_completed | tr -d '\r')" = "1" ]; }

# The app speaks the device language: switch the emulator to Russian.
if [ "$(adb shell getprop persist.sys.locale | tr -d '\r')" != "ru-RU" ]; then
  adb root
  adb wait-for-device
  adb shell setprop persist.sys.locale ru-RU
  adb shell setprop ctl.restart zygote
  sleep 10
  adb wait-for-device
  until boot_completed; do sleep 2; done
  sleep 10
fi
echo "device locale: $(adb shell getprop persist.sys.locale | tr -d '\r')"

# A tidy status bar (SystemUI demo mode): 12:00, full battery and signal.
adb shell settings put global sysui_demo_allowed 1
demo() { adb shell am broadcast -a com.android.systemui.demo -e command "$@" > /dev/null; }
demo enter
demo clock -e hhmm 1200
demo battery -e level 100 -e plugged false
# `fully` drops the "!" the emulator's unvalidated network would show.
demo network -e fully true
demo network -e wifi show -e level 4
demo network -e mobile hide
demo notifications -e visible false

# -g grants the runtime permissions up front: no notification prompt on top.
adb install -r -g "$APK"

# The listing's product, else the newest one with a photo (one with volume
# tiers when there is one); only the detail carries the category id.
product_id="${PRODUCT_ID:-}"
if [ -z "$product_id" ] || ! curl -fsS -o /dev/null "$API_URL/products/$product_id"; then
  products=$(curl -fsS -H 'Accept-Language: ru' "$API_URL/products?pageSize=50&sortBy=createdAt&sortOrder=desc")
  product_id=$(jq -r '([.data[] | select(.thumbnailUrl != null and (.priceTiers | length) > 1)]
    + [.data[] | select(.thumbnailUrl != null)] + .data)[0].id' <<< "$products")
fi
category_id=$(curl -fsS -H 'Accept-Language: ru' "$API_URL/products/$product_id" | jq -r '.categoryId')
echo "product $product_id, category $category_id"

# Every screen from a cold start, so no screen depends on the one before.
open_screen() { # [deep link]
  adb shell am force-stop "$PKG"
  if [ -n "${1:-}" ]; then
    # Single quotes for the device shell: the link may carry ? and &.
    adb shell "am start -W -a android.intent.action.VIEW -d '$1' $PKG" > /dev/null
  else
    adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 > /dev/null
  fi
  sleep "$SETTLE_SECONDS"
}
capture() { adb exec-out screencap -p > "$OUT/$1.png"; }

open_screen "zarify://catalog"
capture 1-catalog
open_screen "zarify://catalog/list?categoryId=$category_id"
capture 2-category
open_screen "zarify://product/$product_id"
capture 3-product
# The same product further down: description and wholesale terms.
adb shell input swipe 540 1900 540 800 600
sleep 3
capture 4-product-details
open_screen
capture 5-sign-in

ls -l "$OUT"
