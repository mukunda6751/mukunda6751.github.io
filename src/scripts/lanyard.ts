interface Sample {
  x: number;
  y: number;
  t: number;
}

interface LanyardElements {
  stage: HTMLElement;
  card: HTMLElement;
  clip: HTMLElement | null;
  strapSvg: SVGSVGElement | null;
  strapPaths: SVGPathElement[];
  readout: HTMLElement | null;
}

const MAX_DT = 0.032; // clamp frame step for tab-switch stability
const GRAVITY = 1550; // px/s² downward pull
const STRAP_K_STRETCH = 420; // stiff radial restore when taut
const STRAP_K_SLACK = 42; // gentle restore when slightly compressed
const ANGULAR_RESTORE = 16; // soft centering bias toward vertical rest
const LINEAR_DAMPING = 2.35; // viscous air damping (higher = calmer settle)
const TILT_SPRING = 135; // card swivel spring stiffness
const TILT_DAMPING = 10.5; // card swivel damping
const MAX_TILT_DEG = 34;

function isReducedMotion(): boolean {
  const win = window as Window & { __prefersReducedMotion?: boolean };
  return (
    Boolean(win.__prefersReducedMotion) ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function initSingleLanyard(stage: HTMLElement): () => void {
  const card = stage.querySelector<HTMLElement>("[data-lanyard-card]");
  if (!card) return () => {};

  const clip = stage.querySelector<HTMLElement>("[data-lanyard-clip]");
  const strapSvg = stage.querySelector<SVGSVGElement>("[data-lanyard-strap]");
  const strapPaths = strapSvg
    ? Array.from(strapSvg.querySelectorAll<SVGPathElement>("[data-strap-path]"))
    : [];
  const scope = stage.closest("[data-lanyard-scope]") ?? document;
  const readout = scope.querySelector<HTMLElement>("[data-lanyard-readout]");

  const els: LanyardElements = {
    stage,
    card,
    clip,
    strapSvg,
    strapPaths,
    readout,
  };

  let stageWidth = stage.clientWidth || 420;
  let stageHeight = stage.clientHeight || 520;
  let restLength = stageHeight < 460 ? 48 : 66;
  let pivotX = stageWidth / 2;
  let pivotY = 8;

  // Physics state (attachment point relative to pivot)
  let x = 0;
  let y = restLength;
  let vx = 0;
  let vy = 0;
  let tilt = 0; // degrees
  let tiltVel = 0;

  let dragging = false;
  let pointerId: number | null = null;
  let grabOffsetX = 0;
  let grabOffsetY = 0;
  let samples: Sample[] = [];
  let rafId = 0;
  let lastTs = 0;
  let lastReadoutText = "";

  const measure = () => {
    stageWidth = stage.clientWidth || 420;
    stageHeight = stage.clientHeight || 575;
    restLength = window.innerWidth < 640 ? 40 : stageHeight < 520 ? 46 : 56;
    pivotX = stageWidth / 2;
    pivotY = 8;

    if (els.strapSvg) {
      els.strapSvg.setAttribute("viewBox", `0 0 ${stageWidth} ${stageHeight}`);
    }
  };

  const setReadout = (mode: "REST" | "LIVE" | "DRAG" | "STATIC", deg: number) => {
    if (!els.readout) return;
    const rounded = Math.abs(deg) < 0.05 ? 0 : deg;
    const sign = rounded > 0 ? "+" : rounded < 0 ? "-" : "";
    const formatted = `${mode} · ${sign}${Math.abs(rounded).toFixed(1).padStart(4, "0")}°`;
    if (formatted !== lastReadoutText) {
      lastReadoutText = formatted;
      els.readout.textContent = formatted;
    }
  };

  const render = (mode?: "REST" | "LIVE" | "DRAG" | "STATIC") => {
    const endX = pivotX + x;
    const endY = pivotY + y;

    // Strap angle so clip follows strap direction naturally
    const strapAngleRad = Math.atan2(x, Math.max(8, y));
    const strapAngleDeg = -strapAngleRad * (180 / Math.PI);

    // Slight natural quadratic bow perpendicular to strap motion when swinging/slack
    const midX = pivotX + x * 0.5;
    const midY = pivotY + y * 0.5;
    const bowAmount = clamp(-vx * 0.018, -22, 22);
    const ctrlX = midX + bowAmount;
    const ctrlY = midY + Math.max(0, (restLength - Math.hypot(x, y)) * 0.28);

    const pathD = `M ${pivotX.toFixed(1)} ${pivotY.toFixed(1)} Q ${ctrlX.toFixed(1)} ${ctrlY.toFixed(1)} ${endX.toFixed(1)} ${endY.toFixed(1)}`;
    for (const p of els.strapPaths) {
      p.setAttribute("d", pathD);
    }

    if (els.clip) {
      els.clip.style.transform = `translate3d(${(endX - els.clip.offsetWidth / 2).toFixed(1)}px, ${(endY - 6).toFixed(1)}px, 0) rotate(${(strapAngleDeg * 0.65).toFixed(2)}deg)`;
    }

    const cardWidth = els.card.offsetWidth || 264;
    const cardLeft = endX - cardWidth / 2;
    const cardTop = endY + 12;

    els.card.style.transform = `translate3d(${cardLeft.toFixed(1)}px, ${cardTop.toFixed(1)}px, 0) rotate(${tilt.toFixed(2)}deg)`;

    const activeMode =
      mode ?? (isReducedMotion() ? "STATIC" : dragging ? "DRAG" : rafId ? "LIVE" : "REST");
    setReadout(activeMode, tilt);
  };

  const snapToRest = (mode: "REST" | "STATIC" = "REST") => {
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
    x = 0;
    y = restLength;
    vx = 0;
    vy = 0;
    tilt = 0;
    tiltVel = 0;
    dragging = false;
    render(mode);
  };

  const step = (ts: number) => {
    if (isReducedMotion()) {
      snapToRest("STATIC");
      return;
    }

    const dt = lastTs ? Math.min(MAX_DT, (ts - lastTs) / 1000) : 1 / 60;
    lastTs = ts;

    if (!dragging) {
      // Pendulum forces
      const dist = Math.hypot(x, y) || 0.001;
      const nx = x / dist;
      const ny = y / dist;
      const stretch = dist - restLength;

      const radialK = stretch > 0 ? STRAP_K_STRETCH : STRAP_K_SLACK;
      const fxStrap = -nx * stretch * radialK;
      const fyStrap = -ny * stretch * radialK;

      // Soft horizontal centering force so long hangs always settle cleanly under pivot
      const fxCenter = -x * ANGULAR_RESTORE;

      const ax = fxStrap + fxCenter - vx * LINEAR_DAMPING;
      const ay = GRAVITY + fyStrap - vy * LINEAR_DAMPING;

      vx += ax * dt;
      vy += ay * dt;
      x += vx * dt;
      y += vy * dt;

      // Keep badge comfortably bounded in viewport
      const maxX = Math.max(90, stageWidth * 0.42);
      const maxY = Math.max(restLength + 54, stageHeight * 0.36);
      if (Math.abs(x) > maxX) {
        x = Math.sign(x) * maxX;
        vx *= -0.45;
      }
      if (y < 18) {
        y = 18;
        vy *= -0.35;
      } else if (y > maxY) {
        y = maxY;
        vy *= -0.35;
      }

      // Secondary rigid-card rotational inertia driven by pendulum angle & lateral lag
      const targetTilt = clamp(
        -Math.atan2(x, Math.max(24, y)) * (180 / Math.PI) * 0.92 - vx * 0.016,
        -MAX_TILT_DEG,
        MAX_TILT_DEG
      );
      const tiltAcc = (targetTilt - tilt) * TILT_SPRING - tiltVel * TILT_DAMPING;
      tiltVel += tiltAcc * dt;
      tilt += tiltVel * dt;

      const energy =
        Math.abs(x) +
        Math.abs(y - restLength) +
        Math.abs(vx) * 0.04 +
        Math.abs(vy) * 0.04 +
        Math.abs(tilt) * 0.25 +
        Math.abs(tiltVel) * 0.05;

      if (energy < 0.35) {
        snapToRest("REST");
        return;
      }
    } else {
      // While dragging, still give the card slight physical lag tilt from movement velocity
      const latest = samples[samples.length - 1];
      const prev = samples[0];
      let dragVx = 0;
      if (latest && prev && latest.t > prev.t) {
        dragVx = (latest.x - prev.x) / ((latest.t - prev.t) / 1000);
      }
      const targetTilt = clamp(-dragVx * 0.018 - x * 0.08, -MAX_TILT_DEG, MAX_TILT_DEG);
      const tiltAcc = (targetTilt - tilt) * TILT_SPRING - tiltVel * TILT_DAMPING;
      tiltVel += tiltAcc * dt;
      tilt += tiltVel * dt;
    }

    render(dragging ? "DRAG" : "LIVE");
    rafId = window.requestAnimationFrame(step);
  };

  const ensureLoop = () => {
    if (isReducedMotion() || rafId) return;
    lastTs = 0;
    rafId = window.requestAnimationFrame(step);
  };

  const onPointerDown = (event: PointerEvent) => {
    if (isReducedMotion()) return;
    if (event.button !== 0 && event.pointerType === "mouse") return;

    event.preventDefault();
    dragging = true;
    pointerId = event.pointerId;
    els.card.setPointerCapture(pointerId);
    els.card.classList.add("is-dragging");
    els.stage.classList.add("is-dragging");

    const rect = els.stage.getBoundingClientRect();
    const px = event.clientX - rect.left - pivotX;
    const py = event.clientY - rect.top - pivotY;
    grabOffsetX = px - x;
    grabOffsetY = py - y;
    vx = 0;
    vy = 0;
    samples = [{ x, y, t: performance.now() }];

    ensureLoop();
  };

  const onPointerMove = (event: PointerEvent) => {
    if (!dragging || event.pointerId !== pointerId) return;

    const rect = els.stage.getBoundingClientRect();
    const rawX = event.clientX - rect.left - pivotX - grabOffsetX;
    const rawY = event.clientY - rect.top - pivotY - grabOffsetY;

    const maxX = Math.max(90, stageWidth * 0.42);
    const maxY = Math.max(restLength + 54, stageHeight * 0.36);

    x = clamp(rawX, -maxX, maxX);
    y = clamp(rawY, 18, maxY);

    const now = performance.now();
    samples.push({ x, y, t: now });
    // Retain last 85ms of motion for accurate flick velocity
    samples = samples.filter((s) => now - s.t <= 85);
  };

  const endDrag = (event: PointerEvent) => {
    if (!dragging || event.pointerId !== pointerId) return;
    dragging = false;
    els.card.classList.remove("is-dragging");
    els.stage.classList.remove("is-dragging");

    if (pointerId !== null && els.card.hasPointerCapture(pointerId)) {
      els.card.releasePointerCapture(pointerId);
    }
    pointerId = null;

    if (samples.length >= 2) {
      const first = samples[0];
      const last = samples[samples.length - 1];
      const dtSec = Math.max(0.012, (last.t - first.t) / 1000);
      vx = clamp((last.x - first.x) / dtSec, -1200, 1200);
      vy = clamp((last.y - first.y) / dtSec, -900, 900);
    }
    samples = [];
    ensureLoop();
  };

  const onPointerEnter = (event: PointerEvent) => {
    if (isReducedMotion() || dragging || event.pointerType !== "mouse") return;
    const speed = Math.hypot(vx, vy);
    if (speed < 40) {
      const rect = els.card.getBoundingClientRect();
      const dir = event.clientX < rect.left + rect.width / 2 ? 1 : -1;
      vx += dir * 135;
      tiltVel += -dir * 45;
      ensureLoop();
    }
  };

  const onResize = () => {
    measure();
    if (!dragging) {
      y = clamp(y, 18, Math.max(restLength + 54, stageHeight * 0.36));
      if (!rafId) {
        y = restLength;
      }
    }
    render(isReducedMotion() ? "STATIC" : dragging ? "DRAG" : rafId ? "LIVE" : "REST");
  };

  const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  const onMotionChange = () => {
    if (isReducedMotion()) {
      els.stage.dataset.reducedMotion = "true";
      snapToRest("STATIC");
    } else {
      els.stage.dataset.reducedMotion = "false";
      render("REST");
    }
  };

  // Initialize
  measure();
  if (isReducedMotion()) {
    els.stage.dataset.reducedMotion = "true";
    snapToRest("STATIC");
  } else {
    els.stage.dataset.reducedMotion = "false";
    // Subtle entrance sway so the physical pass feels alive right away
    x = 18;
    y = restLength + 2;
    vx = -38;
    tilt = -4.5;
    render("LIVE");
    ensureLoop();
  }

  els.card.addEventListener("pointerdown", onPointerDown);
  els.card.addEventListener("pointermove", onPointerMove);
  els.card.addEventListener("pointerup", endDrag);
  els.card.addEventListener("pointercancel", endDrag);
  els.card.addEventListener("pointerenter", onPointerEnter);
  window.addEventListener("resize", onResize, { passive: true });

  if (typeof motionQuery.addEventListener === "function") {
    motionQuery.addEventListener("change", onMotionChange);
  } else if (typeof motionQuery.addListener === "function") {
    motionQuery.addListener(onMotionChange);
  }

  return () => {
    if (rafId) window.cancelAnimationFrame(rafId);
    els.card.removeEventListener("pointerdown", onPointerDown);
    els.card.removeEventListener("pointermove", onPointerMove);
    els.card.removeEventListener("pointerup", endDrag);
    els.card.removeEventListener("pointercancel", endDrag);
    els.card.removeEventListener("pointerenter", onPointerEnter);
    window.removeEventListener("resize", onResize);
    if (typeof motionQuery.removeEventListener === "function") {
      motionQuery.removeEventListener("change", onMotionChange);
    }
  };
}

export function initLanyards(): void {
  const stages = document.querySelectorAll<HTMLElement>("[data-lanyard-stage]");
  stages.forEach((stage) => {
    if (stage.dataset.lanyardReady === "true") return;
    stage.dataset.lanyardReady = "true";
    initSingleLanyard(stage);
  });
}
