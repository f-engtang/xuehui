#!/usr/bin/env bash
# 学汇 Android APK 构建脚本
# 不依赖 Gradle / Android Studio：只使用 Android SDK build-tools（aapt2、d8、zipalign、apksigner）+ JDK。
# 产物：release/android/XueHui-Android-<version>.apk
#
# 可用环境变量：
#   ANDROID_SDK_ROOT / ANDROID_HOME   Android SDK 路径（需包含 build-tools 与 platforms）
#   ANDROID_BUILD_TOOLS               指定 build-tools 版本（默认 34.0.0，其次最新）
#   XUEHUI_JDK                        指定 JDK 路径（需包含 bin/javac）
#   XUEHUI_VERSION                    覆盖版本号（默认取 package.json）
#   XUEHUI_KEYSTORE_PASS / XUEHUI_KEY_ALIAS  签名密钥口令与别名（默认 xuehui2026 / xuehui）
#   SKIP_WEB=1                        跳过 npm run build:web（复用已有 dist）

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

log() { printf '\033[36m[build:android]\033[0m %s\n' "$*"; }
fail() { printf '\033[31m[build:android] 错误：%s\033[0m\n' "$*" >&2; exit 1; }

PYTHON_BIN="${PYTHON_BIN:-$(command -v python || command -v python3 || true)}"
[ -n "$PYTHON_BIN" ] || fail "未找到 python，构建脚本需要它合并 classes.dex"

# ---------------------------------------------------------------- 版本号
VERSION="${XUEHUI_VERSION:-$(node -p "require('./package.json').version")}"
IFS='.' read -r V_MAJOR V_MINOR V_PATCH <<< "$VERSION"
V_MAJOR="${V_MAJOR//[!0-9]/}"; V_MINOR="${V_MINOR//[!0-9]/}"; V_PATCH="${V_PATCH//[!0-9]/}"
V_MAJOR=${V_MAJOR:-1}; V_MINOR=${V_MINOR:-0}; V_PATCH=${V_PATCH:-0}
VERSION_CODE=$(( V_MAJOR * 10000 + V_MINOR * 100 + V_PATCH ))
log "版本 v$VERSION（versionCode $VERSION_CODE）"

# ---------------------------------------------------------------- 工具链定位
find_sdk() {
  local c
  for c in "${ANDROID_SDK_ROOT:-}" "${ANDROID_HOME:-}" \
           "/d/dsh，purge tool/android-sdk" \
           "$HOME/AppData/Local/Android/Sdk" "/c/Android/Sdk" "$HOME/Android/Sdk"; do
    if [ -n "$c" ] && [ -d "$c/build-tools" ] && [ -d "$c/platforms" ]; then
      printf '%s\n' "$c"; return 0
    fi
  done
  return 1
}
SDK="$(find_sdk || true)"
[ -n "$SDK" ] || fail "未找到 Android SDK（需要 build-tools 与 platforms），请设置 ANDROID_SDK_ROOT"

# Windows 下 aapt2 / zipalign 等原生工具按 ANSI 代码页解析命令行参数，SDK 路径含中文时会找不到文件。
# 遇到非 ASCII 路径时，在 .tmp 下建一个 ASCII 目录联接（junction）再使用。
if printf '%s' "$SDK" | LC_ALL=C grep -q '[^ -~]'; then
  SDK_LINK="$ROOT/.tmp/android-sdk"
  "$PYTHON_BIN" - "$SDK_LINK" "$SDK" <<'PY' || true
import os
import subprocess
import sys

link = os.path.abspath(sys.argv[1])
target = os.path.abspath(sys.argv[2])
if not os.path.exists(link):
    os.makedirs(os.path.dirname(link), exist_ok=True)
    subprocess.run(["cmd", "/c", "mklink", "/J", link, target], capture_output=True)
if not os.path.isdir(link):
    sys.exit(1)
PY
  if [ -d "$SDK_LINK" ]; then
    log "SDK 路径含非 ASCII 字符，改用目录联接：$SDK_LINK"
    SDK="$SDK_LINK"
  fi
fi
log "Android SDK：$SDK"

if [ -n "${ANDROID_BUILD_TOOLS:-}" ] && [ -d "$SDK/build-tools/$ANDROID_BUILD_TOOLS" ]; then
  BT="$SDK/build-tools/$ANDROID_BUILD_TOOLS"
else
  # 取已安装的最高版本（build-tools 34 的 d8 8.2 在部分 JDK 21 字节码上会内部报错，35 已修复）
  BT="$(ls -d "$SDK"/build-tools/*/ 2>/dev/null | sort -V | tail -1)"
  BT="${BT%/}"
fi
[ -d "$BT" ] || fail "未找到 build-tools"

PLATFORM_JAR=""
for p in "$SDK/platforms/android-34/android.jar" "$SDK/platforms/android-35/android.jar" "$SDK"/platforms/android-*/android.jar; do
  if [ -f "$p" ]; then PLATFORM_JAR="$p"; break; fi
done
[ -n "$PLATFORM_JAR" ] || fail "未找到 platforms/android-*/android.jar（请安装 Android 平台）"

find_jdk() {
  local c
  for c in "${XUEHUI_JDK:-}" \
           "/d/dsh，purge tool/jdk/jdk-21.0.13.1+2" \
           "${JAVA_HOME:-}" \
           "/d/code(rea)/jdk-27+35" \
           "/d/python/PyCharm Community Edition 2023.2.1/jbr"; do
    if [ -n "$c" ] && { [ -f "$c/bin/javac.exe" ] || [ -x "$c/bin/javac" ]; }; then
      printf '%s\n' "$c"; return 0
    fi
  done
  if command -v javac >/dev/null 2>&1; then
    dirname "$(dirname "$(command -v javac)")"; return 0
  fi
  return 1
}
JDK="$(find_jdk || true)"
[ -n "$JDK" ] || fail "未找到 JDK（需要 javac），请设置 XUEHUI_JDK 或 JAVA_HOME"
log "JDK：$JDK"

EXE=""; [ -f "$BT/aapt2.exe" ] && EXE=".exe"
JAVA="$JDK/bin/java$EXE"; JAVAC="$JDK/bin/javac$EXE"; KEYTOOL="$JDK/bin/keytool$EXE"
[ -f "$JAVA" ] || fail "未找到 $JAVA"

# ---------------------------------------------------------------- 1. 前端产物
if [ "${SKIP_WEB:-0}" != "1" ]; then
  log "构建前端（npm run build:web）"
  npm run build:web
fi
[ -f "$ROOT/dist/index.html" ] || fail "未找到 dist/index.html，请先执行 npm run build:web"
[ -f "$ROOT/dist/update-config.json" ] || log "提示：dist 中缺少 update-config.json，应用将使用内置默认更新源"

# ---------------------------------------------------------------- 2. 准备构建目录
BUILD="${XUEHUI_ANDROID_BUILD_DIR:-$ROOT/.tmp/android-build}"
rm -rf "$BUILD"
mkdir -p "$BUILD/assets/www" "$BUILD/gen" "$BUILD/classes" "$BUILD/dex"
cp -r "$ROOT/dist/." "$BUILD/assets/www/"

# ---------------------------------------------------------------- 3. 注入版本号的 Manifest
sed -e "s/android:versionCode=\"[0-9]*\"/android:versionCode=\"$VERSION_CODE\"/" \
    -e "s/android:versionName=\"[^\"]*\"/android:versionName=\"$VERSION\"/" \
    "$ROOT/android/AndroidManifest.xml" > "$BUILD/AndroidManifest.xml"

# ---------------------------------------------------------------- 4. 编译资源
log "aapt2 compile（资源）"
"$BT/aapt2$EXE" compile --dir "$ROOT/android/res" -o "$BUILD/res.zip"

# ---------------------------------------------------------------- 5. 链接资源并打包 assets
log "aapt2 link（资源 + assets/www）"
"$BT/aapt2$EXE" link \
  -o "$BUILD/base.apk" \
  -I "$PLATFORM_JAR" \
  --manifest "$BUILD/AndroidManifest.xml" \
  -R "$BUILD/res.zip" \
  -A "$BUILD/assets" \
  --java "$BUILD/gen" \
  --min-sdk-version 24 \
  --target-sdk-version 34 \
  --auto-add-overlay \
  -0 mp4 -0 jpg -0 jpeg -0 png -0 webp -0 woff2

# ---------------------------------------------------------------- 6. 编译 Java
log "javac（Java 源码）"
SOURCES=()
while IFS= read -r -d '' f; do SOURCES+=("$f"); done < <(find "$ROOT/android/java" "$BUILD/gen" -name "*.java" -print0)
"$JAVAC" -encoding UTF-8 -source 8 -target 8 -Xlint:-options \
  -bootclasspath "$PLATFORM_JAR" \
  -d "$BUILD/classes" \
  "${SOURCES[@]}"

# ---------------------------------------------------------------- 7. dex
log "d8（生成 classes.dex）"
CLASS_FILES=()
while IFS= read -r -d '' f; do CLASS_FILES+=("$f"); done < <(cd "$BUILD/classes" && find . -name "*.class" -print0)
( cd "$BUILD/classes" && "$JAVA" -cp "$BT/lib/d8.jar" com.android.tools.r8.D8 \
    --release --min-api 24 --lib "$PLATFORM_JAR" --output "$BUILD/dex" "${CLASS_FILES[@]}" )

# ---------------------------------------------------------------- 8. 合并 classes.dex
log "合并 classes.dex"
"$PYTHON_BIN" - "$BUILD/base.apk" "$BUILD/dex/classes.dex" "$BUILD/unsigned.apk" <<'PY'
import sys
import zipfile

base, dex, out = sys.argv[1:4]
with zipfile.ZipFile(base) as zin, zipfile.ZipFile(out, 'w') as zout:
    for item in zin.infolist():
        zout.writestr(item, zin.read(item.filename))
    zout.write(dex, 'classes.dex', compress_type=zipfile.ZIP_DEFLATED)
PY

# ---------------------------------------------------------------- 9. 对齐
log "zipalign"
"$BT/zipalign$EXE" -f -p 4 "$BUILD/unsigned.apk" "$BUILD/aligned.apk"

# ---------------------------------------------------------------- 10. 签名密钥
KEYSTORE="$ROOT/android/keystore/xuehui-release.jks"
KS_PASS="${XUEHUI_KEYSTORE_PASS:-xuehui2026}"
KS_ALIAS="${XUEHUI_KEY_ALIAS:-xuehui}"
if [ ! -f "$KEYSTORE" ]; then
  mkdir -p "$(dirname "$KEYSTORE")"
  log "首次构建：生成签名密钥 $KEYSTORE（开源仓库请勿提交该文件）"
  "$KEYTOOL" -genkeypair -keystore "$KEYSTORE" -alias "$KS_ALIAS" \
    -keyalg RSA -keysize 2048 -validity 10000 \
    -storepass "$KS_PASS" -keypass "$KS_PASS" \
    -dname "CN=XueHui, OU=XueHui, O=XueHui, L=Beijing, ST=Beijing, C=CN" >/dev/null 2>&1
fi

# ---------------------------------------------------------------- 11. 签名
OUT_DIR="$ROOT/release/android"
mkdir -p "$OUT_DIR"
OUT_APK="$OUT_DIR/XueHui-Android-$VERSION.apk"
log "apksigner 签名 -> $OUT_APK"
"$JAVA" -jar "$BT/lib/apksigner.jar" sign \
  --ks "$KEYSTORE" --ks-key-alias "$KS_ALIAS" \
  --ks-pass "pass:$KS_PASS" --key-pass "pass:$KS_PASS" \
  --v1-signing-enabled true --v2-signing-enabled true --v4-signing-enabled false \
  --out "$OUT_APK" "$BUILD/aligned.apk"

# ---------------------------------------------------------------- 12. 校验
log "校验签名与包信息"
"$JAVA" -jar "$BT/lib/apksigner.jar" verify --print-certs "$OUT_APK" | sed -n '1,4p'
"$BT/aapt2$EXE" dump badging "$OUT_APK" | sed -n '1,3p'
log "APK 体积：$(du -h "$OUT_APK" | cut -f1)  路径：$OUT_APK"
log "完成"
