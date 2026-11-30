# GOOGLE PLAY CHECKLIST — Sifria (com.sifria.app)

**Prepared:** 2026-11-30 · **Status:** release package **ready for manual upload**; Play Console
access, legal declarations and publication are **owner-only** actions and have *not* been taken.

---

## A. Store listing — copy deck (Vietnamese-first, English provided)

**App title** (≤ 30 chars): `Sifria — Ánh Sáng Cổ Thư` *(25 chars)*
**Short description** (≤ 80 chars):
`Đọc Torah, Talmud, Kabbalah, Thi Thiên song ngữ Hebrew–Anh, giao diện tiếng Việt.` *(79 chars)*
**Full description** (≤ 4000 chars):
```
Sifria (סִפְרִיָּה — “thư viện”) mang toàn văn các kinh điển Israel đến với người đọc Việt:
Torah, Tanakh, Mishnah, Talmud, Kabbalah, Midrash, Thi thiên và nhiều tác phẩm khác — hoàn toàn miễn phí, không quảng cáo, không tài khoản.

✦ TOÀN VĂN SONG NGỮ HEBREW–ANH
Toàn bộ câu chữ được lấy trực tiếp từ Sefaria Open API (sefaria.org) — kho văn bản Do Thái lớn nhất thế giới. Bản Hebrew Masoretic nguyên gốc kèm bản dịch tiếng Anh chính thức. Không sáng tác, không chỉnh sửa.

✦ TRÌNH ĐỌC CHUẨN SỰ NGHIỆM
• Cỡ chữ, giãn dòng, chế độ Hebrew / English / Song ngữ
• Liên kết sâu theo từng câu, sao chép liên kết câu
• Chú giải và Targum cổ điển (Rashi, Onkelos…) trong ngăn kéo riêng
• Âm thanh cantillation Torah đồng bộ tô sáng từng câu
• Tiếng Việt thân thiện, Hebrew RTL chuẩn xác

✦ TRẢI NGHIỆM ANDROID THỰC THỤ
• Trang chiếu thương hiệu khi khởi động, thanh trạng thái tối sang trọng
• Phím Back quay lại đúng vị trí đọc
• Chia sẻ chương qua bảng chia sẻ gốc của Android
• Biểu ngữ ngoại tuyến rõ ràng — không bao giờ mắc kẹt màn hình trắng
• Liên kết sâu mở đúng chương từ trình duyệt/ứng dụng khác

✦ THƯ VIỆN KHỔNG LỒ
Duyệt theo bộ sưu tập: Ngũ Kinh, Nabiim, Ketubim, Mishnah, Talmud, Midrash, Kabbalah, Halakhah, Chasidut… Tìm theo tên sách (Việt/Anh/Hebrew) hoặc tìm toàn văn câu Kinh văn.

---

Sifria is a free Vietnamese-language reader for classical Jewish texts — Torah, Tanakh, Mishnah, Talmud, Kabbalah, Midrash and more — served verbatim from the Sefaria Open API in Hebrew with English translation. No ads, no accounts, no data sales. Anonymous on-device reading progress only; see the privacy policy.
```
**Category:** Books & Reference · **Tags:** Torah, Talmud, Judaism, Hebrew, Sefaria, Bible, Religious texts
**Contact email:** *(owner must add)* · **Privacy policy URL:** `https://israeli-inspired-3d-book-website.vercel.app/privacy`

## B. Assets (provided in repo)

| Asset | Spec | Location |
|---|---|---|
| App icon 512×512 (no alpha) | ✅ | `docs/play-store-icon-512.png` |
| Feature graphic 1024×500 (no alpha) | ✅ | `docs/play-store-feature-graphic.png` |
| Adaptive icon (monochrome-safe) | ✅ | `android/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml` (gold menorah on `#06080F`) |
| Phone screenshots (min 2) | ⏳ **must be captured on device/emulator** — Play requires real screenshots of the app; faking them is not acceptable. 9:16-ish captures of: Home, Reader (bilingual verse, audio bar), Library, Search, Offline screen, About |
| 7" tablet screenshots | optional | |
| Short promo video | optional | |

## C. Data safety form (answers derived from the actual code — do NOT loosen without re-audit)

| Question | Answer |
|---|---|
| Does the app collect/share user data? | **Collects, not shared.** (aggregate: on-device anonymous UUID + reading progress) |
| Data types | *App activity →* User-generated content? **No.** *App info & performance →* **No crash logs collected**. *Device or other IDs →* **Yes: a randomly generated anonymous UUID** (not device ID) stored on-device + server-side reading progress keyed to it. |
| Is data encrypted in transit? | **Yes** (HTTPS everywhere; HSTS preloaded paths; cleartext disabled in-app) |
| Can users request deletion? | **Yes** — clear app data deletes the local UUID; GitHub issue with the UUID deletes server rows (see `/privacy`) |
| Ads | **No** |
| Data for tracking | **None** (no SDKs) |

## D. Content rating (IARC)

- Category: **Reference / Education**; target age **13+** (general audiences permitted).
- Violence: **None** · Sexual content: **None** · Controlled substances: **None** · Gambling: **None** · Hate speech: **None** *(religious scripture is presented reverently, not as hate)* · User-generated content: **None** (commentary is read-only external text).
Expected: **Everyone**.

## E. App access & testing instructions for reviewers

```
No login or account is required. On launch, tap "Sáng Thế Ký · Chương 1"
(Genesis 1) to see bilingual Hebrew/English text, verse anchors (#v1…),
and the commentary drawer (tap any verse number). "📤 Chia sẻ" opens the
native share sheet. Airplane-mode first launch shows the branded offline
screen (tap "Thử tải lại" once back online).
```

## F. Release track plan

1. Play Console → create app → fill listing (§A) → upload AAB from `android-release.yml` artifacts (or `./gradlew bundleRelease` with env).
2. Enroll in **Internal testing** → add 5–10 tester emails → roll out → install via the testers' opt-in link.
3. **Pre-launch report** will run on Play's device farm — read it; it catches crashes faster than any emulator.
4. Promote: Internal → Closed testing → (optional) Open testing → Production — each is a manual click by the owner.
5. Release notes (v1.0.0): `Phiên bản đầu tiên: toàn văn song ngữ Hebrew–Anh, trình đọc offline-friendly, chia sẻ Android, biểu ngữ ngoại tuyến.`

## G. Target audience & permitted content declarations

- Target age group: **13+**; not designed for children under 13 (religious literary content, no child-specific UX).
- Ads: **No ads**. In-app purchases: **None**. News app: **No**. COVID/health app: **No**. Government app: **No**.
- Financial features: **None**. Health features: **None**.

## H. Permission declarations

| Permission | Why | Declaration needed? |
|---|---|---|
| `INTERNET` (normal) | Load content | No special declaration |
| `ACCESS_NETWORK_STATE` (normal) | Offline banner | No |
| No camera/mic/location/contacts/storage/calendar/SMS/phone | — | None requested |

## I. "Genuine functionality beyond a website wrapper" — reviewer rebuttal kit

Native splash & dark status/navigation bars with safe-area padding · hardware back-button navigation ·
native share sheet integration in the reader · deep links/app links into chapters (https + `sifria://`) ·
network-aware offline detection with an on-brand offline experience (bundled, not remote) ·
R8-optimized native package · adaptive icon & branded launch theme. The WebView surface itself
*is* the product (bilingual reader, audio, commentary) — content identical to the live site,
functionality extended natively.

## J. Unfinished by design (owner actions)

1. **Play Console account** — required; not accessible from this environment (and not requested).
2. **Screenshots** — must be real captures (§B); instructions in BUILD_INSTRUCTIONS.md + QA_REPORT.md §5.
3. **Privacy policy is live** at `/privacy` ✅ — but Play additionally requires a developer **contact email** and the data-safety form submitted by you.
4. **assetlinks.json** for App Links auto-verify — needs the release upload-key SHA-256 (BUILD_INSTRUCTIONS.md §5).
5. Legal declarations (content rating, ads, target audience) are yours to accept in the Console — **we did not and cannot accept them on your behalf**.
6. No production publishing or settings change has been made anywhere.
