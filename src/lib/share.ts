"use client";

/**
 * Share the current page. Inside the Android app this opens the native share
 * sheet via Capacitor's Share plugin (accessed through the global plugin
 * registry so the web bundle stays plugin-free); on the web it falls back to
 * the Web Share API, then to copying the link to the clipboard.
 *
 * Returns "shared" | "copied" | "failed" so callers can show the right feedback.
 */
export async function shareCurrentPage(title: string, url: string): Promise<"shared" | "copied" | "failed"> {
  type CapLike = {
    isNativePlatform?: () => boolean;
    Plugins?: Record<string, { share?: (o: { title: string; url: string; dialogTitle?: string }) => Promise<void> }>;
  };
  const cap = (typeof window !== "undefined"
    ? (window as unknown as { Capacitor?: CapLike }).Capacitor
    : undefined) ?? null;

  try {
    if (cap?.isNativePlatform?.() && cap.Plugins?.Share?.share) {
      await cap.Plugins.Share.share({ title, url, dialogTitle: title });
      return "shared";
    }
  } catch {
    return "failed"; // User dismissed the sheet or plugin error — don't fall through to clipboard silently.
  }

  try {
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      await navigator.share({ title, url });
      return "shared";
    }
  } catch {
    return "failed";
  }

  try {
    await navigator.clipboard.writeText(url);
    return "copied";
  } catch {
    return "failed";
  }
}
