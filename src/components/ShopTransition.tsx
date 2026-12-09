"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useTransition,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";

type ShopTransitionValue = {
  /** True while a shop navigation (filter / sort / view / tile / clear) is in flight. */
  isPending: boolean;
  /** Navigate without scrolling, tracking the scroll position so it can be
      restored if the page height collapses while the new results load. */
  navigate: (url: string) => void;
};

const ShopTransitionContext = createContext<ShopTransitionValue | null>(null);

/**
 * Shared shop-navigation state for the /shop page.
 *
 * Why this exists — two things the plain <Suspense> restructure could not
 * do on its own, both observed live on aatrendbd (2026-12-03):
 *
 * 1. No spinner on a filter click. App Router navigations run inside a
 *    React transition, and for an already-revealed Suspense boundary React
 *    keeps showing the OLD products until the new payload arrives — the
 *    <Suspense fallback> only ever flashes on the first load. So the grid
 *    needs its own pending state: every shop navigation goes through
 *    startTransition here, and isPending drives a spinner overlay over
 *    the grid area (see ShopGridArea below).
 *
 * 2. Scroll jump to the top. scroll:false (already on every router.push)
 *    stops the router itself from scrolling, but when a filter shrinks the
 *    result set (17 → 1) the document gets shorter and the browser clamps
 *    scrollY to the new maximum — that clamp is the jump. Two defences:
 *    the grid area keeps a min-height (below), and when a navigation
 *    settles we restore the saved scroll position, unless the user
 *    scrolled themselves (wheel / touch) while the results were loading.
 */
export function ShopTransitionProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const savedY = useRef(0);
  const navigated = useRef(false);
  const userScrolled = useRef(false);

  const navigate = useCallback(
    (url: string) => {
      savedY.current = window.scrollY;
      navigated.current = true;
      userScrolled.current = false;
      startTransition(() => {
        router.push(url, { scroll: false });
      });
    },
    [router],
  );

  // A wheel / touch scroll during a pending navigation is the user taking
  // control — never yank them back afterwards.
  useEffect(() => {
    const onUserScroll = () => {
      userScrolled.current = true;
    };
    window.addEventListener("wheel", onUserScroll, { passive: true });
    window.addEventListener("touchmove", onUserScroll, { passive: true });
    return () => {
      window.removeEventListener("wheel", onUserScroll);
      window.removeEventListener("touchmove", onUserScroll);
    };
  }, []);

  // When a navigation settles, the page must be where the user left it.
  // useLayoutEffect (not useEffect) so the correction happens before the
  // browser paints the clamped position — otherwise the jump to the top
  // flashes on screen first. A second restore on the next animation
  // frame covers layout shifts from images/fonts loading in after.
  useLayoutEffect(() => {
    if (isPending || !navigated.current) return;
    navigated.current = false;
    if (userScrolled.current) return;
    const y = savedY.current;
    if (y <= 0) return;
    const restore = () => {
      if (userScrolled.current) return;
      if (Math.abs(window.scrollY - y) > 4) window.scrollTo(0, y);
    };
    restore();
    const raf = requestAnimationFrame(restore);
    return () => cancelAnimationFrame(raf);
  }, [isPending]);

  return (
    <ShopTransitionContext.Provider value={{ isPending, navigate }}>
      {children}
    </ShopTransitionContext.Provider>
  );
}

export function useShopTransition(): ShopTransitionValue {
  const ctx = useContext(ShopTransitionContext);
  if (!ctx) {
    throw new Error("useShopTransition must be used inside <ShopTransitionProvider>");
  }
  return ctx;
}

/**
 * The product-grid area: keeps a minimum height so a short result set
 * cannot collapse the page under the user's scroll position, and shows a
 * spinner overlay over the (still visible) old products while a shop
 * navigation is in flight. The overlay is the spinner the user asked for
 * — it appears the instant a filter is clicked, not only after the new
 * products arrive.
 */
export function ShopGridArea({ children }: { children: ReactNode }) {
  const { isPending } = useShopTransition();
  return (
    <div className="relative min-h-[600px]">
      {children}
      {isPending && (
        <div
          className="absolute inset-0 z-10 flex flex-col items-center bg-white/70 pt-16"
          role="status"
          aria-live="polite"
        >
          <span
            className="h-10 w-10 animate-spin rounded-full border-4 border-zinc-200 border-t-orange-600"
            aria-hidden="true"
          />
          <span className="mt-3 text-base font-bold text-zinc-700">Loading products…</span>
        </div>
      )}
    </div>
  );
}
