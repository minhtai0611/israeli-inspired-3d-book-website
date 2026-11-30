import type { CapacitorConfig } from "@capacitor/cli";

/**
 * Sifria — Android shell configuration.
 *
 * Architecture (see ANDROID_ARCHITECTURE.md): the site is a server-rendered
 * Next.js 16 application (App Router, ISR, Postgres + Sefaria upstream), so a
 * static export would silently drop SSR, ISR and the API routes the reader
 * depends on (Sefaria proxies, audio streaming, progress sync). Instead the
 * WebView loads the live production origin over HTTPS — identical content,
 * identical backend — while the bundled `offline-shell/` provides the branded
 * launch/error surface and a genuine offline experience (see its offline.html).
 *
 * `errorPath` is Capacitor's built-in offline fallback: when the remote origin
 * fails to load (airplane mode, captive portal, first launch with no network),
 * the WebView automatically swaps to the bundled page instead of showing the
 * browser's dead-dinosaur screen.
 */
const config: CapacitorConfig = {
  appId: "com.sifria.app",
  appName: "Sifria",
  webDir: "offline-shell",
  server: {
    url: "https://israeli-inspired-3d-book-website.vercel.app",
    androidScheme: "https",
    errorPath: "offline.html",
    // Cleartext HTTP is never required: the entire site and its APIs are HTTPS.
    cleartext: false,
  },
  plugins: {
    SplashScreen: {
      backgroundColor: "#06080f",
      showSpinner: false,
      launchAutoHide: false, // NativeBridge hides it once React is interactive
      androidSplashResourceName: "splash",
      androidScaleType: "CENTER_CROP",
    },
    StatusBar: {
      overlaysWebView: false,
      backgroundColor: "#06080f",
      style: "LIGHT",
    },
  },
};

export default config;
