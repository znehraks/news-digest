import React from "react";
import {
  AbsoluteFill,
  Img,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";

interface CategorySlideProps {
  title: string;
  bullets: string[];
  imageUrl: string | null;
}

const CATEGORY_GRADIENTS: Record<string, string> = {
  "AI": "linear-gradient(135deg, #667eea, #764ba2)",
  "Frontend": "linear-gradient(135deg, #f093fb, #f5576c)",
  "Backend": "linear-gradient(135deg, #4facfe, #00f2fe)",
  "DevOps": "linear-gradient(135deg, #43e97b, #38f9d7)",
  "Mobile": "linear-gradient(135deg, #fa709a, #fee140)",
  "Security": "linear-gradient(135deg, #a18cd1, #fbc2eb)",
  "Cloud": "linear-gradient(135deg, #89f7fe, #66a6ff)",
  "Data": "linear-gradient(135deg, #f6d365, #fda085)",
};

function getGradient(title: string): string {
  for (const [key, gradient] of Object.entries(CATEGORY_GRADIENTS)) {
    if (title.toLowerCase().includes(key.toLowerCase())) return gradient;
  }
  return "linear-gradient(135deg, #667eea, #764ba2)";
}

export const CategorySlide: React.FC<CategorySlideProps> = ({
  title,
  bullets,
  imageUrl,
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  const titleScale = spring({
    frame,
    fps,
    config: { damping: 15, stiffness: 100 },
  });

  const titleOpacity = interpolate(frame, [0, 15], [0, 1], {
    extrapolateRight: "clamp",
  });

  // Active bullet highlight logic
  const framesPerBullet = bullets.length > 0 ? durationInFrames / bullets.length : durationInFrames;
  const activeBulletIndex = Math.min(
    Math.floor(frame / framesPerBullet),
    bullets.length - 1,
  );

  return (
    <AbsoluteFill>
      {/* Layer 1: Background — OG image or gradient */}
      {imageUrl ? (
        <Img
          src={staticFile(imageUrl)}
          style={{
            width: "100%",
            height: "100%",
            objectFit: "cover",
            filter: "blur(3px) brightness(0.7)",
            transform: "scale(1.05)",
          }}
        />
      ) : (
        <AbsoluteFill style={{ background: getGradient(title) }} />
      )}

      {/* Layer 2: Dark overlay */}
      <AbsoluteFill
        style={{ backgroundColor: "rgba(0, 0, 0, 0.55)" }}
      />

      {/* Layer 3: Content */}
      <AbsoluteFill
        style={{
          justifyContent: "center",
          padding: "60px 100px",
          fontFamily: "'Noto Sans KR', sans-serif",
        }}
      >
        {/* Category title */}
        <div
          style={{
            transform: `scale(${titleScale})`,
            opacity: titleOpacity,
            marginBottom: 30,
          }}
        >
          <h2
            style={{
              fontSize: 48,
              fontWeight: 700,
              color: "#ffffff",
              margin: 0,
              textShadow: "0 2px 15px rgba(0,0,0,0.5)",
              borderLeft: "5px solid #e94560",
              paddingLeft: 24,
            }}
          >
            {title}
          </h2>
        </div>

        {/* Bullet points — active highlight */}
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {bullets.map((bullet, i) => {
            const isActive = i === activeBulletIndex;
            const isPast = i < activeBulletIndex;

            // Entrance animation
            const delay = 10 + i * 5;
            const bulletOpacity = interpolate(
              frame,
              [delay, delay + 10],
              [0, 1],
              { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
            );

            // Highlight transition
            const highlightProgress = interpolate(
              frame,
              [i * framesPerBullet, i * framesPerBullet + 10],
              [0, 1],
              { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
            );

            const textColor = isActive
              ? "rgba(255,255,255,1.0)"
              : isPast
                ? "rgba(255,255,255,0.45)"
                : "rgba(255,255,255,0.3)";

            const fontSize = isActive ? 26 : 22;
            const fontWeight = isActive ? 600 : 400;

            const dotSize = isActive ? 10 : 6;
            const dotColor = isActive ? "#e94560" : "rgba(255,255,255,0.3)";

            return (
              <div
                key={i}
                style={{
                  opacity: bulletOpacity,
                  display: "flex",
                  alignItems: "flex-start",
                  gap: 12,
                  borderLeft: isActive ? "4px solid #e94560" : "4px solid transparent",
                  paddingLeft: isActive ? 12 : 12,
                  paddingTop: 4,
                  paddingBottom: 4,
                  transition: "all 0.3s ease",
                }}
              >
                <div
                  style={{
                    width: dotSize,
                    height: dotSize,
                    borderRadius: "50%",
                    backgroundColor: dotColor,
                    marginTop: isActive ? 10 : 10,
                    flexShrink: 0,
                  }}
                />
                <span
                  style={{
                    fontSize,
                    color: textColor,
                    lineHeight: 1.35,
                    fontWeight,
                    textShadow: isActive ? "0 1px 8px rgba(0,0,0,0.4)" : "none",
                  }}
                >
                  {bullet}
                </span>
              </div>
            );
          })}
        </div>
      </AbsoluteFill>

      {/* Layer 4: Bottom subtitle bar — shows active bullet text */}
      <div
        style={{
          position: "absolute",
          bottom: 60,
          left: 0,
          right: 0,
          display: "flex",
          justifyContent: "center",
          padding: "0 80px",
        }}
      >
        <div
          style={{
            backgroundColor: "rgba(0, 0, 0, 0.75)",
            borderRadius: 8,
            padding: "12px 24px",
            maxWidth: "80%",
          }}
        >
          <span
            style={{
              fontSize: 24,
              color: "#ffffff",
              fontWeight: 500,
              lineHeight: 1.4,
              textAlign: "center",
              fontFamily: "'Noto Sans KR', sans-serif",
            }}
          >
            {bullets[activeBulletIndex]}
          </span>
        </div>
      </div>
    </AbsoluteFill>
  );
};
