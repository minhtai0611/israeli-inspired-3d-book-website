"use client";

/**
 * Android-native chrome for the Capacitor build.
 *
 * The Android app loads the live site inside a WebView (see capacitor.config.ts).
 * Without this component it would be indistinguishable from a shrunken desktop
 * website. NativeShell adds the surfaces a real Android app is expected to have:
 *
 *  - a fixed top app bar (hamburger + wordmark + search shortcut), safe-area aware
 *  - a left navigation drawer with the site's actual destinations (nothing invented,
 *    nothing removed — same routes as the web header/footer)
 *  - a fixed bottom navigation bar (Trang chủ / Thư viện / Tìm kiếm / Về Sifria)
 *    with Material-ish icons, active-route highlighting and safe-area inset
 *  - `html.native-android` on <html>, which globals.css uses to hide the
 *    website header/footer/mobile strip and give the main column native spacing
 *  - hardware back button closes the drawer first (via the cancelable
 *    `sifria:back-button` CustomEvent that NativeBridge dispatches; if the drawer
 *    consumes it, navigation doesn't happen)
 *
 * On the plain web build this renders null — zero markup, zero behavior change.
 */

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

type CapacitorLike = {
  isNativePlatform?: () => boolean;
  getPlatform?: () => string;
};

function androidNative(): boolean {
  if (typeof window === "undefined") return false;
  const cap = (window as unknown as { Capacitor?: CapacitorLike }).Capacitor;
  try {
    if (!cap?.isNativePlatform?.()) return false;
    return cap.getPlatform?.() === "android";
  } catch {
    return false;
  }
}

// useSyncExternalStore with an inert subscribe: the server snapshot is always
// `false` (web SSR), the client snapshot detects the native platform — React
// re-renders after hydration, so no hydration mismatch.
const subscribeNoop = () => () => {};
const getNativeSnapshot = () => androidNative();
const getServerSnapshot = () => false;

const DRAWER_NAV = [
  { href: "/", label: "Trang chủ", icon: "home" },
  { href: "/library", label: "Thư viện", icon: "library" },
  { href: "/book/Genesis", label: "Sáng Thế Ký", icon: "scroll" },
  { href: "/book/Psalms", label: "Thi Thiên", icon: "scroll" },
  { href: "/book/Pirkei%20Avot", label: "Pirkei Avot", icon: "scroll" },
  { href: "/search", label: "Tìm kiếm", icon: "search" },
  { href: "/about", label: "Về Sifria", icon: "info" },
  { href: "/privacy", label: "Quyền riêng tư", icon: "shield" },
] as const;

const TAB_NAV = [
  { href: "/", label: "Trang chủ", icon: "home", match: (p: string) => p === "/" },
  {
    href: "/library",
    label: "Thư viện",
    icon: "library",
    match: (p: string) =>
      p.startsWith("/library") || p.startsWith("/book") || p.startsWith("/read"),
  },
  { href: "/search", label: "Tìm kiếm", icon: "search", match: (p: string) => p.startsWith("/search") },
  { href: "/about", label: "Về Sifria", icon: "info", match: (p: string) => p.startsWith("/about") },
] as const;

function Icon({ name, className }: { name: string; className?: string }) {
  const common = {
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    className: className ?? "h-6 w-6",
    "aria-hidden": true,
  };
  switch (name) {
    case "home":
      return (
        <svg {...common}>
          <path d="M3 10.5 12 3l9 7.5" />
          <path d="M5 10v10a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V10" />
        </svg>
      );
    case "library":
      return (
        <svg {...common}>
          <path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z" />
          <path d="M4 19a2 2 0 0 1 2-2h13" />
          <path d="M9 7h6M9 11h6" />
        </svg>
      );
    case "search":
      return (
        <svg {...common}>
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
      );
    case "info":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 11v5" />
          <circle cx="12" cy="8" r="0.5" fill="currentColor" />
        </svg>
      );
    case "scroll":
      return (
        <svg {...common}>
          <path d="M7 3h11a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7" />
          <path d="M7 3a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2" />
          <path d="M10 8h6M10 12h6M10 16h4" />
        </svg>
      );
    case "shield":
      return (
        <svg {...common}>
          <path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z" />
        </svg>
      );
    case "menu":
      return (
        <svg {...common}>
          <path d="M4 7h16M4 12h16M4 17h16" />
        </svg>
      );
    case "close":
      return (
        <svg {...common}>
          <path d="M6 6l12 12M18 6 6 18" />
        </svg>
      );
    default:
      return null;
  }
}

export function NativeShell() {
  const isNative = useSyncExternalStore(subscribeNoop, getNativeSnapshot, getServerSnapshot);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const pathname = usePathname();
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  // Reflect native detection on <html> so globals.css can hide web chrome.
  useEffect(() => {
    if (!isNative) return;
    document.documentElement.classList.add("native-android");
    return () => document.documentElement.classList.remove("native-android");
  }, [isNative]);

  // Route changes close the drawer — render-time derived-state reset (the
  // React-endorsed alternative to setState-in-effect).
  const [lastPathname, setLastPathname] = useState(pathname);
  if (lastPathname !== pathname) {
    setLastPathname(pathname);
    setDrawerOpen(false);
  }

  // Lock body scroll while the drawer is open; restore on close/unmount.
  useEffect(() => {
    if (!drawerOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [drawerOpen]);

  // Hardware back claims the drawer before NativeBridge performs any navigation.
  useEffect(() => {
    if (!drawerOpen) return;
    const handler = (e: Event) => {
      e.preventDefault();
      setDrawerOpen(false);
    };
    window.addEventListener("sifria:back-button", handler);
    return () => window.removeEventListener("sifria:back-button", handler);
  }, [drawerOpen]);

  // Escape + focus management for the drawer.
  useEffect(() => {
    if (!drawerOpen) return;
    closeButtonRef.current?.focus();
    const menuButton = menuButtonRef.current;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDrawerOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      menuButton?.focus();
    };
  }, [drawerOpen]);

  const closeDrawer = useCallback(() => setDrawerOpen(false), []);

  if (!isNative) return null;

  return (
    <>
      {/* ---- Android top app bar ---- */}
      <header className="native-topbar" data-testid="native-topbar">
        <button
          ref={menuButtonRef}
          type="button"
          className="native-icon-button"
          aria-label="Mở menu điều hướng"
          aria-expanded={drawerOpen}
          aria-controls="native-drawer"
          onClick={() => setDrawerOpen(true)}
        >
          <Icon name="menu" />
        </button>
        <Link href="/" className="native-wordmark" aria-label="Sifria — Trang chủ">
          <span className="text-gradient-gold font-display text-xl leading-none">Sifria</span>
          <span className="native-wordmark-sub">Ánh Sáng Cổ Thư</span>
        </Link>
        <Link href="/search" className="native-icon-button" aria-label="Tìm kiếm">
          <Icon name="search" />
        </Link>
      </header>

      {/* ---- Navigation drawer ---- */}
      {drawerOpen && (
        <div className="native-drawer-root" role="presentation">
          <button
            type="button"
            className="native-scrim"
            aria-label="Đóng menu"
            onClick={closeDrawer}
          />
          <aside
            id="native-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Menu điều hướng"
            className="native-drawer panel-in"
          >
            <div className="native-drawer-head">
              <span className="text-gradient-gold font-display text-2xl">Sifria</span>
              <button
                ref={closeButtonRef}
                type="button"
                className="native-icon-button"
                aria-label="Đóng menu"
                onClick={closeDrawer}
              >
                <Icon name="close" />
              </button>
            </div>
            <p className="native-drawer-tagline">Thư viện song ngữ Hebrew–Anh · Giao diện tiếng Việt</p>
            <nav className="native-drawer-nav" aria-label="Điều hướng chính">
              {DRAWER_NAV.map((item) => (
                <Link key={item.href} href={item.href} className="native-drawer-item" onClick={closeDrawer}>
                  <Icon name={item.icon} className="h-5 w-5 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              ))}
              <a
                href="https://www.sefaria.org"
                target="_blank"
                rel="noopener noreferrer"
                className="native-drawer-item"
              >
                <span className="native-drawer-external" aria-hidden>↗</span>
                <span>Sefaria.org</span>
              </a>
            </nav>
            <p className="native-drawer-foot">Nội dung cung cấp bởi Sefaria Open API</p>
          </aside>
        </div>
      )}

      {/* ---- Bottom navigation ---- */}
      <nav className="native-bottomnav" aria-label="Điều hướng dưới" data-testid="native-bottomnav">
        {TAB_NAV.map((tab) => {
          const active = tab.match(pathname ?? "/");
          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={active ? "page" : undefined}
              className={`native-tab${active ? " native-tab-active" : ""}`}
            >
              <Icon name={tab.icon} className="h-6 w-6" />
              <span className="native-tab-label">{tab.label}</span>
            </Link>
          );
        })}
      </nav>
    </>
  );
}
