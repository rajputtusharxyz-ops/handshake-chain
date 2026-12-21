import { ImageResponse } from "next/og";
import type { NextRequest } from "next/server";

export const runtime = "edge";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const day = searchParams.get("d") || "1";
  const score = searchParams.get("s") || "92";
  const start = searchParams.get("a") || "Start";
  const target = searchParams.get("b") || "Target";
  const time = searchParams.get("t") || "00:45";
  const streak = searchParams.get("st") || "1";

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#14110f",
          color: "#f8f2e2",
          padding: "72px",
          fontFamily: "sans-serif",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <div
            style={{
              fontSize: 32,
              fontWeight: 800,
              letterSpacing: "0.08em",
              color: "#facc15",
            }}
          >
            HANDSHAKE CHAIN #{day}
          </div>
          <div
            style={{
              fontSize: 28,
              fontWeight: 700,
              color: "#d2c5aa",
            }}
          >
            STREAK {streak}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: "36px",
          }}
        >
          <div
            style={{
              fontSize: 48,
              fontWeight: 800,
              textAlign: "center",
            }}
          >
            {start} → ? → {target}
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "24px",
            }}
          >
            <div
              style={{
                width: 28,
                height: 28,
                borderRadius: 999,
                backgroundColor: "#facc15",
              }}
            />
            <div
              style={{
                width: 52,
                height: 52,
                borderRadius: 999,
                border: "3px solid #facc15",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 28,
                fontWeight: 800,
                color: "#facc15",
              }}
            >
              ?
            </div>
            <div
              style={{
                width: 52,
                height: 52,
                borderRadius: 999,
                border: "3px solid #facc15",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 28,
                fontWeight: 800,
                color: "#facc15",
              }}
            >
              ?
            </div>
            <div
              style={{
                width: 28,
                height: 28,
                borderRadius: 999,
                backgroundColor: "#facc15",
              }}
            />
          </div>

          <div
            style={{
              display: "flex",
              gap: "48px",
              marginTop: "16px",
            }}
          >
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                backgroundColor: "#211c18",
                border: "2px solid #3a312b",
                borderRadius: "24px",
                padding: "28px 48px",
              }}
            >
              <div style={{ fontSize: 22, color: "#a89b84" }}>SCORE</div>
              <div style={{ fontSize: 72, fontWeight: 900, color: "#facc15" }}>
                {score}/100
              </div>
            </div>
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                backgroundColor: "#211c18",
                border: "2px solid #3a312b",
                borderRadius: "24px",
                padding: "28px 48px",
              }}
            >
              <div style={{ fontSize: 22, color: "#a89b84" }}>TIME</div>
              <div style={{ fontSize: 72, fontWeight: 900 }}>{time}</div>
            </div>
          </div>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "center",
            backgroundColor: "#facc15",
            color: "#14110f",
            borderRadius: "999px",
            padding: "24px 48px",
            fontSize: 40,
            fontWeight: 900,
          }}
        >
          Can you beat {score}?
        </div>
      </div>
    ),
    {
      width: 1080,
      height: 1350,
    }
  );
}
