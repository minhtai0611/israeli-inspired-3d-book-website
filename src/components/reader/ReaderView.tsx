"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { getClientId } from "@/lib/client-id";
import {
  getReaderPrefsServerSnapshot,
  getReaderPrefsSnapshot,
  recordVisit,
  setReaderPrefs,
  subscribeReaderPrefs,
  type ReaderPrefs,
  type ReaderTheme,
} from "@/lib/reader-storage";
import { buildRef } from "@/lib/schema-resolver";
import { AudioCantillationBar } from "./AudioCantillationBar";
import { CommentaryDrawer } from "./CommentaryDrawer";
import { shareCurrentPage } from "@/lib/share";

type Verse = {
  n: number;
  /** Sanitized, render-safe HTML (see src/lib/content.ts). Never raw Sefaria output. */
  heHtml: string;
  enHtml: string;
  heDir: "rtl" | "ltr";
  enDir: "rtl" | "ltr";
};

const LINE_SPACING_CLASS: Record<ReaderPrefs["lineSpacing"], string> = {
  normal: "leading-normal",
  relaxed: "leading-relaxed",
  loose: "leading-loose",
};

const LINE_SPACING_LABEL: Record<ReaderPrefs["lineSpacing"], string> = {
  normal: "Dòng: Thường",
  relaxed: "Dòng: Giãn",
  loose: "Dòng: Rộng",
};

const THEME_ORDER: ReaderTheme[] = ["parchment", "sepia", "night"];
const THEME_LABEL: Record<ReaderTheme, string> = {
  parchment: "Nền: Giấy",
  sepia: "Nền: Sepia",
  night: "Nền: Tối",
};

function nextLineSpacing(current: ReaderPrefs["lineSpacing"]): ReaderPrefs["lineSpacing"] {
  if (current === "normal") return "relaxed";
  if (current === "relaxed") return "loose";
  return "normal";
}

function nextTheme(current: ReaderTheme): ReaderTheme {
  const i = THEME_ORDER.indexOf(current);
  return THEME_ORDER[(i + 1) % THEME_ORDER.length];
}

export function ReaderView({
  book,
  chapter,
  label,
  heTitle,
  verses,
}: {
  book: string;
  chapter: string;
  label: string;
  heTitle: string;
  verses: Verse[];
}) {
  const prefs = useSyncExternalStore(
    subscribeReaderPrefs,
    getReaderPrefsSnapshot,
    getReaderPrefsServerSnapshot,
  );
  const [copiedVerse, setCopiedVerse] = useState<number | null>(null);
  const [shareFeedback, setShareFeedback] = useState("");
  const [copyMessage, setCopyMessage] = useState("");
  const [drawerVerse, setDrawerVerse] = useState<number | null>(null);
  const [focusMode, setFocusMode] = useState(false);
  const [progress, setProgress] = useState(0);
  const copyTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const articleRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    recordVisit({ book, chapter, label, heTitle });

    const clientId = getClientId();
    if (!clientId) return; // localStorage unavailable — DB sync is best-effort only
    fetch("/api/progress/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ clientId, bookTitle: book, chapterRef: chapter }),
    }).catch(() => {
      // Best-effort — the reader already works fully from localStorage.
    });
  }, [book, chapter, label, heTitle]);

  useEffect(() => {
    return () => {
      if (copyTimeout.current) clearTimeout(copyTimeout.current);
    };
  }, []);

  // Reading progress through the parchment scroll (0–1). rAF-throttled;
  // hidden while focus mode is open (that overlay scrolls internally).
  useEffect(() => {
    let raf = 0;
    const update = () => {
      const el = articleRef.current;
      if (!el) return;
      const start = el.offsetTop;
      const end = start + el.offsetHeight - window.innerHeight;
      const y = window.scrollY || document.documentElement.scrollTop;
      const p = end <= start ? 1 : Math.min(1, Math.max(0, (y - start) / (end - start)));
      setProgress(p);
    };
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      cancelAnimationFrame(raf);
    };
  }, []);

  // While distraction-free mode is open, it claims the hardware back button
  // (same cancelable event NativeBridge dispatches for the drawer) and Escape —
  // back closes the overlay instead of leaving the chapter.
  useEffect(() => {
    if (!focusMode) return;
    const claim = (e: Event) => {
      e.preventDefault();
      setFocusMode(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFocusMode(false);
    };
    window.addEventListener("sifria:back-button", claim);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("sifria:back-button", claim);
      window.removeEventListener("keydown", onKey);
    };
  }, [focusMode]);

  function update(partial: Partial<ReaderPrefs>) {
    setReaderPrefs({ ...prefs, ...partial });
  }

  // Only integer/Talmud chapter segments have a well-defined ":verse" suffix (see
  // buildRef's own regex) — for named complex-schema sections, fall back to the whole
  // section's ref rather than guessing an address format Sefaria won't recognize.
  function verseRefFor(n: number): string {
    const segment = /^\d+[ab]?$/i.test(chapter) ? `${chapter}:${n}` : chapter;
    return buildRef(book, segment);
  }

  async function shareChapter() {
    const url = `${window.location.origin}${window.location.pathname}`;
    const outcome = await shareCurrentPage(`Sifria — ${book} ${chapter}`, url);
    setShareFeedback(
      outcome === "shared"
        ? "Đã chia sẻ chương này"
        : outcome === "copied"
          ? "Đã sao chép liên kết chương"
          : "Không thể chia sẻ lúc này.",
    );
    window.setTimeout(() => setShareFeedback(""), 2200);
  }

  function markCopied(n: number) {
    setCopiedVerse(n);
    setCopyMessage(`Đã sao chép liên kết câu ${n}`);
    if (copyTimeout.current) clearTimeout(copyTimeout.current);
    copyTimeout.current = setTimeout(() => {
      setCopiedVerse(null);
      setCopyMessage("");
    }, 1800);
  }

  async function copyVerseLink(n: number) {
    const url = `${window.location.origin}${window.location.pathname}#v${n}`;
    try {
      await navigator.clipboard.writeText(url);
      markCopied(n);
    } catch {
      // Clipboard API unavailable (e.g. insecure context, older browser) — fall
      // back to the classic textarea+execCommand trick before giving up.
      try {
        const ta = document.createElement("textarea");
        ta.value = url;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
        markCopied(n);
      } catch {
        setCopyMessage("Trình duyệt không cho sao chép. Bạn hãy sao chép thủ công từ thanh địa chỉ.");
      }
    }
  }

  const spacingClass = LINE_SPACING_CLASS[prefs.lineSpacing];
  const themeClass = `reading-${prefs.readingTheme}`;

  const renderVerseList = () => (
    <ol
      className="space-y-1"
      style={{ fontSize: `${prefs.fontScale}em` }}
      aria-label={`Danh sách câu — ${label} ${chapter}`}
    >
      {verses.map((v) => (
        <li key={v.n} className="verse group" id={`v${v.n}`}>
          <span className="verse-num flex flex-col items-center gap-1">
            <button
              type="button"
              onClick={() => setDrawerVerse(v.n)}
              className="font-hebrew min-h-[24px] min-w-[24px] hover:text-[#d4af37] focus-visible:text-[#d4af37]"
              dir="rtl"
              aria-label={`Xem chú giải câu ${v.n}`}
              title="Xem chú giải"
            >
              {v.n}.
            </button>
            <button
              type="button"
              onClick={() => copyVerseLink(v.n)}
              className="flex min-h-[44px] min-w-[44px] items-center justify-center text-[11px] leading-none text-[#6b4f0a] opacity-90 transition hover:opacity-100 focus-visible:opacity-100 group-hover:opacity-100 sm:min-h-0 sm:min-w-0"
              aria-label={`Sao chép liên kết câu ${v.n}`}
              title="Sao chép liên kết"
            >
              {copiedVerse === v.n ? "✓" : "🔗"}
            </button>
          </span>
          <div className={spacingClass}>
            {v.heHtml && prefs.mode !== "en" && (
              <p
                className="verse-he"
                dir={v.heDir}
                lang="he"
                dangerouslySetInnerHTML={{ __html: v.heHtml }}
              />
            )}
            {v.enHtml && prefs.mode !== "he" && (
              <p
                className="verse-en"
                dir={v.enDir}
                lang="en"
                dangerouslySetInnerHTML={{ __html: v.enHtml }}
              />
            )}
          </div>
        </li>
      ))}
    </ol>
  );

  const renderScrollBody = () =>
    verses.length === 0 ? (
      <p className="text-center italic">Đoạn này chưa có nội dung khả dụng qua API Sefaria.</p>
    ) : (
      renderVerseList()
    );

  const fontScaleButtons = (
    <div className="flex items-center gap-1" role="group" aria-label="Cỡ chữ">
      <button
        type="button"
        className="btn-outline !px-3 !py-1.5"
        onClick={() => update({ fontScale: Math.max(0.85, +(prefs.fontScale - 0.1).toFixed(2)) })}
        aria-label="Giảm cỡ chữ"
      >
        A−
      </button>
      <button
        type="button"
        className="btn-outline !px-3 !py-1.5"
        onClick={() => update({ fontScale: Math.min(1.3, +(prefs.fontScale + 0.1).toFixed(2)) })}
        aria-label="Tăng cỡ chữ"
      >
        A+
      </button>
    </div>
  );

  return (
    <div>
      {/* READING PROGRESS — thin gold bar fixed to the viewport top */}
      {!focusMode && (
        <div className="reader-progress" aria-hidden>
          <div className="reader-progress-fill" style={{ transform: `scaleX(${progress})` }} />
        </div>
      )}

      {/* READER CONTROLS */}
      <div
        role="group"
        aria-label="Tùy chỉnh trình đọc"
        className="glass mb-6 flex flex-wrap items-center justify-center gap-2 rounded-2xl p-3 text-xs"
      >
        <Link href="/library" className="btn-outline !px-3 !py-1.5 no-underline">
          ← Thư viện
        </Link>

        {fontScaleButtons}

        <button
          type="button"
          className="btn-outline !px-3 !py-1.5"
          onClick={() => update({ lineSpacing: nextLineSpacing(prefs.lineSpacing) })}
        >
          {LINE_SPACING_LABEL[prefs.lineSpacing]}
        </button>

        <button
          type="button"
          className="btn-outline !px-3 !py-1.5"
          onClick={() => update({ readingTheme: nextTheme(prefs.readingTheme) })}
          aria-label="Đổi nền đọc"
        >
          {THEME_LABEL[prefs.readingTheme]}
        </button>

        <div className="flex items-center gap-1" role="group" aria-label="Hiển thị ngôn ngữ">
          {(["both", "he", "en"] as const).map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={prefs.mode === m}
              onClick={() => update({ mode: m })}
              className={`rounded-full px-3 py-1.5 text-xs transition ${
                prefs.mode === m
                  ? "bg-[#d4af37] text-[#14100a] font-semibold"
                  : "border border-[#d4af37]/40 text-parchment/80 hover:border-[#d4af37]"
              }`}
            >
              {m === "both" ? "HE + EN" : m === "he" ? "Chỉ Hebrew" : "Chỉ English"}
            </button>
          ))}
        </div>

        <button
          type="button"
          className="btn-outline !px-3 !py-1.5"
          onClick={() => setFocusMode(true)}
          aria-label="Đọc tập trung, ẩn toàn bộ giao diện"
        >
          ⛶ Tập trung
        </button>

        <button
          type="button"
          className="btn-outline !px-3 !py-1.5"
          onClick={shareChapter}
          aria-label="Chia sẻ chương này"
        >
          📤 Chia sẻ
        </button>
        {shareFeedback && (
          <span role="status" aria-live="polite" className="text-[11px] text-[#d4af37]">
            {shareFeedback}
          </span>
        )}
      </div>

      {/* Keyed so navigating to a new chapter remounts fresh (fresh loading state, no
          stale trackIndex/playing) instead of a manual setState-on-prop-change effect —
          same pattern CommentaryLinks uses per verseRef. */}
      <AudioCantillationBar key={`${book}-${chapter}`} book={book} chapter={chapter} />

      {/* PARCHMENT SCROLL */}
      <article ref={articleRef} className={`parchment ${themeClass} relative rounded-[28px] p-6 sm:p-10 lg:p-14`}>
        <div className="pointer-events-none absolute inset-x-6 top-3 h-[2px] bg-gradient-to-r from-transparent via-[#a37d1a]/50 to-transparent" />
        <div className="pointer-events-none absolute inset-x-6 bottom-3 h-[2px] bg-gradient-to-r from-transparent via-[#a37d1a]/50 to-transparent" />
        {renderScrollBody()}
      </article>

      <p role="status" aria-live="polite" className="sr-only">
        {copyMessage}
      </p>

      <CommentaryDrawer
        verseRef={drawerVerse !== null ? verseRefFor(drawerVerse) : null}
        onClose={() => setDrawerVerse(null)}
      />

      {/* DISTRACTION-FREE READING — full-screen overlay, minimal chrome */}
      {focusMode && (
        <div
          className={`reader-focus parchment ${themeClass}`}
          role="dialog"
          aria-modal="true"
          aria-label={`Đọc tập trung — ${label} ${chapter}`}
        >
          <div className="reader-focus-bar">
            <span className="truncate text-sm font-semibold">
              {label} · {chapter}
            </span>
            <div className="flex items-center gap-2">
              {fontScaleButtons}
              <button
                type="button"
                className="btn-outline !px-3 !py-1.5"
                onClick={() => setFocusMode(false)}
                aria-label="Thoát chế độ tập trung"
              >
                ✕ Thoát
              </button>
            </div>
          </div>
          <div className="reader-focus-body">{renderScrollBody()}</div>
        </div>
      )}
    </div>
  );
}
