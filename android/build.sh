#!/bin/sh
# Builds Money.apk from ../app, with no Gradle. Needs a JDK, and from the Android SDK: build-tools 34 (BT) and platform 34's android.jar (JAR).
set -e
cd "$(dirname "$0")"
: "${BT:?set BT to the build-tools folder}" "${JAR:?set JAR to android.jar}"
VER=${VER:-1}; O=build; rm -rf $O; mkdir -p $O/assets $O/cls vendor
# the libraries the page loads from a CDN online are packed into the app
get() { [ -s "vendor/$1" ] || { mkdir -p "$(dirname "vendor/$1")"; curl -fsS -m 120 -o "vendor/$1" "$2"; }; }
get pdf.min.js https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js
get pdf.worker.min.js https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js
get xlsx.full.min.js https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js
get ph-regular/style.css https://unpkg.com/@phosphor-icons/web@2.1.1/src/regular/style.css
get ph-regular/Phosphor.woff2 https://unpkg.com/@phosphor-icons/web@2.1.1/src/regular/Phosphor.woff2
get ph-fill/style.css https://unpkg.com/@phosphor-icons/web@2.1.1/src/fill/style.css
get ph-fill/Phosphor-Fill.woff2 https://unpkg.com/@phosphor-icons/web@2.1.1/src/fill/Phosphor-Fill.woff2
[ -d ../app/fonts ] || { echo "Put General Sans (fontshare.com) woff2 files in app/fonts first"; exit 1; }
cp ../app/core.js ../app/app.js ../app/local.js ../app/style.css $O/assets/; cp -r ../app/fonts vendor $O/assets/
sed -e 's#https://unpkg.com/@phosphor-icons/web@2.1.1/src/regular/#vendor/ph-regular/#' -e 's#https://unpkg.com/@phosphor-icons/web@2.1.1/src/fill/#vendor/ph-fill/#' \
    -e 's#<script src="core.js">#<script src="local.js"></script>\n<script src="core.js">#' ../app/index.html > $O/assets/index.html
grep -q local.js $O/assets/index.html && ! grep -q 'https://' $O/assets/index.html
[ "$1" = assets ] && exit 0
"$BT/aapt2" compile --dir res -o $O/res.zip
"$BT/aapt2" link -o $O/app.apk -I "$JAR" --manifest AndroidManifest.xml -A $O/assets --min-sdk-version 26 --target-sdk-version 34 --version-code "$VER" --version-name "1.$VER" $O/res.zip
javac -nowarn -source 8 -target 8 -cp "$JAR" -d $O/cls $(find src -name '*.java') 2>&1 | grep -v "bootstrap class path\|^1 warning\|system modules" || true
find $O/cls -name '*.class' -print0 | xargs -0 "$BT/d8" --release --lib "$JAR" --min-api 26 --output $O
(cd $O && zip -q -j app.apk classes.dex)
"$BT/zipalign" -f -p 4 $O/app.apk $O/aligned.apk
# updates only install over the app when signed with this same key: keep money.keystore safe, and out of git
[ -f money.keystore ] || keytool -genkeypair -keystore money.keystore -storepass moneyapp -keypass moneyapp -alias money -keyalg RSA -keysize 2048 -validity 20000 -dname "CN=Money" >/dev/null 2>&1
"$BT/apksigner" sign --ks money.keystore --ks-pass pass:moneyapp --ks-key-alias money --out ../Money.apk $O/aligned.apk
"$BT/apksigner" verify --print-certs ../Money.apk | head -1; ls -l ../Money.apk
