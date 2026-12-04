import React from "react";
import { Composition, registerRoot } from "remotion";
import { DEFAULT_TIMER_CUSTOMIZATION } from "@timeflow/shared/browser";
import { TimerComposition, type TimerCompositionProps } from "./TimerComposition.js";

export const RemotionRoot: React.FC = () => {
  const defaultProps: TimerCompositionProps = {
    durationSeconds: 10,
    style: "DIGITAL",
    customization: DEFAULT_TIMER_CUSTOMIZATION,
  };

  return (
    <Composition
      id="TimeFlowTimer"
      component={TimerComposition as unknown as React.FC<Record<string, unknown>>}
      durationInFrames={300}
      fps={30}
      width={1920}
      height={1080}
      defaultProps={defaultProps as unknown as Record<string, unknown>}
    />
  );
};

registerRoot(RemotionRoot);
