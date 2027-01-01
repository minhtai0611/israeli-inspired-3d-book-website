# Phương án A — Static export → Cloudflare Pages

> Trạng thái: **build đã xanh trên CI** (`.github/workflows/static-export.yml`, run 52950312466): **2.899 file / 415 trang HTML / 382 trang `/read` / 124 MB**, artifact `static-out` được upload. Bản build thường (kiểu Vercel) cũng đã xanh lại trong cùng commit (`.github/workflows/ci.yml`, bước *Build* — chỉ còn bước `npm audit` đỏ vì CVE có sẵn trong `sharp`/`source-map-js`, không liên quan thay đổi này). Bước deploy lên Cloudflare Pages chỉ còn thiếu 2 secret của bạn.
>
> Đối chiếu giới hạn Cloudflare Pages: 20.000 file (dùng 14%), 25 MiB/file ✅, 500 build/tháng ✅.

---

## 1. Cách chạy

```bash
# Build thử ở máy (cần mạng để lấy Google Fonts + Sefaria)
STATIC_EXPORT=1 npm run build:static
npx serve out        # xem thử: http://localhost:3000

# Deploy lên Cloudflare Pages (thay tên project nếu muốn)
npx wrangler pages deploy out --project-name=sifria
```

Trên CI (khuyến nghị — không cần Node/mạng ở máy bạn):

1. Tạo tài khoản Cloudflare (free) → **Workers & Pages** → **Create** → **Pages** → *Direct Upload* → đặt tên project `sifria`.
2. Tạo API token: **My Profile → API Tokens → Create Token** → template **Edit Cloudflare Workers** (hoặc "Cloudflare Pages — Edit").
3. Lấy **Account ID** ở trang *Workers & Pages* (cột phải).
4. Thêm secret cho repo (hướng dẫn chi tiết từng bước, có ảnh đường đi trong dashboard: [`docs/cloudflare-setup-vi.md`](./cloudflare-setup-vi.md)):
   ```bash
   gh secret set CLOUDFLARE_API_TOKEN
   gh secret set CLOUDFLARE_ACCOUNT_ID
   ```
5. Chạy lại workflow: `gh workflow run static-export.yml` → site có tại `https://sifria.pages.dev` (hoặc domain riêng).

Workflow tự động: build → báo số trang → upload artifact → deploy (chỉ khi có secret).

### Cách 1b — GitHub Pages, **không cần token/secret nào**

Repo này đã public nên GitHub Pages là đường miễn phí thứ hai (soft 100 GB/tháng, chậm hơn Cloudflare nhưng không cần credential):

1. Mở <https://github.com/minhtai0611/israeli-inspired-3d-book-website/settings/pages>
2. **Build and deployment → Source: GitHub Actions** (chỉ cần chọn 1 lần)
3. Workflow `.github/workflows/github-pages.yml` sẽ tự build + deploy mỗi lần push.
   URL: `https://minhtai0611.github.io/israeli-inspired-3d-book-website/`

Khác biệt kỹ thuật so với Cloudflare Pages: Pages phục vụ ở **đường dẫn con** `/israeli-inspired-3d-book-website`, nên bản export được build với `NEXT_PUBLIC_BASE_PATH=/israeli-inspired-3d-book-website` (→ `basePath` trong `next.config.ts`). Next tự thêm tiền tố cho `next/link`/asset; ba chỗ là HTML thô được xử lý tay bằng `withBasePath()`: `SearchForm` (`action`), web manifest (`start_url`), và metadata icon.

> Việc **bật** Pages phải do người có quyền admin làm trong Settings — `GITHUB_TOKEN` của workflow không tạo được Pages site (`Resource not accessible by integration`). Workflow có bước kiểm tra nên nếu chưa bật nó chỉ cảnh báo, không báo đỏ.

## 2. Cái gì chạy được, cái gì mất

| Tính năng | Trên bản static | Ghi chú |
| --- | --- | --- |
| Trang chủ, Giới thiệu, Thư viện, 14 trang bộ sưu tập | ✅ | Prerender từ index Sefaria lúc build |
| **382 chương** của 12 sách trong `POPULAR_BOOKS` (Torah, Psalms, 5 Megillot, Pirkei Avot) + 12 trang mục lục sách | ✅ | ~800 trang HTML/OG image |
| Tìm theo **tên sách** | ✅ (mới) | Chạy trong trình duyệt trên `public/search-index.json`, cùng thuật toán `searchBooks()` |
| Tìm **toàn văn trong câu Kinh văn** | ❌ | Cần server: Sefaria **không gửi header CORS** (đã xác nhận qua báo cáo thực tế 10/2026), nên trình duyệt không gọi trực tiếp được |
| Bất kỳ chương nào **ngoài** 382 chương trên (Isaiah 40, Berakhot 2a, Zohar…) | ❌ 404 | `output: "export"` chỉ phục vụ những gì `generateStaticParams()` trả về; muốn full catalog phải prerender ~hàng chục nghìn trang → vượt giới hạn 20.000 file của Cloudflare Pages và mất hàng giờ gọi Sefaria |
| Drawer bình luận/Targum (`/api/verse-links`) | ❌ | Là API route — không tồn tại trên host tĩnh |
| Audio cantillation (`/api/audio-cantillation*`) | ❌ | Proxy cùng origin bị bỏ; raw.githubusercontent.com lại gửi `Content-Disposition: attachment` nên không phát trực tiếp được |
| Đồng bộ tiến độ đọc (`/api/progress/sync`) | ❌ (nhưng…) | Lịch sử/tiến độ vẫn lưu **localStorage** trong máy người đọc; chỉ mất phần đồng bộ server |
| ISR, cron đồng bộ catalog, `/api/health` | ❌ | Không có server; cron Google/Sefaria sync phải chạy bằng GitHub Actions |
| Security headers (CSP/HSTS/…) | ✅ | Sinh ra `public/_headers` từ đúng danh sách header của `next.config.ts` (`scripts/gen-static-headers.ts`) |
| Sitemap, robots, manifest, OG image | ✅ | Đã thêm `export const dynamic = "force-static"` |
| Chi phí & hạn mức | ✅✅ | Băng thông + request **không giới hạn**; 500 build/tháng, 20.000 file, 25 MiB/file; **0 ISR write, 0 function CPU** |

**Kết luận thẳng thắn:** A loại bỏ hoàn toàn nguyên nhân làm Vercel pause (ISR writes / Fast Origin Transfer / Active CPU) và miễn phí thật, nhưng nó biến Sifria thành **một bản lưu trữ tĩnh của 12 đầu sách phổ biến**, không còn là thư viện đầy đủ. Nếu bạn chấp nhận đánh đổi đó → deploy A ngay. Nếu không → dùng **phương án B** (`docs/self-hosting-vi.md`), giữ 100% tính năng.

## 3. Những gì đã phải sửa trong code để A chạy được

| File | Thay đổi | Lý do |
| --- | --- | --- |
| `next.config.ts` | `STATIC_EXPORT=1` → `output: "export"`, `images.unoptimized`, `trailingSlash`, `pageExtensions: ["tsx"]`, `experimental.cpus: 2` | Không có server; `pageExtensions` loại 6 `route.ts` khỏi build mà không phải xoá; 2 worker để không bị Sefaria 429 |
| `src/db/index.ts` | `DATABASE_URL` thành **tuỳ chọn** (`db` nullable + `requireDb()`) | Trước đây `throw` ngay khi import → build không có DB là crash, và chặn luôn fallback Sefaria đã thiết kế |
| `src/app/{manifest,robots,sitemap}.tsx`, 2 file `opengraph-image.tsx` | `.ts` → `.tsx`, thêm `dynamic = "force-static"`, OG image có `generateStaticParams` (chỉ trong export) | Next bắt buộc với `output: "export"` |
| `src/app/book/[book]/page.tsx`, `src/app/read/[book]/[chapter]/page.tsx` | **Bỏ** `export const dynamicParams = true` (mặc định vẫn là `true`) | `true` tường minh là lỗi build với `output: "export"`; bỏ đi thì Vercel vẫn render on-demand như cũ |
| `src/app/search/page.tsx` | Nhánh `STATIC_EXPORT` → `StaticBookSearch` (client, đọc query bằng `useSearchParams` trong `Suspense`) | `searchParams` là dynamic API |
| `src/app/library/[category]/page.tsx` | Nhánh `STATIC_EXPORT` bỏ qua `q/sort/page`, render cả bộ trong 1 trang; thêm `generateStaticParams` | Như trên |
| `src/lib/sefaria.ts` | Thêm hàng đợi giới hạn 4 request song song + backoff tôn trọng `Retry-After` + timeout tính từ lúc gửi request | Build 800 trang từng chết vì `429` và vì timeout bắt đầu khi request còn xếp hàng |
| `scripts/build-search-index.ts` | Sinh `public/search-index.json` | Cho tìm kiếm phía client |
| `scripts/gen-static-headers.ts` | Sinh `public/_headers` | Giữ CSP/HSTS khi không có `headers()` |

Các thay đổi trên **không ảnh hưởng** bản Vercel: mọi thứ đều nằm sau `STATIC_EXPORT`/`BUILD_STANDALONE`, còn mặc định thì cấu hình y như trước.

## 4. Nếu sau này muốn A "đầy đủ" hơn

Chỉ có một cách: thêm **Cloudflare Pages Functions** (tức Workers) làm proxy cho `/api/*` + một shell SPA cho `/read/*` chưa prerender. Khi đó bạn quay lại giới hạn Workers Free 100.000 request/ngày (rất khác "unlimited"), và phải viết lại reader thành client component. Đó chính là phương án C trong `docs/hosting-alternatives-vi.md` — thường chọn **Workers Paid $5/tháng** hoặc **B (VPS)** thay vì làm vậy.
