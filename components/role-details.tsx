"use client";

import { useRef } from "react";

/**
 * Collapsible role details. Opening eases out with a small overshoot; closing dips a touch
 * before it folds away. Falls back to the native toggle for reduced motion.
 */
export default function RoleDetails({ children }: { children: React.ReactNode }) {
  const details = useRef<HTMLDetailsElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const anim = useRef<Animation | null>(null);

  function toggle(e: React.MouseEvent) {
    const el = details.current;
    const panel = body.current;
    if (!el || !panel) return;
    e.preventDefault();

    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    // A click mid-animation reverses it; otherwise flip the current state.
    const state = el.dataset.state;
    const opening = state === "closing" ? true : state === "opening" ? false : !el.open;
    anim.current?.cancel();

    if (reduced || typeof panel.animate !== "function") {
      el.open = opening;
      return;
    }

    if (opening) {
      el.open = true;
      el.dataset.state = "opening";
      const h = panel.scrollHeight;
      const px = (n: number) => `${Math.round(h * n)}px`;
      const ease = "cubic-bezier(0.25, 0.8, 0.4, 1)";
      const a = panel.animate(
        [
          { height: "0px", opacity: 0, offset: 0, easing: ease },
          { height: px(1.14), opacity: 1, offset: 0.4, easing: ease },
          { height: px(0.95), offset: 0.64, easing: ease },
          { height: px(1.03), offset: 0.84, easing: ease },
          { height: px(1), offset: 1 },
        ],
        { duration: 720 }
      );
      anim.current = a;
      const done = () => {
        if (anim.current !== a) return;
        anim.current = null;
        delete el.dataset.state;
      };
      a.onfinish = a.oncancel = done;
      setTimeout(done, 720 + 80);
    } else {
      el.dataset.state = "closing";
      const h = panel.getBoundingClientRect().height;
      const a = panel.animate(
        [
          { height: `${h}px`, opacity: 1, offset: 0, easing: "cubic-bezier(0.2, 0.7, 0.4, 1)" },
          { height: `${Math.round(h * 1.1)}px`, opacity: 1, offset: 0.22, easing: "cubic-bezier(0.5, 0, 0.75, 0.4)" },
          { height: "0px", opacity: 0, offset: 1 },
        ],
        { duration: 420 }
      );
      anim.current = a;
      const done = () => {
        if (anim.current !== a) return;
        el.open = false;
        anim.current = null;
        delete el.dataset.state;
      };
      a.onfinish = done;
      setTimeout(done, 420 + 80);
    }
  }

  return (
    <details ref={details} className="mt-1 text-sm text-mute">
      <summary onClick={toggle} className="-my-0.5 cursor-pointer select-none py-0.5 hover:text-fg">Details</summary>
      <div ref={body} className="overflow-hidden">
        {children}
      </div>
    </details>
  );
}
