import { useLayoutEffect, useRef, type PropsWithChildren } from "react";

export function SplashViewport({ children }: PropsWithChildren) {
  const content = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const element = content.current;
    const viewport = element?.parentElement;
    if (!element || !viewport) return;

    // Measure the responsive layout before transforms. Reserve the native drag
    // strip even when a short window or increased browser zoom requires scaling.
    const fit = () => {
      const scale = Math.min(
        1,
        viewport.clientWidth / element.offsetWidth,
        viewport.clientHeight / element.offsetHeight,
      );
      element.style.setProperty("--splash-fit", String(scale));
    };
    const observer = new ResizeObserver(fit);
    observer.observe(viewport);
    observer.observe(element);
    fit();
    return () => observer.disconnect();
  }, []);

  return (
    <div className="splash-screen splash-viewport bg-background text-foreground">
      <div className="drag-bar shrink-0" aria-hidden="true" />
      <div className="splash-stage">
        <div ref={content} className="splash-content">{children}</div>
      </div>
    </div>
  );
}
