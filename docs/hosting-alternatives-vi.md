# Báo cáo nghiên cứu: Thoát Vercel Hobby & công khai repo / website (Sifria)

> Ngày cập nhật: 31/12/2026 · Repo: `minhtai0611/israeli-inspired-3d-book-website` · Nhánh: `arena/648c2644-israeli-inspired-3d-book-websi`

---

## TL;DR

1. Ảnh cho thấy **Vercel Hobby bị tạm dừng (paused)** do vượt 2 chỉ số: **ISR Writes 1,2M / 200K (vượt 6 lần)** và **Fast Origin Transfer 12,14 GB / 10 GB**; Active CPU 3h12p / 4h sắp chạm trần. Dòng "Unpauses in 10d 6h" là cửa sổ trượt 30 ngày, **không tự mở lại** — phải chờ usage tụt xuống dưới hạn mức rồi gửi yêu cầu unpause.
2. **Không có dịch vụ serverless nào "miễn phí vô hạn" thật sự.** Thứ gần "không giới hạn" nhất là: (a) **static file + CDN Cloudflare** (băng thông & request không giới hạn, không có ISR write), hoặc (b) **tự host trên VM Always Free của Oracle** (2 OCPU/12 GB RAM + 10 TB egress/tháng, chạy Next.js full stack 24/7, không có caps theo request/ISR).
3. **Repo GitHub của bạn ĐÃ PUBLIC rồi** (`visibility: public`, quyền ADMIN). Mọi cách đổi/công khai repo và mọi cách đưa website lên public đều được liệt kê ở mục 6.

---

## 1. Chẩn đoán từ ảnh chụp

| Chỉ số (Hobby, cộng dồn 30 ngày trượt) | Mức dùng | Hạn mức | Trạng thái |
| --- | --- | --- | --- |
| ISR Writes | **1,2M** | 200K | ❌ Vượt ~6× (nguyên nhân chính) |
| Fast Origin Transfer | **12,14 GB** | 10 GB | ❌ Vượt ~21% |
| Fluid Active CPU | 3h 12p | 4h | ⚠️ 80% |
| CDN Requests / Fast Data Transfer / Invocations | — | 1M / 100 GB / 1M | Chưa đỏ trong ảnh |

**Vì sao repo này đốt ISR Writes?** ([Vercel Pricing](https://vercel.com/pricing), [Hobby Plan docs](https://vercel.com/docs/plans/hobby); ISR write được tính theo **đơn vị 8 KB**, nên một trang 32 KB tốn 4 đơn vị):

- `src/app/page.tsx`: `revalidate = 21600` (6h)
- `src/app/book/[book]/page.tsx`, `src/app/read/[book]/[chapter]/page.tsx`: `revalidate = 43200` (12h), **`dynamicParams = true`** → mọi chương/crawler gọi đều render-on-demand rồi ghi vào durable ISR cache
- `src/app/library/**`, `src/app/search/page.tsx`: `revalidate = 86400` (24h)
- Mỗi lần `revalidate` hết hạn + bot/crawler ghé thăm → regenerate + ghi cache. Nội dung song ngữ Hebrew/Anh khá lớn nên mỗi trang tốn nhiều write-unit.
- `src/app/sitemap.ts` gọi `getIndex()` (~4–5 MB, vượt giới hạn 2 MB của Next Data Cache nên không cache được) → góp phần vào **Fast Origin Transfer**; các route proxy (`/api/audio-cantillation/stream`, `/api/verse-links`) cũng chuyển byte qua function/origin.

**Lưu ý quan trọng:** hạn mức áp dụng cho **toàn team/account**, không riêng project này. Ảnh có 6 project trên cùng account `minhtai0611` — xoá các project thừa (nếu không dùng) cũng giúp usage rớt nhanh hơn. Vercel Hobby **chỉ dùng cho mục đích cá nhân, phi thương mại**, không mua thêm quota được; khi vượt phải đợi usage trượt xuống dưới hạn rồi gửi yêu cầu mở lại tại `vercel.com/help` (có một lần unpause đặc biệt).

---

## 2. Sự thật về "miễn phí không giới hạn"

| Loại chi phí | Có "vô hạn free" không? | Giải pháp gần nhất |
| --- | --- | --- |
| Băng thông / request cho **file tĩnh** | ✅ Có (Cloudflare Pages/Workers static assets: unlimited requests & bandwidth, chỉ giới hạn build/file) | Static export + Cloudflare Pages (hoặc GitHub Pages + Cloudflare CDN) |
| **Compute / SSR / ISR / API** theo request | ❌ Không (mọi nhà đều có cap hoặc thu tiền) | VM Always Free Oracle (tính theo thời gian VM, **không** tính theo request/ISR) hoặc Workers Paid $5/tháng |
| **Postgres** | ❌ Không | Neon Free: 1 GB/project, 100 CU-giờ/tháng, 5 GB egress; hoặc Postgres cài ngay trên VM Oracle |
| ** cron / background job** | ❌ Không | GitHub Actions cron (miễn phí cho public repo) hoặc Cloudflare Cron Triggers |

> Kết luận: muốn **đúng nghĩa "không lo vượt hạn mức như Vercel"** thì chỉ có 2 hướng: **tĩnh hoá trang + CDN Cloudflare**, hoặc **tự chạy full-stack trên VM Always Free**. Các PaaS free khác (Netlify, Render, Deno Deploy…) đều có trần còn chặt hơn hoặc đang đóng cửa.

---

## 3. Bảng so sánh các nền tảng (số liệu tháng 12/2026)

| Nền tảng | Free có gì | Điểm giới hạn thật | Chạy được repo này? | Link |
| --- | --- | --- | --- | --- |
| **Cloudflare Pages** (static) | **Request & băng thông KHÔNG GIỚI HẠN**; 100 domain/project; preview unlimited | 500 build/tháng, 1 build đồng thời, 20.000 file/site, 25 MiB/file, timeout 20 phút | ✅ Sau khi `output: 'export'` + bỏ API động | [Pages limits](https://developers.cloudflare.com/pages/platform/limits/) |
| **Cloudflare Workers + OpenNext / vinext** | 100.000 req/ngày, **10 ms CPU/req**, 50 subrequest; **không tính egress**; R2 10 GB + 1M Class A/10M Class B ops (egress free), D1 5 GB, KV 1 GB | SSR Next.js dễ vượt 10 ms CPU; Paid **$5/tháng** = 10M req + 30M CPU-ms | ⚠️ Khả thi nhưng cần cấu hình R2/D1 + test CPU | [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) · [Pricing](https://developers.cloudflare.com/workers/platform/pricing/) · [R2 pricing](https://developers.cloudflare.com/r2/pricing/) · [OpenNext CF](https://opennextjs.org/cloudflare) |
| **GitHub Pages** | Free, public repo; custom domain + HTTPS | Site ≤ 1 GB; **soft** 100 GB/tháng, 10 build/giờ (bỏ qua nếu dùng Actions); **chỉ static** | ✅ Kết hợp static export; đặt Cloudflare CDN trước để neutral hoá 100 GB soft limit | [GitHub Pages limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) |
| **Oracle Cloud Always Free** | **2 OCPU + 12 GB RAM (Ampere A1)** + 2× AMD micro 1 GB/1/8 OCPU; 200 GB block storage; **10 TB egress/tháng**; 2 Autonomous DB | Cần thẻ tín dụng xác thực (không trừ tiền nếu không upgrade); hay "Out of capacity" khi tạo A1; có thể bị thu hồi VM nếu idle >7 ngày (CPU/mạng <20%); home region không đổi được | ✅✅ **Giữ nguyên 100% tính năng** (ISR, API routes, cron, Postgres) với cap cao nhất | [Always Free](https://www.oracle.com/cloud/free/) |
| **Tự host (PC / Raspberry Pi / VPS) + Cloudflare Tunnel** | Tunnel **miễn phí, không giới hạn băng thông**, không cần mở port, không cần IP tĩnh | Cần máy chạy 24/7 + domain trỏ DNS về Cloudflare; phụ thuộc điện/mạng nhà | ✅✅ Giữ nguyên full-stack, không cap request | [Zero Trust / Tunnel](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/) |
| **Google Cloud Run + Firebase Hosting** | Cloud Run: 2M req/tháng, 180k vCPU-giây, 360k GiB-giây; Firebase Spark: 10 GB transfer/tháng | Egress ngoài free ~$0.12/GB; không "unlimited" | ⚠️ Chạy full-stack được nhưng có cap | [Cloud Run pricing](https://cloud.google.com/run/pricing) |
| **Netlify Free (tài khoản mới)** | 300 credits/tháng ≈ **15 GB băng thông** hoặc ~20 production deploy | Hết credit → **tạm dừng toàn bộ site** | ❌ Còn chật hơn Vercel | [Netlify credits](https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/credit-based-pricing-plans/) |
| **Render Free** | 512 MB RAM, 0.1 CPU, 750 giờ instance/tháng, 5 GB băng thông | Ngủ sau 15 phút không traffic; free Postgres **hết hạn sau 30 ngày**; không khuyến khích production | ❌ Không phù hợp | [Render pricing](https://render.com/pricing) |
| **Fly.io / Railway / Koyeb** | Chỉ credit dùng thử / hạn mức nhỏ, không còn free vĩnh viễn | Hết credit là tính tiền | ❌ | — |
| **Deno Deploy** | Từng có 1M req/tháng | ⚠️ **Deno đang sáp nhập vào Cloudflare (10/2026), Deno Deploy sẽ đóng sau ~6 tháng** → không nên chọn | ❌ Tránh | [deno.com/blog/cloudflare](https://deno.com/blog/cloudflare) |
| **Neon Free** (chỉ DB) | 1 GB/project, 100 CU-giờ/tháng, 5 GB egress, scale-to-zero | Vượt CU/egress → suspend compute tới chu kỳ sau | ✅ Dùng chung với mọi phương án trên | [Neon plans](https://neon.com/docs/introduction/plans) |

---

## 4. Xếp hạng phương án cho riêng repo Sifria

### 🥇 Phương án A — Static export → Cloudflare Pages (+ GitHub Pages làm bản dự phòng)
**Phù hợp nhất nếu mục tiêu là "không bao giờ bị pause vì ISR/CPU/Origin Transfer".**

- Toàn bộ HTML được sinh lúc build, phục vụ trực tiếp từ edge Cloudflare: **0 ISR write, 0 function CPU, băng thông không giới hạn**.
- Repo hiện đã prerender sẵn `POPULAR_BOOKS` = **382 chương** (`50+40+27+36+34+150+8+4+5+12+10+6`) + 12 trang `/book` + vài trang category → **~420 file**, thoải mái trong giới hạn 20.000 file của Cloudflare Pages.
- Build từ GitHub Actions (đã có `.github/workflows/ci.yml`) hoặc tự động trên Cloudflare Pages; mỗi lần push chỉ tốn 1/500 build/tháng.
- **Đánh đổi:** mất ISR on-demand cho toàn bộ ~thousands đầu sách ngoài `POPULAR_BOOKS` và mất các API route động (`/api/progress/sync`, `/api/verse-links`, `/api/audio-cantillation/stream`, `/api/cron/sync`). Có thể giữ lại phần động bằng một Worker nhỏ riêng hoặc chuyển sang Phương án B/C.

### 🥈 Phương án B — Oracle Cloud Always Free (full-stack, "unlimited" thực tế nhất)
**Phù hợp nhất nếu muốn giữ nguyên 100% tính năng hiện tại mà không trả tiền.**

- Chạy `next start` (standalone) + PostgreSQL local + `cloudflared` (Cloudflare Tunnel) trên **1 VM Ampere A1 (2 OCPU / 12 GB RAM / 200 GB disk / 10 TB egress/tháng)**.
- Không còn khái niệm "ISR Writes / Fast Origin Transfer / Active CPU" — chỉ bị giới hạn bởi chính VM (mà 2 OCPU + 12 GB là quá dư cho site này).
- Cron đồng bộ (`vercel.json` có `/api/cron/sync` mỗi thứ 2 lúc 03:00) chuyển sang `cron` hệ thống hoặc GitHub Actions cron gọi URL qua Tunnel.
- `DATABASE_URL` trỏ vào Postgres nội bộ → không còn phụ thuộc Neon 1 GB.
- **Rủi ro:** tạo A1 free thường "Out of capacity" (thử lại giờ thấp điểm / AD khác / shape 1 OCPU+6 GB); VM idle có thể bị Oracle thu hồi → cần cron ping nhẹ + backup định kỳ.

### 🥉 Phương án C — Cloudflare Workers + `@opennextjs/cloudflare` (hoặc `vinext`)
- Giữ gần như toàn bộ Next.js App Router (SSR, ISR, Route Handlers) ngay trên edge, **băng thông egress free**, ISR cache để **R2 (10 GB free)**, tag/queue để **D1 / Durable Objects**, Postgres vẫn dùng **Neon Free**.
- **Cạm bẫy:** Workers Free chỉ **100.000 req/ngày + 10 ms CPU/req + 50 subrequest**; một trang SSR gọi Sefaria + DB có thể vượt 10 ms CPU → lỗi 1102. Nếu vượt, **$5/tháng** (Workers Paid) cho 10M req + 30M CPU-ms vẫn rẻ hơn Vercel Pro ($20/tháng) và không có cap ISR writes.
- Lưu ý thêm: `next.config.ts` `headers()` không áp dụng cho static assets trên CF → phải viết `public/_headers`; cần `open-next.config.ts` + `wrangler.jsonc` + `nodejs_compat`.

### Phương án D — GitHub Pages + Cloudflare CDN (tương tự A nhưng dùng GitHub làm origin)
- Miễn phí tuyệt đối cho public repo, tích hợp thẳng với CI hiện có.
- GitHub Pages có soft limit 100 GB/tháng; đặt thêm zone Cloudflare (Free) phía trước để cache hầu hết traffic → thực tế không còn lo băng thông.

### Phương án E — Giữ Vercel nhưng sửa nguyên nhân (nếu chỉ muốn cứu project)
Chỉ cần kéo **ISR Writes xuống < 200K** và **Fast Origin Transfer xuống < 10 GB** trong cửa sổ 30 ngày:

| Việc cần làm | Tác động |
| --- | --- |
| Nâng `revalidate` lên `86400`–`604800` (24h–7 ngày) hoặc `revalidate = false` cho `/read/[book]/[chapter]` (nội dung Kinh Văn gần như không đổi) + chỉ `revalidatePath` khi có cập nhật | Giảm ISR writes 6–20× |
| Đặt `dynamicParams = false` hoặc giới hạn `generateStaticParams()` trong `POPULAR_BOOKS` | Chặn crawler sinh hàng ngàn trang on-demand |
| Cache tĩnh `/sitemap.xml` (bỏ fetch `getIndex()` 4–5 MB mỗi lần regenerate) | Giảm mạnh Fast Origin Transfer |
| Xoá các project Vercel không còn dùng trên cùng account | Usage account-wide giảm ngay |
| Chuyển proxy audio / cron sang nơi khác, hoặc tăng `Cache-Control` | Giảm Fast Origin Transfer & Active CPU |

Sau khi biểu đồ 30-day trượt xuống dưới hạn → `vercel.com/help` → yêu cầu unpause.

---

## 5. Những điểm trong code cần sửa khi đổi host

| File | Vấn đề | Cách xử lý |
| --- | --- | --- |
| `src/db/index.ts` | `throw new Error("DATABASE_URL is required")` **ngay khi import** → build static hoặc chạy không DB sẽ fail | Đổi thành optional pool (`process.env.DATABASE_URL ? new Pool(...) : null`), để các caller fallback sang Sefaria API |
| `src/lib/library-db.ts`, `src/lib/sefaria.ts`, `src/lib/sync-catalog.ts` | Gọi `db` trực tiếp | Thêm nhánh `if (!db) return null` → fallback `getIndex()` như thiết kế hiện tại |
| `next.config.ts` | `headers()` (CSP/HSTS…) bị bỏ qua với static export và static assets trên Cloudflare | Với static export: `output: "export"`, `images: { unoptimized: true }`, chuyển header sang `public/_headers` |
| `src/app/**/page.tsx` | `export const revalidate` + `dynamicParams = true` | Xoá `revalidate`, đặt `dynamicParams = false`, mở rộng `generateStaticParams()` theo tập trang muốn publish |
| `src/app/api/**` | 6 route handler dùng Request / Range / DB / cron → không chạy được trong static export | Giữ bằng VM/Workers, hoặc thay bằng fetch trực tiếp Sefaria từ client (cần kiểm tra CORS của Sefaria), đồng thời bỏ/sửa `media-src 'self'` trong CSP nếu bỏ proxy audio |
| `vercel.json` | `installCommand` + `crons` là riêng Vercel | Thay bằng GitHub Actions cron / cron trên VM / Cloudflare Cron Triggers |
| `src/lib/site.ts` | Đọc `VERCEL_PROJECT_PRODUCTION_URL` | Set `NEXT_PUBLIC_SITE_URL=https://<domain-mới>` (đã hỗ trợ sẵn); cập nhật `homepageUrl` trên GitHub |

---

## 6. "Không giới hạn các cách để đưa repo này public"

### 6.1 Công khai **mã nguồn** trên GitHub — hiện trạng: ĐÃ PUBLIC ✅

Kiểm tra tại thời điểm viết báo cáo: `gh api repos/minhtai0611/israeli-inspired-3d-book-website --jq .visibility` → **`public`**, quyền `ADMIN`.

Mọi cách để kiểm tra / đổi visibility (nếu sau này chuyển private rồi muốn public lại):

1. **GitHub Web UI:** repo → `Settings` → `General` → `Danger Zone` → **Change visibility** → *Change to public* → xác nhận.
2. **GitHub CLI (`gh`):**
   ```bash
   gh repo edit minhtai0611/israeli-inspired-3d-book-website \
     --visibility public --accept-visibility-change-consequences
   gh repo view minhtai0611/israeli-inspired-3d-book-website --json visibility
   ```
3. **REST API:** `PATCH /repos/{owner}/{repo}` với body `{"visibility":"public"}` (dùng `gh api -X PATCH ... -f visibility=public` hoặc curl kèm token).
4. **GraphQL API:** mutation `updateRepository(input: {repositoryId: "...", visibility: PUBLIC})`.
5. **Tạo repo public mới rồi push lại:** `gh repo create ten-moi --public --source=. --remote=origin --push` (hoặc `git remote add` + `git push -u origin <branch>`).
6. **Fork / Import / Mirror** sang public repo khác: GitHub *Import a repository*, `git clone --mirror` + `git push --mirror`, hoặc mirror sang **GitLab / Codeberg / Bitbucket / Gitea / SourceHut** rồi đặt public ở đó.
7. **Xuất bản nội dung repo ra website public:** GitHub Pages, Cloudflare Pages, v.v. (xem 6.2).

> ⚠️ Trước khi public: `.env*` đã nằm trong `.gitignore`, nhưng hãy quét lịch sử commit (`gitleaks` / `trufflehog`) và **xoay/đổi mọi credential từng đưa vào code**; đổi visibility có thể làm mất fork/star, tắt rulesets và lộ cả Actions logs.

### 6.2 Công khai **website** (đưa repo lên internet cho người khác truy cập) — mọi cách

| # | Cách | URL public (ví dụ) | Giữ được tính năng động? | Free vô hạn? |
| --- | --- | --- | --- | --- |
| 1 | Cloudflare Pages (static export) | `https://<project>.pages.dev` + custom domain | Không (trừ Worker phụ) | ✅ Băng thông/request |
| 2 | GitHub Pages (từ public repo + Actions) | `https://minhtai0611.github.io/<repo>/` | Không | Gần ✅ (kèm CF CDN) |
| 3 | GitLab Pages / Codeberg Pages | `*.gitlab.io` / `*.codeberg.page` | Không | Có hạn mức nhỏ hơn |
| 4 | Oracle Always Free VM + Cloudflare Tunnel | custom domain qua CF | ✅ 100% | ✅ 10 TB/tháng |
| 5 | Máy nhà / Raspberry Pi + Cloudflare Tunnel | custom domain qua CF | ✅ 100% | ✅ Không cap tunnel |
| 6 | Cloudflare Workers (OpenNext/vinext) + R2/D1 + Neon | `*.workers.dev` + custom domain | ✅ Gần 100% | 100k req/ngày ($5/tháng nếu hơn) |
| 7 | Google Cloud Run / Firebase Hosting | `*.run.app` / `*.web.app` | ✅ | Có cap |
| 8 | Netlify / Render | `*.netlify.app` / `*.onrender.com` | ✅ | ❌ Chật hơn Vercel |
| 9 | Vercel (sửa ISR + xoá project thừa rồi unpause) | `*.vercel.app` | ✅ 100% | Có cap Hobby |
| 10 | Tự mua VPS rẻ (~$3–5/tháng) + Docker + Caddy | custom domain | ✅ 100% | Không free nhưng không cap |

---

## 7. Kế hoạch đề xuất (3 bước)

1. **Ngay hôm nay (không tốn tiền):** xoá các project Vercel thừa trên account; nâng `revalidate` lên ≥ 7 ngày cho `/read/**` và `/book/**`, tĩnh hoá sitemap; cập nhật `NEXT_PUBLIC_SITE_URL` nếu đổi domain. Nếu muốn cứu Vercel, chờ 30-day usage tụt rồi unpause.
2. **Triển khai song song (tự do vĩnh viễn):** làm `output: 'export'` cho tập `POPULAR_BOOKS` (382 chương) → đẩy lên **Cloudflare Pages** (unlimited static bandwidth, 0 ISR write) và/hoặc **GitHub Pages**. Cấu hình `public/_headers` để giữ nguyên CSP/HSTS.
3. **Nếu cần lại toàn bộ catalog + progress sync + cron:** chuyển full-stack sang **Oracle Always Free VM + Postgres local + Cloudflare Tunnel** (hoặc **Cloudflare Workers Paid $5/tháng** nếu muốn không quản lý server). Cả hai đều rẻ hơn và ít cap hơn Vercel Pro $20/tháng.

---

## 8. Nguồn tham khảo chính

- [Vercel Hobby Plan limits](https://vercel.com/docs/plans/hobby) · [Vercel Pricing](https://vercel.com/pricing) · [Vercel Hobby paused guide (11/2026)](https://selfmadenewbie.com/vercel-hobby-paused/)
- [Cloudflare Workers limits](https://developers.cloudflare.com/workers/platform/limits/) · [Workers Pricing](https://developers.cloudflare.com/workers/platform/pricing/) · [Pages limits](https://developers.cloudflare.com/pages/platform/limits/) · [R2 Pricing](https://developers.cloudflare.com/r2/pricing/)
- [GitHub Pages limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) · [Change repository visibility](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/managing-repository-settings/setting-repository-visibility)
- [Oracle Cloud Always Free](https://www.oracle.com/cloud/free/) · [Always Free limits breakdown (12/2026)](https://startupcredits.fyi/blog/oracle-cloud-free-tier/)
- [Next.js Static Exports docs](https://nextjs.org/docs/app/guides/static-exports) · [OpenNext Cloudflare](https://opennextjs.org/cloudflare)
- [Neon plans](https://neon.com/docs/introduction/plans) · [Netlify credit pricing](https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/credit-based-pricing-plans/) · [Render pricing](https://render.com/pricing)

---

## 9. Kết quả thực nghiệm (cập nhật 31/12/2026)

Phương án A đã được **dựng và build thật** trên CI, không chỉ trên giấy:

| Hạng mục | Kết quả |
| --- | --- |
| Workflow | `.github/workflows/static-export.yml` — build + upload artifact + deploy Cloudflare Pages (khi có secret) |
| Build | ✅ thành công: **2.899 file, 415 trang HTML, 382 trang `/read`, 112 MB** (382 chương + 12 mục lục + 14 bộ sưu tập + OG image + sitemap) |
| Thời gian build | ~9 phút (2 worker, throttle Sefaria để không bị `429`) |
| Lỗi đã gặp và đã sửa | `dynamic`/`dynamicParams`/`generateStaticParams` bắt buộc với `output: "export"`; Sefaria `429` khi prerender song song; timeout bị tính cả lúc request còn xếp hàng; `DATABASE_URL` bắt buộc làm crash build |
| Giới hạn còn lại | Chỉ phục vụ những chương đã prerender — deep link ngoài 382 chương 404; không có bình luận/audio/sync server; tìm toàn văn cần server vì Sefaria không mở CORS |

→ Chi tiết & cách deploy: [`docs/static-export-vi.md`](./static-export-vi.md)
→ Bản full-stack giữ 100% tính năng: [`docs/self-hosting-vi.md`](./self-hosting-vi.md) + `deploy/`
