"use client";

import React from "react";
import {
  calculateProgressRatio,
  calculateRemainingSeconds,
  computeFrameTransforms,
  formatCountdown,
  type AspectRatio,
  type TimerCustomization,
  type TimerStyle,
} from "@timeflow/shared";

interface TimerCanvasProps {
  durationSeconds: number;
  frameIndex: number;
  fps: number;
  style: TimerStyle;
  aspectRatio: AspectRatio;
  customization: TimerCustomization;
  compact?: boolean;
}

export function TimerCanvas({
  durationSeconds,
  frameIndex,
  fps,
  style,
  aspectRatio,
  customization,
  compact = false,
}: TimerCanvasProps) {
  const remaining = calculateRemainingSeconds(durationSeconds, frameIndex, fps);
  const progress = calculateProgressRatio(durationSeconds, frameIndex, fps);
  const formatted = formatCountdown(remaining, durationSeconds >= 3600);

  const transforms = computeFrameTransforms({
    durationSeconds,
    frameIndex,
    fps,
    animationStyle: customization.animationStyle,
    introAnimation: customization.introAnimation,
    endingAnimation: customization.endingAnimation,
  });

  const aspectClass =
    aspectRatio === "9:16"
      ? compact
        ? "aspect-[9/16] max-h-[220px]"
        : "aspect-[9/16] max-h-[540px]"
      : aspectRatio === "1:1"
      ? compact
        ? "aspect-square max-h-[220px]"
        : "aspect-square max-h-[480px]"
      : "aspect-video w-full";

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

  const alignmentClass =
    customization.alignment === "TOP"
      ? "items-start justify-center pt-8"
      : customization.alignment === "BOTTOM"
      ? "items-end justify-center pb-8"
      : customization.alignment === "LEFT"
      ? "items-center justify-start pl-8"
      : customization.alignment === "RIGHT"
      ? "items-center justify-end pr-8"
      : "items-center justify-center";

  const glowRadius =
    style === "NEON"
      ? Math.max(18, customization.glowIntensity * 0.7)
      : Math.round(customization.glowIntensity * 0.45);
  const shadowRadius = Math.round(customization.shadowIntensity * 0.4);

  const textShadowParts: string[] = [];
  if (glowRadius > 0) {
    textShadowParts.push(`0 0 ${glowRadius}px ${customization.accentColor}`);
    if (style === "NEON") {
      textShadowParts.push(`0 0 ${glowRadius * 2}px ${customization.accentColor}`);
    }
  }
  if (shadowRadius > 0) {
    textShadowParts.push(`0 ${Math.max(2, Math.round(shadowRadius / 2))}px ${shadowRadius}px rgba(0,0,0,0.75)`);
  }
  const combinedTextShadow = textShadowParts.length > 0 ? textShadowParts.join(", ") : undefined;

  const fontFamilyStack =
    customization.fontFamily === "JetBrains Mono"
      ? '"JetBrains Mono", "Cascadia Mono", "Consolas", ui-monospace, SFMono-Regular, monospace'
      : customization.fontFamily === "Space Grotesk"
      ? '"Space Grotesk", "Bahnschrift", "Segoe UI", ui-sans-serif, system-ui, sans-serif'
      : customization.fontFamily === "Inter"
      ? '"Inter", "Segoe UI", ui-sans-serif, system-ui, -apple-system, sans-serif'
      : `${customization.fontFamily}, ui-sans-serif, system-ui, sans-serif`;

  const baseSize = compact
    ? customization.fontSize * 0.36
    : aspectRatio === "9:16"
    ? customization.fontSize * 0.62
    : customization.fontSize * 0.85;
  const computedFontSize = Math.max(24, Math.round(baseSize * customization.clockScale));
  const shouldShowLabel = customization.showLabel !== false && Boolean(customization.label?.trim());

  const radius = 128;
  const circumference = 2 * Math.PI * radius;
  const strokeOffset = circumference * progress;

  const secondsAngle = (remaining % 60) * 6;
  const minutesAngle = ((remaining / 60) % 60) * 6;
  const hoursAngle = ((remaining / 3600) % 12) * 30;

  return (
    <div
      className={`relative mx-auto overflow-hidden border border-white/10 shadow-2xl flex ${aspectClass} ${alignmentClass}`}
      style={{
        ...backgroundStyle,
        borderRadius: `${compact ? Math.min(16, customization.borderRadius) : customization.borderRadius}px`,
      }}
    >
      {/* Neon ambient halo */}
      {style === "NEON" && (
        <div
          className="pointer-events-none absolute inset-0 opacity-25"
          style={{
            background: `radial-gradient(circle at center, ${customization.accentColor}55 0%, transparent 62%)`,
          }}
        />
      )}

      {/* Cinematic widescreen bars & vignette */}
      {style === "CINEMATIC" && (
        <>
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                "radial-gradient(circle at center, transparent 36%, rgba(0,0,0,0.82) 100%)",
            }}
          />
          {!compact && (
            <>
              <div className="pointer-events-none absolute inset-x-0 top-0 h-[9%] bg-black/85 border-b border-white/5" />
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[9%] bg-black/85 border-t border-white/5" />
            </>
          )}
        </>
      )}

      {/* Futuristic corner HUD brackets */}
      {style === "FUTURISTIC" && (
        <div className="pointer-events-none absolute inset-4 sm:inset-6 border border-white/10 rounded-xl">
          <div
            className="absolute -top-px -left-px h-5 w-5 border-t-2 border-l-2"
            style={{ borderColor: customization.accentColor }}
          />
          <div
            className="absolute -top-px -right-px h-5 w-5 border-t-2 border-r-2"
            style={{ borderColor: customization.accentColor }}
          />
          <div
            className="absolute -bottom-px -left-px h-5 w-5 border-b-2 border-l-2"
            style={{ borderColor: customization.accentColor }}
          />
          <div
            className="absolute -bottom-px -right-px h-5 w-5 border-b-2 border-r-2"
            style={{ borderColor: customization.accentColor }}
          />
        </div>
      )}

      {/* Ending flash overlay */}
      {transforms.flashOpacity > 0 && (
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundColor: customization.accentColor,
            opacity: transforms.flashOpacity,
          }}
        />
      )}

      {/* Animated content container */}
      <div
        className="relative z-10 flex flex-col items-center gap-3 px-5 text-center"
        style={{
          opacity: transforms.opacity,
          transform: `translateY(${transforms.translateY}px) scale(${transforms.scale})`,
          transition: customization.animationStyle === "SMOOTH" ? "transform 80ms linear" : undefined,
        }}
      >
        {shouldShowLabel && (
          <span
            className={`${compact ? "text-[9px]" : "text-xs"} font-semibold uppercase tracking-[0.28em] opacity-85`}
            style={{ color: customization.accentColor }}
          >
            {customization.label}
          </span>
        )}

        {style === "CIRCULAR" ||
        (customization.showCircularProgress && style === "FUTURISTIC") ? (
          <div className="relative flex items-center justify-center">
            <svg
              className={`${compact ? "h-32 w-32" : "h-64 w-64 sm:h-72 sm:w-72"} -rotate-90`}
              viewBox="0 0 300 300"
            >
              <circle
                cx="150"
                cy="150"
                r={radius}
                fill="none"
                stroke="rgba(255,255,255,0.08)"
                strokeWidth="10"
              />
              <circle
                cx="150"
                cy="150"
                r={radius}
                fill="none"
                stroke={customization.accentColor}
                strokeWidth="10"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={strokeOffset}
                style={{
                  filter: glowRadius > 0 ? `drop-shadow(0 0 ${glowRadius}px ${customization.accentColor})` : undefined,
                }}
              />
            </svg>
            <div
              className="absolute tabular-nums leading-none"
              style={{
                fontFamily: fontFamilyStack,
                fontSize: `${Math.round(computedFontSize * 0.56)}px`,
                fontWeight: customization.fontWeight,
                color: customization.textColor,
                textShadow: combinedTextShadow,
              }}
            >
              {formatted.formatted}
            </div>
          </div>
        ) : style === "ANALOG" ? (
          <div className="flex flex-col items-center gap-3">
            <svg className={compact ? "h-24 w-24" : "h-52 w-52"} viewBox="0 0 200 200">
              <circle
                cx="100"
                cy="100"
                r="88"
                fill="rgba(0,0,0,0.35)"
                stroke={customization.accentColor}
                strokeWidth="4"
              />
              {Array.from({ length: 12 }).map((_, i) => (
                <line
                  key={i}
                  x1="100"
                  y1="18"
                  x2="100"
                  y2="27"
                  stroke="rgba(255,255,255,0.45)"
                  strokeWidth="2"
                  transform={`rotate(${i * 30} 100 100)`}
                />
              ))}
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
              className={`tabular-nums font-semibold ${compact ? "text-sm" : "text-3xl"}`}
              style={{
                fontFamily: fontFamilyStack,
                color: customization.textColor,
                textShadow: combinedTextShadow,
              }}
            >
              {formatted.formatted}
            </div>
          </div>
        ) : style === "FLIP_CLOCK" ? (
          <div className="flex items-center gap-1.5 sm:gap-3">
            {(formatted.hasHours
              ? [formatted.hours, formatted.minutes, formatted.seconds]
              : [formatted.minutes, formatted.seconds]
            ).map((unit, idx) => (
              <React.Fragment key={idx}>
                {idx > 0 && (
                  <span
                    className={`${compact ? "text-lg" : "text-4xl"} font-bold opacity-60`}
                    style={{ color: customization.accentColor }}
                  >
                    :
                  </span>
                )}
                <div
                  className={`relative flex items-center justify-center rounded-2xl border border-white/15 bg-[#111420] shadow-2xl tabular-nums ${
                    compact
                      ? "min-w-[40px] px-2 py-2"
                      : "min-w-[84px] sm:min-w-[116px] px-5 py-6"
                  }`}
                  style={{
                    fontFamily: fontFamilyStack,
                    fontSize: `${Math.round(computedFontSize * 0.7)}px`,
                    fontWeight: customization.fontWeight,
                    color: customization.textColor,
                    textShadow: combinedTextShadow,
                  }}
                >
                  <div className="pointer-events-none absolute inset-x-0 top-0 h-1/2 rounded-t-2xl bg-white/[0.03]" />
                  <div className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-black/70" />
                  {unit}
                </div>
              </React.Fragment>
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2">
            <div
              className="tabular-nums leading-none tracking-tight select-none"
              style={{
                fontFamily: fontFamilyStack,
                fontSize: `${computedFontSize}px`,
                fontWeight:
                  style === "MINIMALIST_TYPOGRAPHY" ? "800" : customization.fontWeight,
                color: customization.textColor,
                textShadow: combinedTextShadow,
                letterSpacing: style === "MINIMALIST_TYPOGRAPHY" ? "-0.04em" : undefined,
              }}
            >
              {formatted.formatted}
            </div>
            {style === "MINIMALIST_TYPOGRAPHY" && !compact && (
              <div
                className="h-0.5 w-24 rounded-full opacity-70"
                style={{ backgroundColor: customization.accentColor }}
              />
            )}
          </div>
        )}

        {(style === "PROGRESS_BAR" || customization.showProgressBar) && (
          <div
            className={`${compact ? "w-32 h-1.5" : "w-64 sm:w-80 h-2.5"} overflow-hidden rounded-full bg-white/10`}
          >
            <div
              className="h-full"
              style={{
                width: `${Math.round((1 - progress) * 100)}%`,
                backgroundColor: customization.accentColor,
                boxShadow:
                  glowRadius > 0
                    ? `0 0 ${glowRadius}px ${customization.accentColor}`
                    : undefined,
              }}
            />
          </div>
        )}

        {customization.showDateTime && !compact && (
          <span className="text-xs text-slate-300/80 tabular-nums">
            Frame {frameIndex.toLocaleString()} · {fps} FPS ·{" "}
            {Math.round((1 - progress) * 100)}% remaining
          </span>
        )}
      </div>
    </div>
  );
}
