import type { MetadataRoute } from "next";
import { withBasePath } from "@/lib/build-mode";

// `output: "export"` (STATIC_EXPORT=1) has no server, so metadata routes must
// opt into being computed once at build time — Next errors out otherwise
// ("export const dynamic ... not configured ... with output: export").
export const dynamic = "force-static";


export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Sifria — Ánh Sáng Cổ Thư",
    short_name: "Sifria",
    description:
      "Thư viện đọc sách Israel với giao diện tiếng Việt: Torah, Talmud, Kabbalah…",
    start_url: withBasePath("/"),
    display: "standalone",
    background_color: "#0b1220",
    theme_color: "#d4af37",
    lang: "vi",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
    ],
  };
}
