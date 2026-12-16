#!/bin/bash
set -euo pipefail
app=$(find "$1/Products/Applications" -maxdepth 1 -name '*.app' -print -quit)
test -n "$app"
status=0
while IFS= read -r file; do
  name="${file#"$app"/}"
  domains=$(plutil -extract NSPrivacyTrackingDomains raw "$file" 2>/dev/null || echo 0)
  tracking=$(plutil -extract NSPrivacyTracking raw "$file" 2>/dev/null || echo missing)
  echo "$name: NSPrivacyTracking $tracking, $domains tracking domains"
  if [ "$domains" != 0 ] && [ "$tracking" != true ]; then
    echo "::error::$name lists $domains tracking domains with NSPrivacyTracking $tracking"
    plutil -p "$file"
    status=1
  fi
  if [ "$name" = PrivacyInfo.xcprivacy ] && [ "$tracking" = true ] && [ "$domains" = 0 ]; then
    echo "::error::The app's own PrivacyInfo.xcprivacy has NSPrivacyTracking true with no tracking domains. Set it to false; the ad SDK's manifest declares its tracking."
    status=1
  fi
done < <(find "$app" -name PrivacyInfo.xcprivacy)
if [ ! -f "$app/PrivacyInfo.xcprivacy" ]; then echo "::warning::The app has no PrivacyInfo.xcprivacy at its root"; fi
exit "$status"
