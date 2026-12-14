import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

/** The app icon as a PNG (home screens, link previews, the Receipts collection image). */
export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#2340D8" }}>
        <div style={{ width: 92, height: 120, background: "#F6F7F3", display: "flex", flexDirection: "column", padding: "18px 16px", gap: 10 }}>
          <div style={{ height: 11, width: 60, background: "#1C1C24", display: "flex" }} />
          <div style={{ height: 8, width: 40, background: "#1C1C24", opacity: 0.55, display: "flex" }} />
          <div style={{ height: 8, width: 60, background: "#1C1C24", opacity: 0.55, display: "flex" }} />
          <div style={{ height: 11, width: 60, background: "#D7261F", display: "flex" }} />
        </div>
      </div>
    ),
    size,
  );
}
