import React from "react";
import { Composition } from "remotion";
import { NewsDigest } from "./NewsDigest";
import type { NewsDigestProps } from "./NewsDigest";

const TRANSITION_FRAMES = 15;

const defaultProps: Record<string, unknown> = {
  title: "이번 주 AI호외요",
  dateRange: "2/18 ~ 2/25",
  introAudio: "intro.mp3",
  introDurationFrames: 120,
  slides: [
    {
      title: "AI/LLM (2건)",
      bullets: ["OpenAI GPT-5 발표", "Claude 4 출시"],
      imageUrl: null,
      audioFile: "slide-0.mp3",
      durationInFrames: 210,
    },
  ],
  outroAudio: "outro.mp3",
  outroDurationFrames: 90,
};

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="NewsDigest"
      component={NewsDigest as React.FC}
      calculateMetadata={({ props }) => {
        const p = props as unknown as NewsDigestProps;
        const slideFrames = p.slides.reduce(
          (sum, s) => sum + s.durationInFrames,
          0,
        );
        const totalSegments = p.slides.length + 2; // intro + slides + outro
        const totalTransitions = totalSegments - 1;
        const total =
          p.introDurationFrames +
          slideFrames +
          p.outroDurationFrames -
          TRANSITION_FRAMES * totalTransitions;
        return {
          durationInFrames: Math.max(30, total),
          fps: 30,
          width: 1920,
          height: 1080,
        };
      }}
      defaultProps={defaultProps}
      fps={30}
      width={1920}
      height={1080}
    />
  );
};
