import React, { useEffect, useState } from "react";
import {
  AbsoluteFill,
  Audio,
  staticFile,
  continueRender,
  delayRender,
} from "remotion";
import { TransitionSeries, linearTiming } from "@remotion/transitions";
import { fade } from "@remotion/transitions/fade";
import { TitleSlide } from "./components/TitleSlide";
import { CategorySlide } from "./components/CategorySlide";
import { OutroSlide } from "./components/OutroSlide";

export interface SlideProps {
  title: string;
  bullets: string[];
  imageUrl: string | null;
  audioFile: string;
  durationInFrames: number;
}

export interface NewsDigestProps {
  title: string;
  dateRange: string;
  introAudio: string;
  introDurationFrames: number;
  slides: SlideProps[];
  outroAudio: string;
  outroDurationFrames: number;
}

const TRANSITION_FRAMES = 15;
const FONT_URL =
  "https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;700&display=swap";

let fontPromise: Promise<void> | null = null;
function ensureFont(): Promise<void> {
  if (fontPromise) return fontPromise;
  fontPromise = new Promise((resolve) => {
    if (typeof document === "undefined") {
      resolve();
      return;
    }
    const existing = document.querySelector(`link[href="${FONT_URL}"]`);
    if (existing) {
      resolve();
      return;
    }
    const link = document.createElement("link");
    link.href = FONT_URL;
    link.rel = "stylesheet";
    link.onload = () => resolve();
    link.onerror = () => resolve();
    document.head.appendChild(link);
  });
  return fontPromise;
}

export const NewsDigest: React.FC<NewsDigestProps> = ({
  title,
  dateRange,
  introAudio,
  introDurationFrames,
  slides,
  outroAudio,
  outroDurationFrames,
}) => {
  const [handle] = useState(() => delayRender("Loading font"));

  useEffect(() => {
    ensureFont().then(() => continueRender(handle));
  }, [handle]);

  const segments: {
    key: string;
    duration: number;
    content: React.ReactNode;
  }[] = [
    {
      key: "intro",
      duration: introDurationFrames,
      content: (
        <>
          <TitleSlide title={title} dateRange={dateRange} />
          <Audio src={staticFile(introAudio)} />
        </>
      ),
    },
    ...slides.map((slide, i) => ({
      key: `slide-${i}`,
      duration: slide.durationInFrames,
      content: (
        <>
          <CategorySlide
            title={slide.title}
            bullets={slide.bullets}
            imageUrl={slide.imageUrl}
          />
          <Audio src={staticFile(slide.audioFile)} />
        </>
      ),
    })),
    {
      key: "outro",
      duration: outroDurationFrames,
      content: (
        <>
          <OutroSlide />
          <Audio src={staticFile(outroAudio)} />
        </>
      ),
    },
  ];

  return (
    <AbsoluteFill style={{ backgroundColor: "#0a0a0a" }}>
      <TransitionSeries>
        {segments.map((seg, i) => (
          <React.Fragment key={seg.key}>
            <TransitionSeries.Sequence durationInFrames={seg.duration}>
              {seg.content}
            </TransitionSeries.Sequence>
            {i < segments.length - 1 && (
              <TransitionSeries.Transition
                presentation={fade()}
                timing={linearTiming({
                  durationInFrames: TRANSITION_FRAMES,
                })}
              />
            )}
          </React.Fragment>
        ))}
      </TransitionSeries>
    </AbsoluteFill>
  );
};
