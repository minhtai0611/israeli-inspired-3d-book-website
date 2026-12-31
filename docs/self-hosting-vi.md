# Phương án B — Self-host full-stack (Oracle Cloud Always Free · VPS · máy nhà)

> Dùng khi bạn muốn **giữ 100% tính năng** (ISR on-demand cho toàn bộ catalog, drawer bình luận, audio proxy, đồng bộ tiến độ, cron) mà **không có hạn mức kiểu Vercel** (không ISR write, không Fast Origin Transfer, không Active CPU).

Bộ file đi kèm: `deploy/Dockerfile`, `deploy/docker-compose.yml`, `deploy/Caddyfile`, `deploy/.env.example`, `.dockerignore`.

---

## 1. Vì sao B giữ được mọi thứ

| Trên Vercel | Trên VM tự host |
| --- | --- |
| ISR (`revalidate`) ghi vào cache của Vercel → tính **ISR writes** | ISR ghi vào đĩa của VM → không ai đếm |
| Function CPU 4h/tháng | CPU của VM, 24/7 |
| Fast Origin Transfer 10 GB | 10 TB egress/tháng (Oracle Always Free) |
| Postgres Neon 1 GB + 100 CU-h | Postgres ngay trong Docker, đĩa 200 GB |
| Cron của `vercel.json` | `cron` hệ thống hoặc GitHub Actions gọi `/api/cron/sync` |

Code **không phải sửa** — chỉ build với `BUILD_STANDALONE=1` (đã thêm vào `next.config.ts`).

## 2. Oracle Cloud Always Free — các bước

1. **Tạo tài khoản** tại <https://www.oracle.com/cloud/free/>. Cần thẻ để xác thực (không bị trừ tiền trừ khi bạn tự nâng cấp lên Pay As You Go). Chọn **home region** kỹ — không đổi được về sau (nên chọn Singapore để gần Việt Nam).
2. **Tạo VM**: Compute → Instances → Create.
   - Shape: **Ampere A1.Flex**, 2 OCPU / 12 GB RAM (toàn bộ quota Always Free A1), hoặc **VM.Standard.E2.1.Micro** (1 GB) nếu A1 hết chỗ.
   - Image: **Ubuntu 24.04** hoặc Oracle Linux 9.
   - Lưu private key SSH.
   - ⚠️ A1 thường báo *"Out of capacity"*: thử lại vào giờ thấp điểm, đổi Availability Domain, hoặc khởi đầu bằng 1 OCPU/6 GB rồi nâng sau.
3. **Mở port** (chỉ cần nếu không dùng Cloudflare Tunnel): VCN → Security List → thêm Ingress TCP 80, 443. Nếu dùng Oracle Linux còn phải mở `firewalld`:
   ```bash
   sudo firewall-cmd --permanent --add-service=http --add-service=https && sudo firewall-cmd --reload
   ```
4. **Cài Docker** trên VM:
   ```bash
   curl -fsSL https://get.docker.com | sudo sh
   sudo usermod -aG docker "$USER" && newgrp docker
   ```
5. **Lấy code + cấu hình**:
   ```bash
   git clone https://github.com/minhtai0611/israeli-inspired-3d-book-website.git sifria
   cd sifria
   cp deploy/.env.example deploy/.env
   $EDITOR deploy/.env     # POSTGRES_PASSWORD, SITE_URL, SITE_DOMAIN
   ```
6. **Chạy**:
   ```bash
   docker compose -f deploy/docker-compose.yml up -d --build
   docker compose -f deploy/docker-compose.yml logs -f app
   ```
   Caddy tự xin chứng chỉ Let's Encrypt cho `SITE_DOMAIN` (trỏ DNS A record về IP công khai của VM trước đó).
7. **Nạp catalog vào Postgres** (một lần, ~30–60 phút vì phải gọi Sefaria cho từng sách).
   Cách gọn nhất là chạy từ máy bạn, trỏ `DATABASE_URL` vào VM — tạm mở port 5432 trong
   Security List, chạy xong thì đóng lại:
   ```bash
   # trên VM: mở tạm port 5432 trong Security List + firewall
   export DATABASE_URL='postgresql://sifria:PASS@IP_VM:5432/sifria'
   npm run db:push        # tạo bảng từ drizzle/
   npm run sync:sefaria   # dò + nạp toàn bộ catalog
   ```
   Không nạp cũng **không sao**: site tự fallback sang Sefaria live (chỉ chậm hơn ở lần đầu
   mỗi trang, vì `src/lib/sefaria.ts` đã thiết kế đúng cho trường hợp này).
8. **Cron đồng bộ hằng tuần** — thay `vercel.json`:
   ```bash
   # crontab -e  (chạy mỗi thứ Hai 03:00)
   0 3 * * 1 curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://sifria.example.com/api/cron/sync >/dev/null
   ```
   hoặc dùng GitHub Actions (repo đã có sẵn CI, thêm 1 job `schedule: cron: "0 3 * * 1"` gọi URL).
9. **Sao lưu**: `docker compose exec db pg_dump -U sifria sifria | gzip > backup-$(date +%F).sql.gz` (đưa lên R2 10 GB free hoặc bất kỳ đâu).
10. **Cập nhật**: `git pull && docker compose -f deploy/docker-compose.yml up -d --build`.

## 3. Chống bị Oracle thu hồi VM (rất quan trọng)

Oracle có quyền thu hồi instance **Always Free** nếu 7 ngày liền CPU/mạng ở mức thấp (<20%), và với A1 cả bộ nhớ (<20%). Site có traffic thật thường không sao, nhưng để chắc:

- Bật cron nhẹ mỗi 5 phút gọi `/api/health` từ **ngoài** VM (ví dụ GitHub Actions `schedule` hoặc UptimeRobot free 5 phút) → tạo network + CPU nhỏ.
- Thỉnh thoảng chạy `stress-ng --cpu 1 --timeout 60s` hoặc job nén log hằng ngày — đủ để không bị coi là "idle".
- Giữ snapshot/backup sẵn; nếu bị thu hồi, tạo VM mới và restore.

## 4. Khi nào dùng Cloudflare Tunnel thay vì mở port

- Máy nhà / CGNAT / IP động → **bắt buộc**: `--profile tunnel` với `TUNNEL_TOKEN` (Zero Trust → Networks → Tunnels; free, **không giới hạn băng thông**).
- Trên VM có IP công khai: vẫn nên đặt Cloudflare (free) trước Caddy để được CDN + WAF + cache, giảm tải egress.

## 5. So sánh nhanh A vs B

| | A — Static export (Cloudflare Pages) | B — Self-host full-stack |
| --- | --- | --- |
| Công sức | Đã xong, chỉ cần 2 secret | ~30 phút dựng VM + 30–60 phút sync catalog |
| Tính năng | 12 sách / 382 chương, không bình luận/audio/sync | **100%** |
| Hạn mức | Băng thông không giới hạn, 500 build/tháng, 20k file | 10 TB egress/tháng, 200 GB đĩa, CPU/RAM của VM |
| Rủi ro | Không | VM bị thu hồi nếu idle; A1 hay hết capacity |
| Chi phí | 0đ | 0đ (Oracle) hoặc ~$4–6/tháng (VPS) |

> Khuyến nghị: chạy **A** ngay (miễn phí, không rủi ro, đã xanh) để có một bản public ổn định, đồng thời dựng **B** làm bản đầy đủ. Hai bản có thể chạy song song trên hai domain.
