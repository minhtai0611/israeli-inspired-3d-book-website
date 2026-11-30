# BUILD INSTRUCTIONS — Sifria (Web + Android)

Everything here is reproducible from a fresh clone. No step requires secrets for the debug path.

---

## 0. Prerequisites

| Tool | Version | Check |
|---|---|---|
| Node.js | **≥ 22** | `node -v` |
| npm | **10.x** (engines-pinned, `.npmrc engine-strict`) | `npm -v` |
| JDK | **21** (Temurin recommended) | `java -version` |
| Android SDK | `platforms;android-36`, `build-tools;36.0.0`, `platform-tools` | `sdkmanager --list_installed` |
| Android Studio | optional (recommended for emulator) | — |
| Gradle | wrapper committed — **do not install manually** | `android/gradlew --version` |

Environment for local signed builds:
```bash
export RELEASE_KEYSTORE_PATH=/absolute/path/to/release.keystore   # outside the repo!
export RELEASE_KEYSTORE_PASSWORD='…'
export RELEASE_KEY_ALIAS='sifria'
export RELEASE_KEY_PASSWORD='…'
```

---

## 1. The website (unchanged build)

```bash
npx npm@10 ci
npm run lint && npm run typecheck && npm test
DATABASE_URL=postgresql://user:pass@localhost:5432/db npm run build   # dummy URL is fine — never connected at build time
npm start                                                            # serve on :3000
```

The build must be able to reach **sefaria.org** (build-time ISR prerender) — CI has this network; an offline laptop does not.

## 2. Android — debug build (no secrets)

```bash
npx npm@10 ci
npx cap sync android                      # copies offline-shell → android assets + plugin wiring
cd android
./gradlew assembleDebug --no-daemon
# artifact: android/app/build/outputs/apk/debug/app-debug.apk
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

## 3. Android — release build (unsigned by default)

```bash
npx cap sync android
cd android
./gradlew assembleRelease bundleRelease --no-daemon
# unsigned     → app-release-unsigned.apk  (outputs/apk/release/) — note the filename
# signed       → app-release.apk
# unsigned     → app-release.aab  (outputs/bundle/release/)
```
With the four `RELEASE_KEYSTORE_*` env vars set, the same command yields a **signed** APK/AAB (R8-minified, resource-shrunk, `versionCode/versionName` from `android/app/build.gradle`).

## 4. Generating the release keystore (owner action, once)

```bash
keytool -genkeypair -v \
  -keystore ~/sifria-release.keystore \
  -keyalg RSA -keysize 4096 -validity 10950 \
  -alias sifria
# Store the file + passwords in a password manager NOW; losing it means a new
# upload key (survivable with Play App Signing) or a new applicationId (fatal).
```
**Never** commit the keystore. `.gitignore` blocks `*.jks`, `*.keystore`, `android/keystore.properties`.

### Wiring CI
```bash
base64 -w0 ~/sifria-release.keystore   # copy output → GitHub repo → Settings → Secrets → Actions
# secrets to create:
#   RELEASE_KEYSTORE_BASE64   (the base64 blob)
#   RELEASE_KEYSTORE_PASSWORD
#   RELEASE_KEY_ALIAS         (e.g. sifria)
#   RELEASE_KEY_PASSWORD
```
`android-release.yml` fails fast if any is missing (no silent debug-signed builds). The `github-release` job then attaches signed artifacts to a GitHub Release — it sits behind the **`production` GitHub Environment**; add yourself as a required reviewer there for manual sign-off.

### Play App Signing
At first upload, choose **Play App Signing** (Google generates/holds the app-signing key; your keystore becomes the *upload* key). Required once you care about key rotation or lost keystores.

### Verified/signed fingerprint APKs
```bash
$ANDROID_HOME/build-tools/36.0.0/apksigner verify --verbose --print-certs app-release.apk
```

## 5. App Links (optional upgrade from deep links)

1. Build the release AAB/APK with the final upload key.
2. `$ANDROID_HOME/build-tools/36.0.0/apksigner verify --print-certs app-release.apk | grep -E "SHA-256"`
3. Add `public/.well-known/assetlinks.json`:
   ```json
   [{
     "relation": ["delegate_permission/common.handle_all_urls"],
     "target": { "namespace": "android_app",
                 "package_name": "com.sifria.app",
                 "sha256_cert_fingerprints": ["AA:BB:…:99"] }
   }]
   ```
4. Add `android:autoVerify="true"` to the `https` intent-filter in `AndroidManifest.xml`.
5. Deploy web → `curl https://…vercel.app/.well-known/assetlinks.json` → reinstall app → links open directly.

## 6. Refreshing icons / splash artwork

```bash
npx npm@10 install   # devDeps include sharp
npm run android:assets   # regenerates every mipmap/splash from public/icon.svg + scripts/assets/menorah-foreground.svg
```

## 7. Troubleshooting

| Symptom | Root cause → fix |
|---|---|
| `npm ci` EBADENGINE | global npm ≠ 10.x → `npx npm@10 ci` (as CI does) |
| `next build` fails fetching `fonts.googleapis.com` | fixed in this branch (self-hosted fonts) |
| `next build` fails on Sefaria fetch | no network to sefaria.org → must run with internet (CI) |
| `./gradlew` permission denied | `chmod +x android/gradlew` (CI does this) |
| SDK location not found | `echo "sdk.dir=$ANDROID_HOME" > android/local.properties` (never committed) |
| Release APK unsigned | missing env/secrets → see §4; **expected behavior**, not a bug |
| Visual Check `Capture` step: `::error::<name>` annotations | render assertions failed — read the annotations (`gh api repos/<o>/<r>/check-runs/<id>/annotations`), not the log; log hosts unreachable from sandboxed sessions |
| Visual Check `Attach … test-latest` fails, everything else green | job `permissions:` missing `contents: write` |
| Visual Check capture/e2e: `/search` never renders | `npm start` (or Playwright's webServer) booted **without** `DATABASE_URL` — `@/db` throws at import → 500. The workflow sets it at workflow level; keep it |
| `cap sync` overwrites edits in `android/` | generated dirs are git-ignored; edit `offline-shell/` and `capacitor.config.ts` instead |

> **Downloading artifacts from CI:** this repo's build box could not reach GitHub's artifact storage, so artifacts are not vendored into git — open the PR's Checks → the green Android Build run → **sifria-android-artifacts** (30-day retention). Nothing is published anywhere else.

## 8. CI map

| Workflow | Purpose | Publish? |
|---|---|---|
| `ci.yml` (existing) | lint/typecheck/unit/build gate on master | no |
| `web-build.yml` (new) | web production build + audit | no |
| `android-build.yml` (new) | debug APK + release APK/AAB artifacts (30-day retention) | no — artifacts only |
| `android-release.yml` (new) | signed artifacts + GitHub Release, tag-only, `production` environment | GitHub Release only; **never Play** |
| `visual-check.yml` (repair) | live-Sefaria build + Chromium screenshots + DOM/e2e assertions | on success only: PNGs attached to the public `test-latest` pre-release (`contents: write` — do not remove, or `gh release upload` exits 1) |

## 9. Rollback

- Web: revert branch / promote previous Vercel deployment.
- Android: removing `android/` + Capacitor deps is a clean revert; the website never depended on them.
- Release: unpublish/revert a bad AAB via Play Console (Owner decision).
