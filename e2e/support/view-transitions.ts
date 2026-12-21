/**
 * Observes navigation View Transitions (ADR-0012) from a spec: which view-transition
 * animations ran while a step happened.
 */
import type { Page } from '@playwright/test';

/** One animation the browser ran on a view-transition pseudo-element. */
export interface ViewTransitionAnimation {
  /** e.g. `::view-transition-group(root)`, `::view-transition-new(dashboard-header-<id>)`. */
  pseudoElement: string;
  /** In milliseconds. */
  duration: number;
  /** The animation's timing function, e.g. `cubic-bezier(0.16, 1, 0.3, 1)`. */
  easing: string;
}

interface Recorder {
  pending: Promise<void>[];
  animations: ViewTransitionAnimation[];
}

declare global {
  interface Window {
    __viewTransitionRecorder?: Recorder;
  }
}

/**
 * Runs `action` (a click, a `goBack`, an `expect` on the new page…) and returns the
 * view-transition animations that ran meanwhile: empty when no view transition started, or
 * when one started but did not animate (reduced motion). Await the navigation's end inside
 * `action`. Records in the current document, so it sees client-side navigations, not full
 * page loads.
 */
export async function viewTransitionAnimationsDuring(
  page: Page,
  action: () => Promise<unknown>,
): Promise<ViewTransitionAnimation[]> {
  await page.evaluate(startRecording);
  await action();
  return page.evaluate(stopRecording);
}

/**
 * The view-transition animations that moved something while `action` ran: those of
 * `viewTransitionAnimationsDuring` that last longer than 0ms. React adds instant (0ms)
 * housekeeping animations to the pseudo-elements of every view transition it starts, even
 * under reduced motion; they move nothing, so a spec asserting on motion ignores them.
 */
export async function viewTransitionMotionDuring(
  page: Page,
  action: () => Promise<unknown>,
): Promise<ViewTransitionAnimation[]> {
  const animations = await viewTransitionAnimationsDuring(page, action);
  return animations.filter((animation) => animation.duration > 0);
}

/**
 * `viewTransitionMotionDuring` for a full page load: records from before the page's first
 * script, so it sees the view transitions React's server-rendered stream starts as Suspense
 * boundaries reveal. `load` loads the page and waits for what it needs.
 */
export async function viewTransitionMotionDuringLoad(
  page: Page,
  load: () => Promise<unknown>,
): Promise<ViewTransitionAnimation[]> {
  await page.addInitScript(startRecording);
  await load();
  const animations = await page.evaluate(stopRecording);
  return animations.filter((animation) => animation.duration > 0);
}

/*
 * Runs in the page. The animations exist only between a transition's `ready` and `finished`,
 * so each `document.startViewTransition` call (React's, or a test's) is wrapped to read them
 * the moment it is ready.
 */
function startRecording(): void {
  const recorder: Recorder = { pending: [], animations: [] };
  window.__viewTransitionRecorder = recorder;

  const original = Document.prototype.startViewTransition;
  document.startViewTransition = function (this: Document, ...args) {
    const transition = original.apply(this, args);
    recorder.pending.push(
      transition.ready.then(
        () => {
          for (const animation of document.documentElement.getAnimations({ subtree: true })) {
            const effect = animation.effect;
            if (!(effect instanceof KeyframeEffect)) continue;
            const pseudoElement = effect.pseudoElement ?? '';
            if (!pseudoElement.startsWith('::view-transition')) continue;
            recorder.animations.push({
              pseudoElement,
              duration: Number(effect.getComputedTiming().duration),
              easing: effect.getKeyframes()[0]?.easing ?? effect.getTiming().easing ?? '',
            });
          }
        },
        // A skipped transition (e.g. superseded by the next navigation) ran no animation.
        () => undefined,
      ),
    );
    return transition;
  } as typeof document.startViewTransition;
}

async function stopRecording(): Promise<ViewTransitionAnimation[]> {
  const recorder = window.__viewTransitionRecorder;
  if (!recorder) throw new Error('viewTransitionAnimationsDuring: recording never started');
  await Promise.all(recorder.pending);
  delete (document as { startViewTransition?: unknown }).startViewTransition;
  delete window.__viewTransitionRecorder;
  return recorder.animations;
}

/**
 * Turns off the Analytics sections' fade-in (`section-reveal`) on every page this `page` loads,
 * for specs that measure a section or point the mouse at it the moment it shows: while a section
 * fades in, it takes no pointer events and its box is the snapshot's. Its own spec checks it.
 */
export async function withoutSectionReveal(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const style = document.createElement('style');
    style.textContent = '::view-transition-new(.section-reveal) { animation: none !important; }';
    // The sections stream in while the page still parses: the style goes in as soon as there
    // is a root element to hold it.
    if (document.documentElement) {
      document.documentElement.append(style);
      return;
    }
    new MutationObserver((_, observer) => {
      if (!document.documentElement) return;
      observer.disconnect();
      document.documentElement.append(style);
    }).observe(document, { childList: true });
  });
}

/**
 * Makes every view-transition animation of the current document last `ms`, so a step taken
 * right after a navigation lands while its view transition still runs.
 */
export async function slowViewTransitions(page: Page, ms = 1500): Promise<void> {
  await page.addStyleTag({
    content: `::view-transition-group(*), ::view-transition-old(*), ::view-transition-new(*) { animation-duration: ${ms}ms !important; }`,
  });
}
