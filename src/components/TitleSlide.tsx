import React from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";

interface TitleSlideProps {
  title: string;
  dateRange: string;
}

export const TitleSlide: React.FC<TitleSlideProps> = ({ title, dateRange }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const scale = spring({
    frame,
    fps,
    config: { damping: 15, stiffness: 80 },
  });

  const opacity = interpolate(frame, [0, 20], [0, 1], {
    extrapolateRight: "clamp",
  });

  const subtitleOpacity = interpolate(frame, [15, 35], [0, 1], {
    extrapolateRight: "clamp",
  });

  return (
    <AbsoluteFill
      style={{
        background: "linear-gradient(135deg, #0f3460 0%, #16213e 50%, #1a1a2e 100%)",
        justifyContent: "center",
        alignItems: "center",
        fontFamily: "'Noto Sans KR', sans-serif",
      }}
    >
      <div
        style={{
          transform: `scale(${scale})`,
          opacity,
          textAlign: "center",
          padding: "0 100px",
        }}
      >
        <h1
          style={{
            fontSize: 72,
            fontWeight: 700,
            color: "#ffffff",
            margin: 0,
            lineHeight: 1.3,
            textShadow: "0 4px 20px rgba(0,0,0,0.5)",
          }}
        >
          {title}
        </h1>
        <div
          style={{
            opacity: subtitleOpacity,
            marginTop: 30,
            fontSize: 28,
            color: "rgba(255,255,255,0.7)",
            letterSpacing: 4,
          }}
        >
          {dateRange}
        </div>
      </div>

      {/* Decorative accent line */}
      <div
        style={{
          position: "absolute",
          bottom: 120,
          width: interpolate(frame, [20, 50], [0, 200], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          }),
          height: 3,
          background: "linear-gradient(90deg, transparent, #e94560, transparent)",
        }}
      />
    </AbsoluteFill>
  );
};
