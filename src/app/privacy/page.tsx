import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Chính sách quyền riêng tư — Sifria",
  description:
    "Sifria thu thập dữ liệu gì (gần như không có), cách dùng mã định danh ẩn danh để lưu tiến độ đọc, bên cung cấp nội dung Sefaria Open API, và cách yêu cầu xóa dữ liệu.",
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6 lg:px-8">
      <p className="text-xs uppercase tracking-[0.3em] text-[#d4af37]">סִפְרִיָּה · Riêng tư</p>
      <h1 className="mt-3 font-display text-4xl sm:text-5xl">
        Chính sách <span className="text-gradient-gold">quyền riêng tư</span>
      </h1>
      <p className="mt-3 text-sm text-parchment/60">Cập nhật lần cuối: 30/11/2026</p>

      <div className="glass mt-8 space-y-6 rounded-3xl p-7 font-serif leading-relaxed text-parchment/85 sm:p-9">
        <section>
          <h2 className="font-display text-2xl text-parchment">1. Dữ liệu chúng tôi thu thập</h2>
          <p className="mt-2">
            Sifria không yêu cầu đăng ký tài khoản, không hỏi tên, email, số điện thoại hay vị trí.
            Trình duyệt của bạn lưu một <strong>mã định danh ẩn danh</strong> (UUID ngẫu nhiên) trong
            <code> localStorage</code> để ghi nhớ tiến độ đọc (cuốn sách và chương bạn quay lại đọc
            gần nhất). Mã này không được gắn với bất kỳ thông tin cá nhân nào và chỉ tồn tại trên
            thiết bị của bạn, trừ khi trình đọc đồng bộ lên máy chủ — khi đó chúng tôi lưu: mã UUID
            ẩn danh, tên sách (tiếng Anh theo Sefaria), chương/đoạn, và thời điểm đọc.
          </p>
        </section>
        <section>
          <h2 className="font-display text-2xl text-parchment">2. Dữ liệu chúng tôi KHÔNG thu thập</h2>
          <ul className="mt-2 list-disc space-y-1 pl-6">
            <li>Không có quảng cáo, không mạng quảng cáo, không SDK theo dõi.</li>
            <li>Không bán, không cho thuê, không chia sẻ dữ liệu người dùng cho bên thứ ba.</li>
            <li>Không theo dõi vị trí, danh bạ, ảnh, micro hay camera.</li>
            <li>Không dùng cookie phân tích bên thứ ba.</li>
          </ul>
        </section>
        <section>
          <h2 className="font-display text-2xl text-parchment">3. Bên thứ ba cung cấp nội dung</h2>
          <p className="mt-2">
            Toàn văn sách được lấy từ{" "}
            <a className="text-[#d4af37] underline underline-offset-2" href="https://www.sefaria.org" target="_blank" rel="noopener noreferrer">
              Sefaria Open API
            </a>{" "}
            (các máy chủ của Sefaria, một dự án phi lợi nhuận). Âm thanh cantillation (PocketTorah)
            được phát qua kết nối cùng nguồn gốc (<code>/api/audio-cantillation/stream</code>) tới kho
            lưu trữ GitHub. Máy chủ của chúng tôi (Vercel) có thể ghi log HTTP tiêu chuẩn (địa chỉ IP,
            user-agent) trong thời gian ngắn phục vụ vận hành — xem chính sách của Vercel.
            Phông chữ được tự lưu trữ cùng trang, không gửi yêu cầu tới Google Fonts.
          </p>
        </section>
        <section>
          <h2 className="font-display text-2xl text-parchment">4. Quyền của bạn</h2>
          <p className="mt-2">
            Bạn có thể xóa toàn bộ dữ liệu trên máy ngay lập tức bằng cách xóa dữ liệu duyệt web
            (trang web/ứng dụng → “Xóa dữ liệu trang web”). Dữ liệu tiến độ lưu trên máy chủ gắn với
            UUID ẩn danh và không thể được liên kết ngược với bạn; để yêu cầu xóa theo UUID, hãy gửi
            yêu cầu kèm UUID của bạn (xuất hiện trong localStorage với khóa{" "}
            <code>sifria:client-id</code>) qua{" "}
            <a
              className="text-[#d4af37] underline underline-offset-2"
              href="https://github.com/minhtai0611/israeli-inspired-3d-book-website/issues"
              target="_blank"
              rel="noopener noreferrer"
            >
              kênh GitHub Issues
            </a>
            .
          </p>
        </section>
        <section>
          <h2 className="font-display text-2xl text-parchment">5. Trẻ em</h2>
          <p className="mt-2">
            Sifria là thư viện sách tôn giáo mở, không hướng đến trẻ em dưới 13 tuổi và không cố ý
            thu thập dữ liệu của trẻ em.
          </p>
        </section>
        <section>
          <h2 className="font-display text-2xl text-parchment">6. Thay đổi chính sách</h2>
          <p className="mt-2">
            Mọi thay đổi sẽ được đăng tại trang này với ngày cập nhật mới. Việc tiếp tục đọc đồng nghĩa
            với việc bạn chấp nhận phiên bản hiện hành.
          </p>
        </section>
      </div>

      <p className="mt-8 text-center text-sm text-parchment/60">
        English summary: Sifria collects no account data. Reading progress is stored against an
        anonymous on-device UUID and (server-side) only that UUID plus book/chapter/timestamps. No
        ads, no tracking SDKs, no data sales. Clear site data to erase everything locally; open a
        GitHub issue with your UUID to request server-side deletion.
      </p>

      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link href="/library" className="btn-gold">Về thư viện</Link>
        <Link href="/about" className="btn-outline">Về Sifria</Link>
      </div>
    </div>
  );
}
