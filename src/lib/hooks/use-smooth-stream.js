"use client";

import * as React from "react";
import { useReducedMotion } from "motion/react";

/**
 * useSmoothStream
 * Buffers incoming token bursts and smoothly streams characters via requestAnimationFrame.
 */
export function useSmoothStream(targetText = "", isStreaming = false, charsPerSecond = 140) {
  const reduce = useReducedMotion() ?? false;
  const [displayedLength, setDisplayedLength] = React.useState(() =>
    reduce || !isStreaming ? targetText.length : 0
  );
  const [isSmoothStreaming, setIsSmoothStreaming] = React.useState(isStreaming);

  const targetRef = React.useRef(targetText);
  targetRef.current = targetText;

  const streamingRef = React.useRef(isStreaming);
  streamingRef.current = isStreaming;

  const displayedLengthRef = React.useRef(displayedLength);
  displayedLengthRef.current = displayedLength;

  React.useEffect(() => {
    if (reduce) {
      setDisplayedLength(targetRef.current.length);
      setIsSmoothStreaming(isStreaming);
      return;
    }

    if (!isStreaming && displayedLengthRef.current >= targetRef.current.length) {
      setDisplayedLength(targetRef.current.length);
      setIsSmoothStreaming(false);
      return;
    }

    setIsSmoothStreaming(true);
    let frameId;
    let lastTime = performance.now();

    const step = (now) => {
      const deltaSec = Math.max(0.001, (now - lastTime) / 1000);
      lastTime = now;

      const targetLen = targetRef.current.length;
      const currentLen = displayedLengthRef.current;

      if (currentLen < targetLen) {
        const backlog = targetLen - currentLen;
        // Dynamically accelerate when backlog is large so we never lag behind fast LLM streams
        const speed = Math.max(charsPerSecond, backlog * 16);
        const charsToAdd = Math.max(1, Math.round(deltaSec * speed));
        const nextLen = Math.min(targetLen, currentLen + charsToAdd);

        displayedLengthRef.current = nextLen;
        setDisplayedLength(nextLen);
      }

      if (displayedLengthRef.current < targetRef.current.length || streamingRef.current) {
        frameId = requestAnimationFrame(step);
      } else {
        setIsSmoothStreaming(false);
      }
    };

    frameId = requestAnimationFrame(step);

    return () => {
      if (frameId) cancelAnimationFrame(frameId);
    };
  }, [isStreaming, reduce, charsPerSecond]);

  if (reduce) {
    return { text: targetText, streaming: isStreaming };
  }

  // If streaming has finished and text is caught up, return exact full text
  if (!isSmoothStreaming && displayedLength >= targetText.length) {
    return { text: targetText, streaming: false };
  }

  return {
    text: targetText.slice(0, displayedLength),
    streaming: isSmoothStreaming,
  };
}
