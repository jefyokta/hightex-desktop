export function scrollToFormSection(target: HTMLElement | null) {
  const panel = target?.closest("#workspace-content");
  if (!panel || !target) return;

  panel.scrollTo({
    top:
      panel.scrollTop +
      target.getBoundingClientRect().top -
      panel.getBoundingClientRect().top,
    behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "instant"
      : "smooth",
  });
  target.focus({ preventScroll: true });
}
