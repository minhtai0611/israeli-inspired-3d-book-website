"use client";

// Client-side replacement for /search in STATIC_EXPORT builds.
//
// The server version queries Postgres (or the live Sefaria index) per request,
// which a static host cannot do. Here the same `searchBooks()` scoring runs in
// the browser against /search-index.json, generated at build time by
// scripts/build-search-index.ts — same ranking, same cards, no server.
//
// Full-text *verse* search stays server-only: Sefaria's API sends no CORS
// headers (verified against a live report, 2026-10), so a browser cannot call
// it directly. The static search therefore offers book-name search and says so.
import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { searchBooks, type FlatBook } from "@/lib/library";
import { viBook, viCategory } from "@/lib/vi";

function Loading({ children }: { children: React.ReactNode }) {
  return <p className="glass rounded-2xl p-6 text-center text-parchment/70">{children}</p>;
}

function SearchResults() {
  const params = useSearchParams();
  const query = (params.get("q") ?? "").trim();
  const [books, setBooks] = useState<FlatBook[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    fetch("/search-index.json")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((data: FlatBook[]) => alive && setBooks(data))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, []);

  const results = useMemo(() => (books && query ? searchBooks(books, query, 60) : []), [books, query]);

  if (!query) return <Loading>Nhập từ khóa phía trên để bắt đầu tìm kiếm.</Loading>;
  if (failed) return <Loading>Không tải được danh mục sách. Xin thử lại sau.</Loading>;
  if (!books) return <Loading>Đang tải danh mục sách…</Loading>;

  if (results.length === 0) {
    return (
      <p className="glass rounded-2xl p-6 text-center text-parchment/70">
        Không tìm thấy sách nào khớp với “{query}”.{" "}
        <Link href="/library" className="text-[#d4af37] underline">
          Duyệt toàn bộ thư viện
        </Link>{" "}
        thay vào đó.
      </p>
    );
  }

  return (
    <>
      <p className="mb-6 text-sm text-parchment/60">
        {results.length} kết quả cho “{query}”
      </p>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {results.map((b) => {
          const vi = viBook(b.title);
          const cat = viCategory(b.categoryPath[0] ?? "");
          return (
            <Link
              key={b.title}
              href={`/book/${encodeURIComponent(b.title)}`}
              className="card-3d glass group relative overflow-hidden rounded-2xl p-5"
            >
              <div className="card-inner">
                <p className="text-[10px] uppercase tracking-[0.28em] text-[#d4af37]/70">{cat.name}</p>
                <p className="font-hebrew mt-1 text-2xl text-[#d4af37]" dir="rtl" lang="he">
                  {b.heTitle}
                </p>
                <h3 className="mt-1 font-display text-xl text-parchment">{vi?.name ?? b.title}</h3>
                {(vi?.blurb || b.shortDesc) && (
                  <p className="mt-2 line-clamp-2 text-xs text-parchment/65">
                    {vi?.blurb ?? b.shortDesc}
                  </p>
                )}
              </div>
            </Link>
          );
        })}
      </div>
    </>
  );
}

export function StaticBookSearch() {
  return (
    <Suspense fallback={<Loading>Đang tải danh mục sách…</Loading>}>
      <SearchResults />
    </Suspense>
  );
}
