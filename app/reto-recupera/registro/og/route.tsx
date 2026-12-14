import { ImageResponse } from "next/og";

export const runtime = "edge";
export function GET() {
  return new ImageResponse(
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        width: "100%",
        height: "100%",
        background: "linear-gradient(125deg,#0b0b0c 48%,#34260c)",
        padding: "64px 78px",
        color: "white",
        fontFamily: "sans-serif",
        fontWeight: 700,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          fontSize: 32,
          justifyContent: "space-between",
        }}
      >
        <span>FISIOFIT TEAM</span>
        <span style={{ color: "#fcd34d" }}>RETO GRATUITO · RECUPERA</span>
      </div>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          marginTop: 68,
          fontSize: 90,
          letterSpacing: "-4px",
          lineHeight: 1.04,
        }}
      >
        <span>¿Otro WOD adaptado</span>
        <span style={{ color: "#fbbf24" }}>por el hombro?</span>
      </div>
      <div
        style={{
          display: "flex",
          marginTop: "auto",
          borderTop: "2px solid #625436",
          paddingTop: 30,
          fontSize: 34,
        }}
      >
        11–14 ENERO 2027 · ONLINE CON ALES FAUS
      </div>
    </div>,
    { width: 1200, height: 630 },
  );
}
