"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

/**
 * Bridge between the website and the Capacitor Android shell.
 *
 * Rendered nowhere special — one instance in the root layout. On the plain web
 * build everything here is inert (it bails unless `window.Capacitor` reports a
 * native platform). Inside the Android app it:
 *
 *  - hides the native splash screen once the web layer is interactive
 *  - styles the status bar to match the dark Sifria chrome
 *  - maps the hardware back button to browser/app-history navigation (and to
 *    exitApp() at the root instead of leaving the user stranded)
 *  - deep-links `sifria://…` and same-origin `https://…` appUrlOpen intents into
 *    the in-app router
 *  - shows a slim offline banner when the device loses connectivity, and clears
 *    it when the connection returns
 *
 * Plugins are accessed through Capacitor's global plugin registry rather than
 * static imports so the web bundle ships zero plugin code.
 */

type CapacitorLike = {
  isNativePlatform?: () => boolean;
  Plugins?: Record<
    string,
    {
      addListener?: (event: string, cb: (arg: never) => void) => Promise<{ remove: () => void }>;
      [key: string]: unknown;
    }
  >;
};

function capacitor(): CapacitorLike | null {
  if (typeof window === "undefined") return null;
  const cap = (window as unknown as { Capacitor?: CapacitorLike }).Capacitor;
  if (!cap || typeof cap.isNativePlatform !== "function") return null;
  try {
    return cap.isNativePlatform() ? cap : null;
  } catch {
    return null;
  }
}

/** Same-origin https links and sifria:// deep links this WebView should route internally. */
function internalPathFor(url: string): string | null {
  try {
    if (url.startsWith("sifria://")) {
      const rest = url.slice("sifria://".length);
      return `/${rest.replace(/^\/+/, "")}`;
    }
    const u = new URL(url);
    const isOurHost =
      u.hostname === "israeli-inspired-3d-book-website.vercel.app" ||
      (typeof window !== "undefined" && u.hostname === window.location.hostname);
    if (!isOurHost) return null;
    return `${u.pathname}${u.search}${u.hash}`;
  } catch {
    return null;
  }
}

export function NativeBridge() {
  const [offline, setOffline] = useState(false);
  const router = useRouter();

  useEffect(() => {
    const cap = capacitor();
    if (!cap) return;
    const plugins = cap.Plugins ?? {};
    const disposers: Array<() => void> = [];

    (async () => {
      // --- Splash screen: hide as soon as React is interactive -------------
      try {
        await (plugins.SplashScreen?.hide as (() => Promise<void>) | undefined)?.();
      } catch {
        // Splash already hidden / plugin missing — cosmetic, never block.
      }

      // --- Status bar: dark chrome, light icons -----------------------------
      try {
        const sb = plugins.StatusBar;
        await (sb?.setOverlaysWebView as ((o: { overlay: boolean }) => Promise<void>) | undefined)?.({ overlay: false });
        await (sb?.setBackgroundColor as ((o: { color: string }) => Promise<void>) | undefined)?.({ color: "#06080f" });
        await (sb?.setStyle as ((o: { style: string }) => Promise<void>) | undefined)?.({ style: "LIGHT" });
      } catch {
        // Styling failure must not break the page.
      }
    })();

    // --- Hardware back button ------------------------------------------------
    const appPlugin = plugins.App;
    if (appPlugin?.addListener) {
      appPlugin
        .addListener("backButton" as never, (() => {
          // Let any overlay (e.g. the Android drawer in NativeShell) claim the
          // back press first. Synchronous dispatch → defaultPrevented is reliable.
          const claimed = new CustomEvent("sifria:back-button", { cancelable: true });
          window.dispatchEvent(claimed);
          if (claimed.defaultPrevented) return;
          const atRoot = window.location.pathname === "/" || window.location.pathname === "";
          if (!atRoot && window.history.length > 1) {
            window.history.back();
          } else if (!atRoot) {
            router.push("/");
          } else {
            // At the root: leaving the app is what a second back-press means.
            void (plugins.App?.exitApp as (() => Promise<void>) | undefined)?.();
          }
        }) as never)
        .then((h) => disposers.push(() => void h?.remove()))
        .catch(() => {});

      // --- Deep links ---------------------------------------------------------
      appPlugin
        .addListener("appUrlOpen" as never, ((event: { url: string }) => {
          const path = internalPathFor(event.url);
          if (path) router.push(path);
        }) as never)
        .then((h) => disposers.push(() => void h?.remove()))
        .catch(() => {});
    }

    // --- Network status -------------------------------------------------------
    const network = plugins.Network;
    if (network?.addListener) {
      network
        .addListener("networkStatusChange" as never, ((status: { connected: boolean }) => {
          setOffline(!status.connected);
        }) as never)
        .then((h) => disposers.push(() => void h?.remove()))
        .catch(() => {});
      // Seed the initial state (the listener only fires on *changes*).
      (network.getStatus as (() => Promise<{ connected: boolean }>) | undefined)?.()
        .then((s) => setOffline(!s.connected))
        .catch(() => {});
    }

    return () => {
      for (const d of disposers) d();
    };
  }, [router]);

  if (!offline) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        position: "fixed",
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 60,
        padding: "10px 16px calc(10px + env(safe-area-inset-bottom))",
        background: "#8b1e2d",
        color: "#f4ead2",
        fontSize: "13px",
        textAlign: "center",
        letterSpacing: "0.02em",
        borderTop: "1px solid rgba(212,175,55,0.4)",
      }}
    >
      Mất kết nối mạng — nội dung đã lưu vẫn hiển thị; bản mới cần kết nối Internet.
    </div>
  );
}
