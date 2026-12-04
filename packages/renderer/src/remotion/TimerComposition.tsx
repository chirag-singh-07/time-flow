import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import {
  calculateProgressRatio,
  calculateRemainingSeconds,
  computeFrameTransforms,
  formatCountdown,
  type TimerCustomization,
  type TimerStyle,
} from "@timeflow/shared/browser";

export interface TimerCompositionProps {
  durationSeconds: number;
  style: TimerStyle;
  customization: TimerCustomization;
}

export const TimerComposition: React.FC<TimerCompositionProps> = ({
  durationSeconds,
  style,
  customization,
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();

  const remaining = calculateRemainingSeconds(durationSeconds, frame, fps);
  const progress = calculateProgressRatio(durationSeconds, frame, fps);
  const formatted = formatCountdown(remaining, durationSeconds >= 3600);
  const transforms = computeFrameTransforms({
    durationSeconds,
    frameIndex: frame,
    fps,
    animationStyle: customization.animationStyle,
    introAnimation: customization.introAnimation,
    endingAnimation: customization.endingAnimation,
  });

  const backgroundStyle: React.CSSProperties =
    customization.backgroundType === "IMAGE" && customization.backgroundImageUrl
      ? {
          backgroundImage: `url(${customization.backgroundImageUrl})`,
          backgroundSize: "cover",
          backgroundPosition: "center",
        }
      : customization.backgroundType === "GRADIENT"
      ? {
          backgroundImage: `linear-gradient(${customization.gradientAngle}deg, ${customization.gradientFrom}, ${customization.gradientTo})`,
        }
      : {
          backgroundColor: customization.backgroundColor,
        };

  const fontFamilyStack =
    customization.fontFamily === "JetBrains Mono"
      ? '"JetBrains Mono", "Cascadia Mono", "Consolas", monospace'
      : customization.fontFamily === "Space Grotesk"
      ? '"Space Grotesk", "Segoe UI", sans-serif'
      : '"Inter", "Segoe UI", sans-serif';

  const scaleToCanvas = Math.min(width, height) / 1080;
  const digitFontSize = Math.round(
    customization.fontSize * customization.clockScale * scaleToCanvas * 1.15
  );
  const shouldShowLabel =
    customization.showLabel !== false && Boolean(customization.label?.trim());

  const glowRadius =
    style === "NEON"
      ? Math.max(24, customization.glowIntensity * 0.9)
      : Math.round(customization.glowIntensity * 0.55);

  const textShadow =
    glowRadius > 0
      ? `0 0 ${glowRadius}px ${customization.accentColor}`
      : undefined;

  const justifyContent =
    customization.alignment === "LEFT"
      ? "flex-start"
      : customization.alignment === "RIGHT"
      ? "flex-end"
      : "center";
  const alignItems =
    customization.alignment === "TOP"
      ? "flex-start"
      : customization.alignment === "BOTTOM"
      ? "flex-end"
      : "center";

  const radius = 210;
  const circumference = 2 * Math.PI * radius;
  const strokeOffset = circumference * progress;
  const secondsAngle = (remaining % 60) * 6;
  const minutesAngle = ((remaining / 60) % 60) * 6;
  const hoursAngle = ((remaining / 3600) % 12) * 30;

  return (
    <AbsoluteFill
      style={{
        ...backgroundStyle,
        display: "flex",
        justifyContent,
        alignItems,
        padding: Math.round(80 * scaleToCanvas),
      }}
    >
      {style === "NEON" && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            opacity: 0.28,
            background: `radial-gradient(circle at center, ${customization.accentColor}66 0%, transparent 62%)`,
          }}
        />
      )}

      {style === "CINEMATIC" && (
        <>
          <div
            style={{
              position: "absolute",
              inset: 0,
              background:
                "radial-gradient(circle at center, transparent 36%, rgba(0,0,0,0.84) 100%)",
            }}
          />
          <div
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              right: 0,
              height: "9%",
              backgroundColor: "rgba(0,0,0,0.88)",
            }}
          />
          <div
            style={{
              position: "absolute",
              bottom: 0,
              left: 0,
              right: 0,
              height: "9%",
              backgroundColor: "rgba(0,0,0,0.88)",
            }}
          />
        </>
      )}

      {transforms.flashOpacity > 0 && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            backgroundColor: customization.accentColor,
            opacity: transforms.flashOpacity,
          }}
        />
      )}

      <div
        style={{
          position: "relative",
          zIndex: 10,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: Math.round(28 * scaleToCanvas),
          opacity: transforms.opacity,
          transform: `translateY(${transforms.translateY}px) scale(${transforms.scale})`,
        }}
      >
        {shouldShowLabel && (
          <div
            style={{
              fontFamily: fontFamilyStack,
              fontSize: Math.round(26 * scaleToCanvas),
              fontWeight: 700,
              letterSpacing: "0.28em",
              textTransform: "uppercase",
              color: customization.accentColor,
            }}
          >
            {customization.label}
          </div>
        )}

        {style === "CIRCULAR" ||
        (customization.showCircularProgress && style === "FUTURISTIC") ? (
          <div
            style={{
              position: "relative",
              width: Math.round(520 * scaleToCanvas),
              height: Math.round(520 * scaleToCanvas),
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <svg
              width="100%"
              height="100%"
              viewBox="0 0 500 500"
              style={{ transform: "rotate(-90deg)" }}
            >
              <circle
                cx="250"
                cy="250"
                r={radius}
                fill="none"
                stroke="rgba(255,255,255,0.09)"
                strokeWidth="16"
              />
              <circle
                cx="250"
                cy="250"
                r={radius}
                fill="none"
                stroke={customization.accentColor}
                strokeWidth="16"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={strokeOffset}
              />
            </svg>
            <div
              style={{
                position: "absolute",
                fontFamily: fontFamilyStack,
                fontSize: Math.round(digitFontSize * 0.62),
                fontWeight: Number(customization.fontWeight),
                fontVariantNumeric: "tabular-nums",
                color: customization.textColor,
                textShadow,
              }}
            >
              {formatted.formatted}
            </div>
          </div>
        ) : style === "ANALOG" ? (
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 24 }}>
            <svg
              width={Math.round(380 * scaleToCanvas)}
              height={Math.round(380 * scaleToCanvas)}
              viewBox="0 0 200 200"
            >
              <circle
                cx="100"
                cy="100"
                r="88"
                fill="rgba(0,0,0,0.35)"
                stroke={customization.accentColor}
                strokeWidth="4"
              />
              <line
                x1="100"
                y1="100"
                x2="100"
                y2="52"
                stroke={customization.textColor}
                strokeWidth="4.5"
                strokeLinecap="round"
                transform={`rotate(${hoursAngle} 100 100)`}
              />
              <line
                x1="100"
                y1="100"
                x2="100"
                y2="38"
                stroke={customization.textColor}
                strokeWidth="3.5"
                strokeLinecap="round"
                transform={`rotate(${minutesAngle} 100 100)`}
              />
              <line
                x1="100"
                y1="100"
                x2="100"
                y2="24"
                stroke={customization.accentColor}
                strokeWidth="2.5"
                strokeLinecap="round"
                transform={`rotate(${secondsAngle} 100 100)`}
              />
              <circle cx="100" cy="100" r="5" fill={customization.accentColor} />
            </svg>
            <div
              style={{
                fontFamily: fontFamilyStack,
                fontSize: Math.round(64 * scaleToCanvas),
                fontWeight: 700,
                fontVariantNumeric: "tabular-nums",
                color: customization.textColor,
                textShadow,
              }}
            >
              {formatted.formatted}
            </div>
          </div>
        ) : style === "FLIP_CLOCK" ? (
          <div style={{ display: "flex", alignItems: "center", gap: Math.round(24 * scaleToCanvas) }}>
            {(formatted.hasHours
              ? [formatted.hours, formatted.minutes, formatted.seconds]
              : [formatted.minutes, formatted.seconds]
            ).map((unit, idx) => (
              <React.Fragment key={idx}>
                {idx > 0 && (
                  <span
                    style={{
                      fontSize: Math.round(90 * scaleToCanvas),
                      fontWeight: 700,
                      color: customization.accentColor,
                      opacity: 0.7,
                    }}
                  >
                    :
                  </span>
                )}
                <div
                  style={{
                    minWidth: Math.round(210 * scaleToCanvas),
                    padding: `${Math.round(36 * scaleToCanvas)}px ${Math.round(28 * scaleToCanvas)}px`,
                    borderRadius: Math.round(24 * scaleToCanvas),
                    border: "2px solid rgba(255,255,255,0.14)",
                    backgroundColor: "#111420",
                    textAlign: "center",
                    fontFamily: fontFamilyStack,
                    fontSize: Math.round(digitFontSize * 0.78),
                    fontWeight: Number(customization.fontWeight),
                    fontVariantNumeric: "tabular-nums",
                    color: customization.textColor,
                    textShadow,
                  }}
                >
                  {unit}
                </div>
              </React.Fragment>
            ))}
          </div>
        ) : (
          <div
            style={{
              fontFamily: fontFamilyStack,
              fontSize: digitFontSize,
              fontWeight: style === "MINIMALIST_TYPOGRAPHY" ? 800 : Number(customization.fontWeight),
              fontVariantNumeric: "tabular-nums",
              lineHeight: 1,
              color: customization.textColor,
              textShadow,
            }}
          >
            {formatted.formatted}
          </div>
        )}

        {(style === "PROGRESS_BAR" || customization.showProgressBar) && (
          <div
            style={{
              width: Math.round(680 * scaleToCanvas),
              height: Math.round(18 * scaleToCanvas),
              borderRadius: 999,
              backgroundColor: "rgba(255,255,255,0.12)",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                width: `${Math.round((1 - progress) * 100)}%`,
                height: "100%",
                backgroundColor: customization.accentColor,
              }}
            />
          </div>
        )}
      </div>
    </AbsoluteFill>
  );
};
