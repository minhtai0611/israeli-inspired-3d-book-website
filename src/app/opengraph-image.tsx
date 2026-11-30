import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

// next/og (satori) has no access to our CSS fonts — load the self-hosted
// woff2 files from disk so generating the card never touches Google Fonts.
// Frank Ruhl Libre covers Hebrew, Cormorant covers Vietnamese/Latin.
async function loadFonts() {
  const [fr, cg] = await Promise.all([
    readFile(join(process.cwd(), "public/fonts/frank-ruhl-libre-hebrew-700-normal.woff2")),
    readFile(join(process.cwd(), "public/fonts/cormorant-garamond-vietnamese-700-normal.woff2")),
  ]);
  return [
    { name: "Frank Ruhl Libre", data: fr, weight: 700 as const, style: "normal" as const },
    { name: "Cormorant Garamond", data: cg, weight: 700 as const, style: "normal" as const },
  ];
}

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Sifria · Ánh Sáng Cổ Thư";

export default async function Image() {
  const fonts = await loadFonts();
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: "80px 96px",
          background: "#0b1220",
          backgroundImage:
            "radial-gradient(ellipse at 20% 10%, rgba(212,175,55,0.25), transparent 60%)",
          color: "#f4ead2",
          fontFamily: "Frank Ruhl Libre, Cormorant Garamond",
        }}
      >
        <span style={{ fontSize: 26, letterSpacing: 6, color: "#d4af37" }}>
          סִפְרִיָּה · SIFRIA
        </span>
        <span style={{ fontSize: 68, fontWeight: 700, marginTop: 24 }}>
          Ánh Sáng Cổ Thư
        </span>
        <span style={{ fontSize: 30, color: "rgba(244,234,210,0.67)", marginTop: 16 }}>
          Torah · Talmud · Kabbalah — song ngữ Hebrew–Anh
        </span>
      </div>
    ),
    { ...size, fonts },
  );
}
