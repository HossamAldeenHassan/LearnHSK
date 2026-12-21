#!/usr/bin/env bash
# بناء APK LearnHSK من غير Gradle: aapt2 -> javac -> d8 -> zipalign -> apksigner
# المحتوى (index.html + data/) بييجي من جذر الريبو نفسه، فالـAPK دايمًا
# على آخر نسخة ويب. التوقيع:
#   - أسرار التوقيع الأربعة موجودة (KEYSTORE_PATH/KEYSTORE_PASSWORD/
#     KEY_ALIAS/KEY_PASSWORD في البيئة) -> توقيع release بمفتاح ثابت.
#   - مش موجودة -> مفتاح debug مؤقت بيتولد في البناء ده بس (توقيع متغير:
#     التثبيت فوق نسخة سابقة قد يُرفض). عمر ما تحط keystore حقيقي في الريبو.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
APP="$ROOT/android"
OUT="${OUT_DIR:-$ROOT/build/apk}"
BT="$(ls -d "$ANDROID_HOME"/build-tools/*/ | sort -V | tail -1)"
ANDROID_JAR="$(ls "$ANDROID_HOME"/platforms/android-*/android.jar | sort -V | tail -1)"
VERSION="$(grep -o 'android:versionName="[^"]*"' "$APP/AndroidManifest.xml" | head -1 | cut -d'"' -f2)"
rm -rf "$OUT"; mkdir -p "$OUT/gen" "$OUT/classes" "$OUT/dex" "$OUT/assets/www/data"

# 1) تجميع محتوى الويب من جذر الريبو
cp "$ROOT/index.html" "$ROOT/icon.svg" "$ROOT/manifest.webmanifest" "$ROOT/ARPHICPL.txt" "$OUT/assets/www/"
cp "$ROOT"/data/*.json "$OUT/assets/www/data/"

# 2) الموارد + الربط
"$BT/aapt2" compile --dir "$APP/res" -o "$OUT/res.zip"
"$BT/aapt2" link -o "$OUT/unsigned.apk" \
  -I "$ANDROID_JAR" \
  --manifest "$APP/AndroidManifest.xml" \
  -A "$OUT/assets" \
  --java "$OUT/gen" \
  "$OUT/res.zip"

# 3) Java + dex
find "$APP/src" "$OUT/gen" -name '*.java' > "$OUT/sources.txt"
javac -encoding UTF-8 -g:none -source 17 -target 17 \
  -cp "$ANDROID_JAR" -d "$OUT/classes" @"$OUT/sources.txt"
"$BT/d8" --release --lib "$ANDROID_JAR" --min-api 26 \
  --output "$OUT/dex" $(find "$OUT/classes" -name '*.class')
(cd "$OUT/dex" && zip -q "$OUT/unsigned.apk" classes.dex)
"$BT/zipalign" -f -p 4 "$OUT/unsigned.apk" "$OUT/aligned.apk"

# 4) التوقيع
if [ -n "${KEYSTORE_PATH:-}" ] && [ -n "${KEYSTORE_PASSWORD:-}" ] && [ -n "${KEY_ALIAS:-}" ] && [ -n "${KEY_PASSWORD:-}" ]; then
  APK="$ROOT/learnhsk-$VERSION.apk"
  "$BT/apksigner" sign --ks "$KEYSTORE_PATH" --ks-pass "pass:$KEYSTORE_PASSWORD" \
    --ks-key-alias "$KEY_ALIAS" --key-pass "pass:$KEY_PASSWORD" \
    --v1-signing-enabled false --v2-signing-enabled true --v3-signing-enabled true \
    --out "$APK" "$OUT/aligned.apk"
  echo "MODE=release"
else
  APK="$ROOT/learnhsk-$VERSION-debug.apk"
  keytool -genkeypair -keystore "$OUT/temp-debug.keystore" -storepass android \
    -alias androiddebugkey -keypass android -keyalg RSA -keysize 2048 \
    -validity 10000 -dname "CN=Android Debug, O=LearnHSK, C=EG" >/dev/null 2>&1
  "$BT/apksigner" sign --ks "$OUT/temp-debug.keystore" --ks-pass pass:android \
    --ks-key-alias androiddebugkey --key-pass pass:android \
    --v1-signing-enabled false --v2-signing-enabled true --v3-signing-enabled true \
    --out "$APK" "$OUT/aligned.apk"
  echo "MODE=debug"
fi
"$BT/apksigner" verify --print-certs "$APK" | head -3
echo "VERSION=$VERSION"
echo "APK=$APK"
ls -lh "$APK"
