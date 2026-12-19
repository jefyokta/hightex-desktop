import { useEffect, useRef, useState } from "react";

export const useZoom = () => {
  const [zoom, setZoom] = useState(1);
  const [showZoomUI, setShowZoomUI] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const hideTimeout = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const clamp = (z: number) => {
    return Math.min(2, Math.max(0.5, z));
  };

  const triggerZoomUI = () => {
    setShowZoomUI(true);

    if (hideTimeout.current) {
      clearTimeout(hideTimeout.current);
    }

    hideTimeout.current = setTimeout(() => {
      setShowZoomUI(false);
    }, 1500);
  };

  const zoomIn = () => {
    setZoom((z) => clamp(z + 0.1));
    triggerZoomUI();
  };

  const zoomOut = () => {
    setZoom((z) => clamp(z - 0.1));
    triggerZoomUI();
  };

  const resetZoom = () => {
    setZoom(1);
    triggerZoomUI();
  };

  useEffect(() => {
    const el = containerRef.current;

    if (!el) return;

    // Normal scrolling must not wait for the renderer to handle each wheel event.
    // Trackpad pinch can send ctrl+wheel without a physical modifier key.
    let modifierDown = false;
    const handleWheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      if (modifierDown && e.cancelable) e.preventDefault();

      setZoom((z) => {
        return clamp(z - e.deltaY * 0.001);
      });

      triggerZoomUI();
    };

    const modifiersChanged = (event: KeyboardEvent | FocusEvent) => {
      const down = event instanceof KeyboardEvent && (event.ctrlKey || event.metaKey);
      if (modifierDown === down) return;
      modifierDown = down;
      el.removeEventListener("wheel", handleWheel);
      el.addEventListener("wheel", handleWheel, { passive: !down });
    };
    el.addEventListener("wheel", handleWheel, { passive: true });
    window.addEventListener("keydown", modifiersChanged, true);
    window.addEventListener("keyup", modifiersChanged, true);
    window.addEventListener("blur", modifiersChanged);

    return () => {
      el.removeEventListener("wheel", handleWheel);
      window.removeEventListener("keydown", modifiersChanged, true);
      window.removeEventListener("keyup", modifiersChanged, true);
      window.removeEventListener("blur", modifiersChanged);
      clearTimeout(hideTimeout.current);
    };
  }, []);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;

      if (e.key === "=" || e.key === "+") {
        e.preventDefault();
        zoomIn();
      }

      if (e.key === "-") {
        e.preventDefault();
        zoomOut();
      }

      if (e.key === "0") {
        e.preventDefault();
        resetZoom();
      }
    };

    window.addEventListener("keydown", handleKey);

    return () => {
      window.removeEventListener("keydown", handleKey);
    };
  }, []);

  return {
    zoom,
    showZoomUI,
    containerRef,

    zoomIn,
    zoomOut,
    resetZoom,
  };
};
