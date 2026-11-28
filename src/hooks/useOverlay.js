// src/hooks/useOverlay.js
import { useState } from "react";
import { BALL_RADIUS_PX } from "../engine/bonk/constants";
import { sampleColors } from "../engine/overlay.js";

export function useOverlay() {
  const [overlay, setOverlay] = useState({
    src: null,
    _img: null,
    x: 0,
    y: 0,
    scale: 1,
    angle: 0,
    opacity: 0.5,
    visible: true,
    sampledColors: [],
  });

  // Whether the user is actively editing the overlay.
  // When false, overlay is drawn but mouse events pass through to shapes.
  const [overlayMode, setOverlayMode] = useState(false);
  // Whether the overlay settings panel is open
  const [showOverlayPanel, setShowOverlayPanel] = useState(false);

  function setImage(src, imgElement) {
    const colors = sampleColors(imgElement);
    setOverlay((o) => ({
      ...o,
      src,
      _img: imgElement,
      x: 0,
      y: 0,
      scale: 1,
      angle: 0,
      visible: true,
      sampledColors: colors,
    }));
    setOverlayMode(true);
    setShowOverlayPanel(true);
  }

  function clearOverlay() {
    setOverlay((o) => ({
      ...o,
      src: null,
      _img: null,
      sampledColors: [],
      visible: false,
    }));
    setOverlayMode(false);
    setShowOverlayPanel(false);
  }

  function toggleOverlayMode() {
    setOverlayMode((v) => !v);
  }

  return {
    overlay,
    setOverlay,
    setImage,
    clearOverlay,
    overlayMode,
    setOverlayMode,
    toggleOverlayMode,
    showOverlayPanel,
    setShowOverlayPanel,
  };
}
