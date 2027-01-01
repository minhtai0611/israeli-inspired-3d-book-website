# Tạo 2 secret Cloudflare cho GitHub Actions

Cần đúng 2 secret cho repo `minhtai0611/israeli-inspired-3d-book-website`:

| Secret | Là gì | Lấy ở đâu |
| --- | --- | --- |
| `CLOUDFLARE_API_TOKEN` | Token API đã scope, chỉ có quyền **Cloudflare Pages: Edit** | Cloudflare dashboard → API tokens |
| `CLOUDFLARE_ACCOUNT_ID` | ID tài khoản Cloudflare (32 ký tự hex) | Cloudflare dashboard → Workers & Pages (hoặc URL) |

> Nếu bạn chỉ muốn **thấy site chạy ngay** mà không tạo secret: xem mục 0.

---

## 0. Cách nhanh nhất — deploy từ máy bạn, không cần secret

```bash
cd /đường/dẫn/israeli-inspired-3d-book-website
git pull

npx npm@10 ci                              # đúng npm 10 (xem README)
npx wrangler@4 login                       # mở trình duyệt, bấm Allow
STATIC_EXPORT=1 npm run build:static       # ~5-10 phút, cần mạng
npx wrangler@4 pages deploy out --project-name=sifria
```

Kết quả: `https://sifria.pages.dev`. Lần đầu wrangler sẽ hỏi có tạo project không → chọn **Yes**.
Cách này dùng OAuth của bạn nên **không cần token**, nhưng mỗi lần deploy phải chạy tay trên máy.
Khi nào muốn tự động hoá thì làm tiếp mục 1–4.

---

## 1. Tạo Pages project (30 giây)

1. Vào <https://dash.cloudflare.com> → đăng nhập (tạo tài khoản free nếu chưa có).
2. Menu trái → **Workers & Pages** → **Create** → tab **Pages** → **Upload assets** (Direct Upload).
3. Đặt tên project: **`sifria`** — nếu Cloudflare báo tên đã bị dùng (tên `*.pages.dev` là duy nhất toàn cầu), đặt tên khác rồi khai báo biến repo:
   ```bash
   gh variable set CF_PAGES_PROJECT --body sifria-israel
   ```
   Workflow có bước *Ensure the Pages project exists* nên bạn cũng có thể **bỏ hẳn** bước tạo project thủ công này — nó sẽ tự tạo ở lần chạy đầu.
4. **Create project** → bỏ qua bước upload file (workflow sẽ upload hộ) → **Close**.
5. Nếu bạn đã chạy mục 0 thì project đã tồn tại, bỏ qua bước này.

## 2. Lấy Account ID

Cách 1 — nhìn thanh địa chỉ: `https://dash.cloudflare.com/**a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6**/workers-and-pages`
→ 32 ký tự đó chính là Account ID.

Cách 2 — trong trang **Workers & Pages**, cột thông tin bên phải có dòng **Account ID** kèm nút copy.

Cách 3 — bằng CLI, nếu đã `wrangler login`:
```bash
npx wrangler@4 whoami        # in ra Account ID + email + quyền của token
```

## 3. Tạo API token

Giao diện Cloudflare đã đổi (11/2026). Đường đi hiện tại:

> **Nếu bạn thấy một danh sách kiểu "Edit Cloudflare Workers — 13 permissions / Read all resources — 179 permissions / …"**: đó là **bước chọn template**, không phải "Policies". Bấm **Edit Cloudflare Workers** — template này **đã bao gồm `Cloudflare Pages: Edit`** — rồi **Continue to summary** → **Create token** là xong. Bỏ qua phần Policies bên dưới.
>
> **Nếu bạn muốn token tối thiểu (chỉ Pages)**: ở bước đó chọn **Start from scratch** (hoặc "Create custom token"), rồi ở dòng policy bấm ô **Choose a permission** → gõ `Pages` vào ô tìm kiếm → **tick** dòng **Cloudflare Pages → Edit**. Dòng chữ đỏ *"Choose a permission"* chỉ có nghĩa là bạn **chưa tick** quyền nào, không phải lỗi hệ thống.

Chi tiết đầy đủ (nếu dashboard của bạn hiện dạng policy):

1. <https://dash.cloudflare.com> → góc trên phải bấm avatar → **User settings** (hoặc *My Profile*) → **API credentials** → tab **API tokens**.
2. Bấm **Create token**.
3. Chọn **Start from scratch** (đừng dùng template *Edit Cloudflare Workers*, nó thừa quyền).
4. **Token name**: `sifria-pages-deploy`.
5. **Policies** → **Start with an Account policy** → phần permissions bấm ô tìm kiếm, gõ `Pages`, tick:

   | Resource | Permission |
   | --- | --- |
   | **Cloudflare Pages** | **Edit** |

   (Chỉ cần đúng 1 dòng này. Nếu sau này muốn gắn domain riêng qua API thì thêm `Zone → DNS → Edit`.)
6. **Include** → chọn **All accounts** (hoặc *Specific account* → chọn account `minhtai0611`).
7. **Token expiration**: chọn *No expiration* cho CI, hoặc 1 năm rồi nhớ rotate.
8. **Continue to summary** → **Create token** → **copy ngay** giá trị token (Cloudflare chỉ hiện **một lần**, không xem lại được).

> Đường đi cũ (nếu dashboard của bạn chưa đổi): **My Profile → API Tokens → Create Token → Create Custom Token → Get started → Permissions: Account · Cloudflare Pages · Edit → Continue to summary → Create Token**. Kết quả như nhau.

## 4. Lưu vào GitHub Secrets

Tại thư mục repo, chạy (dán token khi được hỏi — **đừng** dùng `--body` để khỏi nằm trong shell history):

```bash
gh auth status                                        # phải là minhtai0611
gh secret set CLOUDFLARE_API_TOKEN                    # dán token ở mục 3
gh secret set CLOUDFLARE_ACCOUNT_ID --body "0226e6a2a296cff17beb63f2b0de0248"   # account ID của bạn
gh secret list                                        # kiểm tra: thấy đủ 2 dòng
```

Hoặc làm trên web: repo → **Settings → Secrets and variables → Actions → New repository secret**, tạo đúng 2 secret với tên y như trên.

Kiểm tra token hợp lệ trước khi chạy CI (tuỳ chọn, cần `jq`):

```bash
export CLOUDFLARE_API_TOKEN='dán-token-vào-đây'
curl -s https://api.cloudflare.com/client/v4/accounts \
  -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" | jq '.success, .result[].id'
# success: true  →  token OK, và dòng ID in ra chính là CLOUDFLARE_ACCOUNT_ID
```

## 5. Deploy

```bash
gh workflow run static-export.yml --ref arena/648c2644-israeli-inspired-3d-book-websi
gh run watch             # theo dõi tới khi xanh
```

Khi xanh, bước **Deploy to Cloudflare Pages** sẽ in ra URL dạng
`https://<hash>.sifria.pages.dev` và site chính thức ở **https://sifria.pages.dev**.

Từ đó về sau: mỗi lần push lên các nhánh được khai báo trong `on.push.branches` sẽ tự build + deploy; bản của nhánh không phải `master` là *preview deployment* (URL riêng, không đè production).

## 6. Sau khi có site

- **Gắn domain riêng**: Pages project → **Custom domains** → *Set up a domain* → làm theo hướng dẫn DNS (miễn phí, tự có HTTPS).
- **Cập nhật URL chuẩn**: đặt biến `NEXT_PUBLIC_SITE_URL` trong workflow thành domain của bạn (hiện đang là `https://sifria.pages.dev`) rồi deploy lại — biến này quyết định canonical, sitemap và OG URL.
- **Tắt deploy tự động** nếu không muốn: xoá nhánh `arena/**` khỏi `on.push.branches` trong workflow.

## 7. Xử lý sự cố

| Triệu chứng | Nguyên nhân & cách sửa |
| --- | --- |
| Bước deploy bị **skip** | Thiếu 1 trong 2 secret. `gh secret list` phải thấy cả hai. |
| `Authentication error [code: 10000]` | Token sai/hết hạn/không đúng account → tạo token mới, cập nhật secret. |
| `Project not found` | Project `sifria` chưa tạo, hoặc `CF_PAGES_PROJECT` trong workflow khác tên project thật. |
| `A project with this name already exists` | Tên `sifria` đã bị người khác dùng trên Cloudflare → đổi `CF_PAGES_PROJECT` (ví dụ `sifria-israel`) và tạo lại project. |
| Site mở lên **trắng trang** | Kiểm tra `public/_headers` không chặn nhầm; xem Console trình duyệt. CSP được sinh tự động từ `next.config.ts`. |
| Trang `/read/...` ngoài 12 sách ra **404** | Đúng như thiết kế của bản tĩnh — xem `docs/static-export-vi.md` mục 2. Muốn full catalog thì dùng `docs/self-hosting-vi.md`. |
| Build báo `429` từ Sefaria | Sefaria rate-limit theo IP runner. Chạy lại workflow; nếu lặp lại, giảm `SEFARIA_MAX_INFLIGHT` (mặc định 3) hoặc `BUILD_WORKERS` trong `next.config.ts` xuống 1. |

## 8. Bảo mật

- Token chỉ có **Pages: Edit** → nếu lộ, thiệt hại tối đa là deploy đè site này, không đụng được DNS/domain/tiền.
- Bật **2FA** cho tài khoản Cloudflare (User settings → Authentication).
- Không bao giờ dán token vào chat/commit; muốn đổi thì **Roll/Delete** token cũ trong dashboard rồi `gh secret set` lại.
- Repo này **đang public**, nên secret chỉ nằm trong GitHub Secrets (đã mã hoá) — không nằm trong file nào của repo.
