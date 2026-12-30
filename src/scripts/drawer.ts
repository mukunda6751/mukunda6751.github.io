const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(",");

function getFocusable(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => el.offsetParent !== null || el === document.activeElement
  );
}

export function initProjectDrawers(): void {
  const root = document.querySelector<HTMLElement>("[data-drawer-root]");
  if (!root || root.dataset.drawerReady === "true") return;
  root.dataset.drawerReady = "true";

  const backdrop = root.querySelector<HTMLElement>("[data-drawer-backdrop]");
  const panels = Array.from(root.querySelectorAll<HTMLElement>("[data-drawer-panel]"));
  const triggers = Array.from(document.querySelectorAll<HTMLElement>("[data-drawer-open]"));

  if (!backdrop || panels.length === 0) return;

  let activePanel: HTMLElement | null = null;
  let lastTrigger: HTMLElement | null = null;
  let previousOverflow = "";

  const openDrawer = (projectId: string, trigger?: HTMLElement | null) => {
    const target = panels.find((panel) => panel.dataset.drawerPanel === projectId);
    if (!target) return;

    if (activePanel && activePanel !== target) {
      activePanel.dataset.open = "false";
      activePanel.setAttribute("aria-hidden", "true");
      activePanel.setAttribute("inert", "");
    }

    lastTrigger = trigger ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    activePanel = target;

    previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    root.dataset.open = "true";
    root.removeAttribute("aria-hidden");
    backdrop.dataset.open = "true";

    target.dataset.open = "true";
    target.removeAttribute("aria-hidden");
    target.removeAttribute("inert");
    target.scrollTop = 0;

    // Move focus to close button after frame so transition feels snappy
    const closeBtn = target.querySelector<HTMLElement>("[data-drawer-close]");
    window.requestAnimationFrame(() => {
      closeBtn?.focus({ preventScroll: true });
    });

    // Play video if present and not reduced-motion
    const video = target.querySelector<HTMLVideoElement>("video");
    const reduced =
      Boolean((window as Window & { __prefersReducedMotion?: boolean }).__prefersReducedMotion) ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (video && !reduced) {
      video.play().catch(() => {
        // Ignore autoplay restrictions
      });
    }
  };

  const closeDrawer = () => {
    if (!activePanel) return;

    const closingPanel = activePanel;
    const video = closingPanel.querySelector<HTMLVideoElement>("video");
    if (video) {
      video.pause();
    }

    closingPanel.dataset.open = "false";
    closingPanel.setAttribute("aria-hidden", "true");
    closingPanel.setAttribute("inert", "");

    backdrop.dataset.open = "false";
    root.dataset.open = "false";
    root.setAttribute("aria-hidden", "true");

    document.body.style.overflow = previousOverflow;
    activePanel = null;

    if (lastTrigger && typeof lastTrigger.focus === "function") {
      lastTrigger.focus({ preventScroll: true });
    }
    lastTrigger = null;
  };

  triggers.forEach((trigger) => {
    trigger.addEventListener("click", () => {
      const id = trigger.dataset.drawerOpen;
      if (id) openDrawer(id, trigger);
    });
  });

  backdrop.addEventListener("click", closeDrawer);

  root.querySelectorAll<HTMLElement>("[data-drawer-close]").forEach((btn) => {
    btn.addEventListener("click", closeDrawer);
  });

  document.addEventListener("keydown", (event) => {
    if (!activePanel) return;

    if (event.key === "Escape") {
      event.preventDefault();
      closeDrawer();
      return;
    }

    if (event.key === "Tab") {
      const focusables = getFocusable(activePanel);
      if (focusables.length === 0) return;

      const first = focusables[0];
      const last = focusables[focusables.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  });
}
