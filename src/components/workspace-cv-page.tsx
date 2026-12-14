import { useLayoutEffect, useRef, type ComponentProps } from "react";
import { ProfileCVPage } from "./profile-cv-page";

/** Fit the workspace view without reflowing the shared, fixed-size CV paper. */
export function WorkspaceCVPage(props: ComponentProps<typeof ProfileCVPage>) {
  const viewport = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const frame = viewport.current;
    const page = sheet.current;
    if (!frame || !page) return;

    const fit = () => {
      if (!page.offsetWidth || !frame.clientWidth) return;
      const scale = Math.min(1, frame.clientWidth / page.offsetWidth);
      page.style.transform = `scale(${scale})`;
      frame.style.height = `${Math.ceil(page.offsetHeight * scale)}px`;
    };
    // A height update also notifies the frame. Only a width change can affect
    // the scale, and the unscaled sheet must keep its intrinsic height.
    let pending = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(pending);
      pending = requestAnimationFrame(fit);
    });
    observer.observe(frame);
    observer.observe(page);
    fit();
    return () => {
      observer.disconnect();
      cancelAnimationFrame(pending);
    };
  }, []);

  return (
    <div ref={viewport} className="flex min-w-0 items-start justify-center overflow-clip">
      <div ref={sheet} className="w-max shrink-0 origin-top">
        <ProfileCVPage {...props} />
      </div>
    </div>
  );
}
