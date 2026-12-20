/*! vanilla-slider v0.3.0 | MIT License | https://github.com/gpizzimenti/vanilla-slider */
import { getSiblings, isScrollable } from "../domUtils/domUtils.min.js";

/** Library version (SemVer). Written by scripts/set-version.mjs on `npm version`. */
export const VERSION = "0.3.0";

/*-----------------------------------------------------------------------------------------------*/

/**
 * Per-axis property names, so the component logic is written once for both orientations.
 * - scrollPos / scrollSize / clientSize / clientStart: element properties
 * - start / end / size: DOMRect properties (also used on IntersectionObserverEntry rects)
 * - pointer: PointerEvent coordinate;  scrollKey: scrollTo() option
 * - canStart / canEnd: keys returned by isScrollable();  classStart / classEnd: keys of `classes`
 */
const AXES = Object.freeze({
	horizontal: Object.freeze({
		scrollPos: "scrollLeft",
		scrollSize: "scrollWidth",
		clientSize: "clientWidth",
		clientStart: "clientLeft",
		start: "left",
		end: "right",
		size: "width",
		pointer: "clientX",
		scrollKey: "left",
		canStart: "left",
		canEnd: "right",
		classStart: "scrolledLeft",
		classEnd: "scrolledRight",
	}),
	vertical: Object.freeze({
		scrollPos: "scrollTop",
		scrollSize: "scrollHeight",
		clientSize: "clientHeight",
		clientStart: "clientTop",
		start: "top",
		end: "bottom",
		size: "height",
		pointer: "clientY",
		scrollKey: "top",
		canStart: "up",
		canEnd: "down",
		classStart: "scrolledUp",
		classEnd: "scrolledDown",
	}),
});

/**
 * Default options. Every identifier the component reads from or writes to the DOM
 * (ids, class names, CSS custom properties, custom events) can be overridden per instance.
 * Native events (scroll, scrollend, focusin, pointer*) are not configurable.
 */
export const VANILLA_SLIDER_DEFAULTS = Object.freeze({
	/**
	 * Scroll axis: "horizontal" or "vertical". Fixed for the lifetime of the instance.
	 * The container needs a constrained height and overflow-y: auto for "vertical".
	 */
	orientation: "horizontal",

	/**
	 * Apply ARIA attributes (role, aria-roledescription, aria-label on container and slides, and
	 * aria-hidden on slides that are not visible). Set to false to leave ARIA entirely to you.
	 * The focus handling (scrolling a slide into view when it receives keyboard focus) is not ARIA
	 * and stays active.
	 */
	applyAria: true,

	/** Accessible name of the carousel (used only if the container has no aria-label/-labelledby). */
	ariaLabel: "Carousel",

	/**
	 * Fraction (0-1] of a slide that must be visible to count as visible (class `visible`, `show`
	 * event). Measured along the scroll axis against min(slide size, container size), so a slide
	 * larger than the container counts as visible once it fills the container.
	 */
	visibleRatio: 0.8,

	/** Accessible name of each slide (used only if the slide has no aria-label/-labelledby). */
	slideLabel: (n, total) => `${n} of ${total}`,

	/**
	 * Distance in px from each edge over which the scroll-shadow variables ramp from 0 to 1, so
	 * each edge shadow depends on how far that edge is from the content's end. null keeps the
	 * legacy behaviour: linear scroll progress over the whole range (top = progress,
	 * bottom = 1 - progress).
	 */
	shadowRange: null,

	/**
	 * What the prev / next buttons move by: "slide" = one slide (goToPrevSlide / goToNextSlide),
	 * "page" = as many slides as are currently visible (shiftSlides()), like the mouse swipe,
	 * "shift" = one slide, or a page when the Shift key is held (click, Enter or Space).
	 */
	buttonStep: "slide",

	/**
	 * Keep a prev / next button pressed (mouse, touch, pen, or Enter / Space) for longer than
	 * 300ms to scroll continuously, with snapping suspended until it is released.
	 */
	holdToScroll: true,

	/** Speed of the press-and-hold scroll, in px per second. */
	holdSpeed: 600,

	/**
	 * URL of the `scrollend` polyfill, loaded with a dynamic import() only in browsers without
	 * native support. Resolved relative to this module, so it works when the library is served
	 * together with its `polyfills/` folder (repo, GitHub Pages, jsDelivr). Set to null to skip
	 * it: a built-in timer fallback is used instead.
	 */
	scrollendPolyfill: new URL(
		"../polyfills/scrollend.polyfill.min.js",
		import.meta.url,
	).href,

	/** Element ids used as a last-resort lookup for the prev/next buttons. */
	ids: Object.freeze({
		btnPrev: "btnPrev",
		btnNext: "btnNext",
	}),

	/** Class names: read (slide, btnPrev, btnNext) and written (all the others). */
	classes: Object.freeze({
		slide: "slide",
		visible: "is-visible",
		scrolling: "scrolling",
		scrolledLeft: "scrolled-left",
		scrolledRight: "scrolled-right",
		scrolledUp: "scrolled-up",
		scrolledDown: "scrolled-down",
		scrollendPolyfilled: "scrollend-polyfilled",
		btnPrev: "btn-prev",
		btnNext: "btn-next",
	}),

	/** CSS custom properties written on the container. */
	cssVars: Object.freeze({
		shadowTop: "--scrollshadow-opacity-top",
		shadowBottom: "--scrollshadow-opacity-bottom",
	}),

	/** Custom event names: dispatched (show, hide) and listened to (imgLoad). */
	events: Object.freeze({
		show: "show",
		hide: "hide",
		imgLoad: "img-load",
	}),
});

const OPTION_GROUPS = ["ids", "classes", "cssVars", "events"];

/** Fine-grained thresholds: the observer must fire as the visible portion changes, not just at 0.8. */
const THRESHOLDS = Array.from({ length: 101 }, (_, i) => i / 100);

/** Merge user options over the defaults (one level deep for the identifier groups). */
function mergeOptions(options = {}) {
	const defaults = VANILLA_SLIDER_DEFAULTS;

	for (const key of Object.keys(options)) {
		if (!(key in defaults)) {
			console.warn(`VanillaSlider: unknown option "${key}" ignored.`);
		}
	}

	const orientation = options.orientation ?? defaults.orientation;

	if (!Object.hasOwn(AXES, orientation)) {
		console.warn(
			`VanillaSlider: invalid orientation "${orientation}", using "${defaults.orientation}".`,
		);
	}

	const BUTTON_STEPS = ["slide", "page", "shift"];
	const buttonStep = options.buttonStep ?? defaults.buttonStep;

	if (!BUTTON_STEPS.includes(buttonStep)) {
		console.warn(
			`VanillaSlider: invalid buttonStep "${buttonStep}", using "${defaults.buttonStep}".`,
		);
	}

	const merged = {
		buttonStep: BUTTON_STEPS.includes(buttonStep)
			? buttonStep
			: defaults.buttonStep,
		orientation: Object.hasOwn(AXES, orientation)
			? orientation
			: defaults.orientation,
		applyAria:
			typeof options.applyAria === "boolean"
				? options.applyAria
				: defaults.applyAria,
		ariaLabel: options.ariaLabel ?? defaults.ariaLabel,
		slideLabel: options.slideLabel ?? defaults.slideLabel,
		scrollendPolyfill:
			options.scrollendPolyfill === null || options.scrollendPolyfill === false
				? null
				: typeof options.scrollendPolyfill === "string" &&
						options.scrollendPolyfill
					? options.scrollendPolyfill
					: defaults.scrollendPolyfill,
		holdToScroll:
			typeof options.holdToScroll === "boolean"
				? options.holdToScroll
				: defaults.holdToScroll,
		holdSpeed:
			Number.isFinite(options.holdSpeed) && options.holdSpeed > 0
				? options.holdSpeed
				: defaults.holdSpeed,
		shadowRange:
			Number.isFinite(options.shadowRange) && options.shadowRange > 0
				? options.shadowRange
				: defaults.shadowRange,
		visibleRatio:
			Number.isFinite(options.visibleRatio) &&
			options.visibleRatio > 0 &&
			options.visibleRatio <= 1
				? options.visibleRatio
				: defaults.visibleRatio,
	};

	for (const group of OPTION_GROUPS) {
		merged[group] = { ...defaults[group] };

		for (const [key, value] of Object.entries(options[group] ?? {})) {
			if (!(key in defaults[group])) {
				console.warn(
					`VanillaSlider: unknown option "${group}.${key}" ignored.`,
				);
			} else if (typeof value === "string" && value) {
				merged[group][key] = value;
			}
		}
	}

	return merged;
}

/*-----------------------------------------------------------------------------------------------*/

export class VanillaSlider {
	/** One live instance per container: re-initializing replaces the previous one. */
	static #instances = new WeakMap();

	/** Library version, e.g. `VanillaSlider.version === "0.1.0"`. */
	static get version() {
		return VERSION;
	}

	/** Library version of this instance (same as the static one). */
	get version() {
		return VERSION;
	}

	// ── Private fields ───────────────────────────────────────────────────────────

	#scrollingContainer;
	#btnPrev;
	#btnNext;

	// Config
	#opts; // merged options
	#sel; // precomputed CSS selectors derived from the class names
	#axis; // property names for the configured orientation (see AXES)

	// Observers
	#resizeObserver;
	#mutationObserver;
	#slideObserver;

	// Bound event handlers
	#onScroll;
	#onScrollEnd;
	#onImgLoad;
	#buttonCleanups = []; // remove the listeners bound by #bindButton
	#onNativeDragStart;
	#onPointerDown;
	#onPointerUp;
	#onPointerCancel;
	#onClickCapture;
	#onFocusIn;

	// State
	#destroyed = false;
	#holdActive = false; // a press-and-hold scroll is running: snapping must stay suspended
	#snapped = null; // slide with a temporary inline scroll-snap-align
	#shadowRaf = 0; // pending requestAnimationFrame id for the shadows
	#scrollFallback = false; // true when scrollend polyfill failed to load
	#scrollFallbackTimer = 0;
	#suppressClick = false; // swallow the click that follows a mouse swipe
	#addedAria = []; // [element, attribute] pairs added by this instance
	#autoLabelled = new WeakSet(); // slides whose aria-label was generated by this instance
	#refreshRaf = 0; // pending refresh scheduled by the MutationObserver
	#snapSuspended = false; // CSS scroll-snap disabled during a programmatic scroll
	#savedSnapType = ""; // author's inline scroll-snap-type, restored after the scroll
	#snapRestoreTimer = 0; // safety net in case scrollend never arrives

	// ── Constructor ──────────────────────────────────────────────────────────────

	/**
	 * @param {HTMLElement} scrollingContainer
	 * @param {Object} [options] - See VANILLA_SLIDER_DEFAULTS for every key and its default.
	 * @param {"horizontal"|"vertical"} [options.orientation] - default "horizontal"
	 * @param {boolean} [options.applyAria] - default true; false = no ARIA attributes at all
	 * @param {string} [options.ariaLabel]
	 * @param {number} [options.visibleRatio] - 0 < ratio <= 1, default 0.8
	 * @param {number|null} [options.shadowRange] - px per-edge ramp of the scroll-shadow vars; null = linear progress
	 * @param {"slide"|"page"|"shift"} [options.buttonStep] - prev/next buttons move by one slide (default),
	 *   one page, or one slide / a page with Shift held
	 * @param {boolean} [options.holdToScroll] - default true: press and hold a button to scroll continuously
	 * @param {number} [options.holdSpeed] - px per second of the press-and-hold scroll, default 600
	 * @param {(n: number, total: number) => string} [options.slideLabel]
	 * @param {string|null} [options.scrollendPolyfill] - polyfill URL; null = timer fallback
	 * @param {Object} [options.ids]      - { btnPrev, btnNext }
	 * @param {Object} [options.classes]  - { slide, visible, scrolling, scrolledLeft, scrolledRight,
	 *                                        scrolledUp, scrolledDown, scrollendPolyfilled,
	 *                                        btnPrev, btnNext }
	 * @param {Object} [options.cssVars]  - { shadowTop, shadowBottom }
	 * @param {Object} [options.events]   - { show, hide, imgLoad }
	 */
	constructor(scrollingContainer, options = {}) {
		if (!scrollingContainer) {
			throw new Error(
				"VanillaSlider initialization failed: container is empty or not provided.",
			);
		}

		const previous = VanillaSlider.#instances.get(scrollingContainer);
		if (previous) {
			console.warn(
				"VanillaSlider: container already initialized, replacing the previous instance.",
			);
			previous.destroy();
		}

		this.#scrollingContainer = scrollingContainer;
		this.#opts = mergeOptions(options);
		this.#axis = AXES[this.#opts.orientation];

		const { classes: c, events: ev, ids } = this.#opts;
		const slideSel = `.${CSS.escape(c.slide)}`;

		this.#sel = {
			slide: slideSel,
			visibleSlide: `${slideSel}.${CSS.escape(c.visible)}`,
			btnPrev: `.${CSS.escape(c.btnPrev)}`,
			btnNext: `.${CSS.escape(c.btnNext)}`,
		};

		const slides = scrollingContainer.querySelectorAll(this.#sel.slide);

		if (!slides?.length) {
			throw new Error("VanillaSlider initialization failed: no slides found.");
		}

		VanillaSlider.#instances.set(scrollingContainer, this);

		// Version stamp, readable as container.dataset.vanillasliderVersion.
		scrollingContainer.dataset.vanillasliderVersion = VERSION;

		this.#setupContainerAria();
		this.#setupSlidesAria();
		this.#observeSlides();

		// Scoped lookup first, global id only as last resort.
		const findButton = (id, selector) =>
			scrollingContainer.querySelector(selector) ??
			scrollingContainer.parentElement?.querySelector(selector) ??
			document.getElementById(id);

		this.#btnPrev = findButton(ids.btnPrev, this.#sel.btnPrev);
		this.#btnNext = findButton(ids.btnNext, this.#sel.btnNext);

		// ── Bind handlers ──────────────────────────────────────────────────────────

		this.#onScroll = () => {
			scrollingContainer.classList.add(c.scrolling);
			this.#setScrollingShadows();

			if (this.#snapSuspended) {
				this.#armSnapRestore();
			}

			// If the scrollend polyfill is unavailable, emulate scrollend with a debounce
			// so the "scrolling" class (and the buttons it blocks) can never get stuck.
			if (this.#scrollFallback) {
				clearTimeout(this.#scrollFallbackTimer);
				this.#scrollFallbackTimer = setTimeout(() => this.#onScrollEnd(), 150);
			}
		};

		this.#onScrollEnd = () => {
			scrollingContainer.classList.remove(c.scrolling);
			// Snapping comes back with the container exactly on the target's inline snap point,
			// so the browser has nothing to correct. The inline align stays (it also holds the
			// position on resize) and is cleared at the next navigation, while snap is suspended.
			this.#resumeSnap();
			this.checkScroller();
		};

		this.#onImgLoad = () => this.checkScroller();

		// Keyboard (Tab) focus reaching a slide that is not visible: bring it into view.
		this.#onFocusIn = (e) => {
			const slide = e.target.closest?.(this.#sel.slide);

			if (
				!slide ||
				!scrollingContainer.contains(slide) ||
				slide.classList.contains(c.visible)
			) {
				return;
			}

			const scRect = scrollingContainer.getBoundingClientRect();
			const slideRect = slide.getBoundingClientRect();

			const { start } = this.#axis;

			this.#scrollToSlide(
				slide,
				slideRect[start] < scRect[start] ? "start" : "end",
			);
		};

		// ── Attach observers & listeners ───────────────────────────────────────────

		this.#resizeObserver = new ResizeObserver(() => this.checkScroller());
		this.#resizeObserver.observe(scrollingContainer);

		// Auto-refresh when slides are added, removed or moved. Only childList is observed, so the
		// attributes/classes this component sets on slides never retrigger it.
		const involvesSlide = (nodes) =>
			Array.from(nodes).some(
				(n) =>
					n.nodeType === Node.ELEMENT_NODE &&
					(n.matches(this.#sel.slide) || n.querySelector(this.#sel.slide)),
			);

		this.#mutationObserver = new MutationObserver((mutations) => {
			if (
				mutations.some(
					(m) => involvesSlide(m.addedNodes) || involvesSlide(m.removedNodes),
				)
			) {
				this.#scheduleRefresh();
			}
		});
		this.#mutationObserver.observe(scrollingContainer, {
			childList: true,
			subtree: true,
		});

		scrollingContainer.addEventListener("scroll", this.#onScroll, {
			passive: true,
		});
		scrollingContainer.addEventListener("scrollend", this.#onScrollEnd, {
			passive: true,
		});
		scrollingContainer.addEventListener(ev.imgLoad, this.#onImgLoad);
		scrollingContainer.addEventListener("focusin", this.#onFocusIn);

		this.#bindButton(this.#btnPrev, false);
		this.#bindButton(this.#btnNext, true);

		this.#setDesktopScroller();
		this.#loadScrollendPolyfill();
	}

	// ── Public API ───────────────────────────────────────────────────────────────

	/**
	 * Scroll to the previous slide: the one `skip` positions before the first visible one,
	 * aligned to the start edge.
	 * @param {number} [skip=1]
	 * @returns {Element|null} The target slide, or null when there is none before (the container
	 *   then scrolls to its start).
	 */
	goToPrevSlide(skip = 1) {
		const slideToGo = this.#targetSlide(false, skip);

		if (slideToGo) {
			this.#scrollToSlide(slideToGo, "start");
			return slideToGo;
		}

		// Button state is updated by checkScroller() on scrollend.
		this.#scrollContainerTo(0);
		return null;
	}

	/**
	 * Scroll to the next slide: the one `skip` positions after the last visible one, aligned to
	 * the end edge.
	 * @param {number} [skip=1]
	 * @returns {Element|null} The target slide, or null when there is none after (the container
	 *   then scrolls to its end).
	 */
	goToNextSlide(skip = 1) {
		const sc = this.#scrollingContainer;
		const slideToGo = this.#targetSlide(true, skip);

		if (slideToGo) {
			this.#scrollToSlide(slideToGo, "end");
			return slideToGo;
		}

		// Button state is updated by checkScroller() on scrollend.
		this.#scrollContainerTo(sc[this.#axis.scrollSize]);
		return null;
	}

	/**
	 * Scroll by one "page": as many slides as are currently visible (at least one), forward or
	 * back. This is what the mouse swipe does, and what the buttons do with buttonStep "page" (or
	 * "shift" with the Shift key held).
	 * @param {boolean} [forward=true]
	 * @returns {Element|null} The target slide, or null when there is none in that direction (the
	 *   container then scrolls to its end or start).
	 */
	shiftSlides(forward = true) {
		if (this.#destroyed) {
			return null;
		}

		const visible = this.#scrollingContainer.querySelectorAll(
			this.#sel.visibleSlide,
		).length;
		const skip = Math.max(1, visible);

		return forward ? this.goToNextSlide(skip) : this.goToPrevSlide(skip);
	}

	/**
	 * Scroll to a given slide.
	 *
	 * @param {number|Element} target - 0-based index among the slides (negative counts from the
	 *   end: -1 is the last slide), or the slide element itself.
	 * @param {Object} [options]
	 * @param {"start"|"end"} [options.align="start"] - edge of the container the slide is aligned
	 *   to. Near the ends of the list the scroll is clamped, so the slide may not reach that edge.
	 * @returns {Element|null} The target slide, or null if there is no such slide (nothing scrolls).
	 */
	goToSlide(target, { align = "start" } = {}) {
		if (this.#destroyed) {
			return null;
		}

		const slides = this.#scrollingContainer.querySelectorAll(this.#sel.slide);
		let slide = null;

		if (typeof target === "number" && Number.isInteger(target)) {
			slide = slides[target < 0 ? slides.length + target : target] ?? null;
		} else if (target instanceof Element && Array.prototype.includes.call(slides, target)) {
			slide = target;
		}

		if (!slide) {
			return null;
		}

		this.#scrollToSlide(slide, align === "end" ? "end" : "start");
		return slide;
	}

	/**
	 * Re-evaluate scroll state and update button/class state accordingly.
	 *
	 * @param {Function} [checkCallback]  - Called with (canGoBack, canGoForward, container):
	 *                                      left/right when horizontal, up/down when vertical
	 * @param {Function} [changeCallback] - Called when scroll state changes
	 */
	checkScroller(checkCallback, changeCallback) {
		const sc = this.#scrollingContainer;
		const btnPrev = this.#btnPrev;
		const btnNext = this.#btnNext;
		const { canStart, canEnd, classStart, classEnd } = this.#axis;
		const startClass = this.#opts.classes[classStart];
		const endClass = this.#opts.classes[classEnd];

		const wasScrolledStart = sc.classList.contains(startClass);
		const wasScrolledEnd = sc.classList.contains(endClass);

		const scrolling = isScrollable(sc);
		const canGoBack = scrolling[canStart]; // left (horizontal) / up (vertical)
		const canGoForward = scrolling[canEnd]; // right (horizontal) / down (vertical)

		sc.classList.toggle(startClass, canGoBack);
		sc.classList.toggle(endClass, canGoForward);

		if (
			changeCallback &&
			(canGoBack !== wasScrolledStart || canGoForward !== wasScrolledEnd)
		) {
			changeCallback(canGoBack, canGoForward, sc);
		}

		btnPrev?.toggleAttribute("disabled", !canGoBack);
		btnNext?.toggleAttribute("disabled", !canGoForward);

		if (checkCallback) {
			checkCallback(canGoBack, canGoForward, sc);
		}

		this.#setScrollingShadows();
	}

	/**
	 * Re-scan the slides: re-observe visibility, refresh ARIA labels and scroll state.
	 * Called automatically by the MutationObserver; can also be called manually.
	 */
	refresh() {
		if (this.#destroyed) {
			return;
		}

		const sc = this.#scrollingContainer;

		if (this.#snapped && !sc.contains(this.#snapped)) {
			this.#snapped = null;
		}

		this.#setupSlidesAria();
		this.#observeSlides();
		this.checkScroller();
	}

	/**
	 * Remove all event listeners, disconnect observers, and reset DOM state.
	 */
	destroy() {
		const sc = this.#scrollingContainer;
		const { classes: c, cssVars: vars, events: ev } = this.#opts;

		this.#destroyed = true; // stops a pending polyfill import from touching the DOM

		// Pending async work
		clearTimeout(this.#scrollFallbackTimer);
		cancelAnimationFrame(this.#shadowRaf);
		cancelAnimationFrame(this.#refreshRaf);
		this.#resumeSnap();
		this.#shadowRaf = 0;
		this.#refreshRaf = 0;

		// Observers
		this.#resizeObserver?.disconnect();
		this.#mutationObserver?.disconnect();
		this.#slideObserver?.disconnect();
		this.#slideObserver = null;

		// Container listeners
		sc.removeEventListener("scroll", this.#onScroll);
		sc.removeEventListener("scrollend", this.#onScrollEnd);
		sc.removeEventListener(ev.imgLoad, this.#onImgLoad);
		sc.removeEventListener("focusin", this.#onFocusIn);

		// Desktop pointer listeners
		if (this.#onNativeDragStart) {
			sc.removeEventListener("dragstart", this.#onNativeDragStart);
		}
		if (this.#onPointerDown) {
			sc.removeEventListener("pointerdown", this.#onPointerDown);
		}
		if (this.#onClickCapture) {
			sc.removeEventListener("click", this.#onClickCapture, true);
		}
		if (this.#onPointerUp) {
			document.removeEventListener("pointerup", this.#onPointerUp);
		}
		if (this.#onPointerCancel) {
			document.removeEventListener("pointercancel", this.#onPointerCancel);
		}

		// Button listeners (and any press-and-hold scroll in progress)
		for (const cleanup of this.#buttonCleanups) {
			cleanup();
		}
		this.#buttonCleanups = [];

		// DOM state cleanup
		this.#clearSnapped();
		this.#teardownAria();
		sc.classList.remove(
			c.scrolling,
			c.scrolledLeft,
			c.scrolledRight,
			c.scrolledUp,
			c.scrolledDown,
			c.scrollendPolyfilled,
		);
		sc.style.removeProperty(vars.shadowTop);
		sc.style.removeProperty(vars.shadowBottom);

		if (VanillaSlider.#instances.get(sc) === this) {
			VanillaSlider.#instances.delete(sc);
			delete sc.dataset.vanillasliderVersion;
		}
	}

	// ── Private helpers ──────────────────────────────────────────────────────────

	/** "auto" (no animation, unless CSS scroll-behavior says otherwise) when the user prefers reduced motion. */
	#scrollBehavior() {
		return window.matchMedia("(prefers-reduced-motion: reduce)").matches
			? "auto"
			: "smooth";
	}

	#setIfMissing(el, name, value) {
		if (el.hasAttribute(name)) {
			return false;
		}
		el.setAttribute(name, value);
		this.#addedAria.push([el, name]);
		return true;
	}

	/** Carousel semantics on the container (author-provided attributes are never overridden). */
	#setupContainerAria() {
		if (!this.#opts.applyAria) {
			return;
		}

		const sc = this.#scrollingContainer;

		this.#setIfMissing(sc, "role", "region");
		this.#setIfMissing(sc, "aria-roledescription", "carousel");

		if (!sc.hasAttribute("aria-labelledby")) {
			this.#setIfMissing(sc, "aria-label", this.#opts.ariaLabel);
		}
	}

	/**
	 * Slide semantics (APG): role=group, aria-roledescription=slide, aria-label="n di N".
	 * Idempotent: safe to re-run after the slide list changes; generated labels are renumbered.
	 */
	#setupSlidesAria() {
		if (!this.#opts.applyAria) {
			return;
		}

		const sc = this.#scrollingContainer;

		// Forget bookkeeping for slides that left the DOM.
		this.#addedAria = this.#addedAria.filter(
			([el]) => el === sc || sc.contains(el),
		);

		const slides = sc.querySelectorAll(this.#sel.slide);

		slides.forEach((slide, i) => {
			this.#setIfMissing(slide, "role", "group");
			this.#setIfMissing(slide, "aria-roledescription", "slide");

			if (!slide.hasAttribute("aria-labelledby")) {
				const label = this.#opts.slideLabel(i + 1, slides.length);

				if (this.#autoLabelled.has(slide)) {
					slide.setAttribute("aria-label", label);
				} else if (this.#setIfMissing(slide, "aria-label", label)) {
					this.#autoLabelled.add(slide);
				}
			}
		});
	}

	/**
	 * (Re)create the visibility observer on the current slides.
	 * Existing visibility state is kept: the observer's initial notification only changes (and
	 * dispatches show/hide for) the slides whose state actually differs, so a refresh causes
	 * no flicker and no duplicate events.
	 */
	#observeSlides() {
		const sc = this.#scrollingContainer;
		const { classes: c } = this.#opts;
		const slides = sc.querySelectorAll(this.#sel.slide);

		this.#slideObserver?.disconnect();
		this.#slideObserver = null;

		if (this.#opts.applyAria) {
			for (const slide of slides) {
				if (!slide.classList.contains(c.visible)) {
					slide.setAttribute("aria-hidden", "true");
				}
			}
		}

		if (!slides.length) {
			return;
		}

		// root = the scroll container, so clipping is measured against it (not the viewport).
		this.#slideObserver = new IntersectionObserver(
			(entries) => this.#onSlideIntersection(entries),
			{
				root: sc,
				threshold: THRESHOLDS,
			},
		);

		for (const slide of slides) {
			this.#slideObserver.observe(slide);
		}
	}

	#onSlideIntersection(entries) {
		const { classes: c, events: ev, visibleRatio, applyAria } = this.#opts;
		const { size, clientSize } = this.#axis;
		const rootSize = this.#scrollingContainer[clientSize];

		for (const entry of entries) {
			const slide = entry.target;
			const denominator = Math.min(entry.boundingClientRect[size], rootSize);

			// Small tolerance: the observer reports at 1% steps.
			const isVisible =
				entry.isIntersecting &&
				denominator > 0 &&
				entry.intersectionRect[size] / denominator >= visibleRatio - 0.005;

			if (isVisible === slide.classList.contains(c.visible)) {
				continue; // no transition
			}

			slide.classList.toggle(c.visible, isVisible);

			if (applyAria) {
				if (isVisible) {
					slide.removeAttribute("aria-hidden");
				} else {
					slide.setAttribute("aria-hidden", "true");
				}
			}

			slide.dispatchEvent(
				new CustomEvent(isVisible ? ev.show : ev.hide, {
					detail: slide,
					bubbles: true,
				}),
			);
		}
	}

	/** Coalesce bursts of DOM mutations into a single refresh per frame. */
	#scheduleRefresh() {
		if (this.#refreshRaf || this.#destroyed) {
			return;
		}

		this.#refreshRaf = requestAnimationFrame(() => {
			this.#refreshRaf = 0;
			this.refresh();
		});
	}

	#teardownAria() {
		if (!this.#opts.applyAria) {
			return;
		}

		for (const [el, name] of this.#addedAria) {
			el.removeAttribute(name);
		}
		this.#addedAria = [];

		for (const slide of this.#scrollingContainer.querySelectorAll(
			this.#sel.slide,
		)) {
			slide.removeAttribute("aria-hidden");
		}
	}

	/**
	 * The slide `skip` positions forward (or back) from the visible ones, or null at the end (or
	 * start) of the list. Counts from the last (or first) visible slide. When no slide reaches
	 * visibleRatio (scrolled halfway between slides, or inside a slide larger than the container),
	 * the partially visible slide in that direction counts as the first step, so navigation
	 * completes it instead of jumping past it, or to the start or end of the list.
	 */
	#targetSlide(forward, skip) {
		const sc = this.#scrollingContainer;
		const steps = Math.max(1, Math.floor(skip) || 1);
		const visible = sc.querySelectorAll(this.#sel.visibleSlide);

		if (visible.length) {
			const from = forward ? visible[visible.length - 1] : visible[0];
			return getSiblings(from, forward, steps, this.#sel.slide).at(-1) ?? null;
		}

		const { start, end } = this.#axis;
		const view = sc.getBoundingClientRect();
		const overlapping = [...sc.querySelectorAll(this.#sel.slide)].filter((slide) => {
			const rect = slide.getBoundingClientRect();
			return rect[end] > view[start] && rect[start] < view[end];
		});
		const partial = forward ? overlapping.at(-1) : overlapping[0];

		if (!partial) {
			return null;
		}

		return steps === 1
			? partial
			: (getSiblings(partial, forward, steps - 1, this.#sel.slide).at(-1) ?? partial);
	}

	/**
	 * Scroll only the container (never ancestors / the page), aligning the slide to the start
	 * or end edge of the container's visible area. The target gets an inline scroll-snap-align
	 * matching the alignment, so CSS scroll-snap (if any) keeps it there once snapping resumes;
	 * it stays until the next navigation replaces it.
	 */
	#scrollToSlide(slide, align) {
		const sc = this.#scrollingContainer;
		const scRect = sc.getBoundingClientRect();
		const slideRect = slide.getBoundingClientRect();

		const { start, end, clientStart, clientSize, scrollPos } =
			this.#axis;

		const viewStart = scRect[start] + sc[clientStart];
		const viewEnd = viewStart + sc[clientSize];

		const delta =
			align === "start"
				? slideRect[start] - viewStart
				: slideRect[end] - viewEnd;

		this.#scrollContainerTo(sc[scrollPos] + delta, slide, align);
	}

	/**
	 * Click, keyboard and press-and-hold behaviour of a prev (forward = false) or next button.
	 * - click / Enter / Space: one slide or one page, according to buttonStep ("shift": a page
	 *   when the Shift key is held);
	 * - held longer than HOLD_DELAY (holdToScroll): linear scroll at holdSpeed with snapping
	 *   suspended, stopped on release or at the end of the list; the click that ends a hold is
	 *   ignored. Enter / Space act on key release, so a held key neither repeats nor steps first.
	 */
	#bindButton(btn, forward) {
		if (!btn) {
			return;
		}

		const HOLD_DELAY = 300;
		const sc = this.#scrollingContainer;
		let timer = 0;
		let raf = 0;
		let last = 0;
		let pos = 0;
		let holding = false;
		let consumed = false; // this press became a hold: ignore the click that ends it
		let keyPressed = false;
		let keyShift = false;
		let suppressNative = false; // native click dispatched after a key we already handled

		const action = (withShift) => {
			if (sc.classList.contains(this.#opts.classes.scrolling)) {
				return;
			}
			const step = this.#opts.buttonStep;
			if (step === "page" || (step === "shift" && withShift)) {
				this.shiftSlides(forward);
			} else if (forward) {
				this.goToNextSlide();
			} else {
				this.goToPrevSlide();
			}
		};

		const release = () => {
			clearTimeout(timer);
			timer = 0;
			if (!holding) {
				return;
			}
			holding = false;
			cancelAnimationFrame(raf);
			raf = 0;
			this.#holdActive = false;
			this.#resumeSnap();
			this.checkScroller();
		};

		const frame = (time) => {
			const { scrollPos, scrollSize, clientSize } = this.#axis;
			const max = Math.max(0, sc[scrollSize] - sc[clientSize]);
			const dt = last ? Math.min(0.1, (time - last) / 1000) : 1 / 60;
			last = time;
			pos = Math.min(max, Math.max(0, pos + (forward ? 1 : -1) * this.#opts.holdSpeed * dt));
			sc[scrollPos] = pos;

			if (forward ? pos >= max - 0.5 : pos <= 0.5) {
				release();
				return;
			}
			raf = requestAnimationFrame(frame);
		};

		const startHold = () => {
			timer = 0;
			if (btn.disabled || this.#destroyed) {
				return;
			}
			holding = true;
			consumed = true;
			this.#holdActive = true;
			this.#suspendSnap();
			this.#clearSnapped();
			pos = sc[this.#axis.scrollPos];
			last = 0;
			raf = requestAnimationFrame(frame);
		};

		const press = () => {
			consumed = false;
			clearTimeout(timer);
			if (this.#opts.holdToScroll && !btn.disabled) {
				timer = setTimeout(startHold, HOLD_DELAY);
			}
		};

		const onClick = (e) => {
			e.stopPropagation();
			if (consumed || suppressNative) {
				consumed = false;
				e.preventDefault();
				return;
			}
			action(e.shiftKey);
		};

		const onPointerDown = (e) => {
			if (e.pointerType === "mouse" && e.button !== 0) {
				return;
			}
			press();
			if (this.#opts.holdToScroll) {
				try {
					btn.setPointerCapture(e.pointerId);
				} catch {
					// capture is a convenience: without it, leaving the button still ends the hold
				}
			}
		};

		const isActivationKey = (e) => e.key === "Enter" || e.key === " ";

		const onKeyDown = (e) => {
			if (!isActivationKey(e)) {
				return;
			}
			e.preventDefault(); // activation happens on keyup (see below)
			if (e.repeat || keyPressed) {
				return;
			}
			keyPressed = true;
			keyShift = e.shiftKey;
			press();
		};

		const onKeyUp = (e) => {
			if (!isActivationKey(e) || !keyPressed) {
				return;
			}
			e.preventDefault();
			keyPressed = false;
			const wasHold = holding || consumed;
			release();
			consumed = false;
			if (!wasHold && !btn.disabled) {
				action(keyShift || e.shiftKey);
			}
			suppressNative = true;
			setTimeout(() => {
				suppressNative = false;
			}, 0);
		};

		const onBlur = () => {
			keyPressed = false;
			release();
		};

		// Touch long-press would open the context menu / callout over the button.
		const onContextMenu = (e) => {
			if (timer || holding) {
				e.preventDefault();
			}
		};

		const listeners = [
			["click", onClick],
			["pointerdown", onPointerDown],
			["pointerup", release],
			["pointercancel", release],
			["lostpointercapture", release],
			["keydown", onKeyDown],
			["keyup", onKeyUp],
			["blur", onBlur],
			["contextmenu", onContextMenu],
		];

		for (const [type, handler] of listeners) {
			btn.addEventListener(type, handler);
		}

		this.#buttonCleanups.push(() => {
			for (const [type, handler] of listeners) {
				btn.removeEventListener(type, handler);
			}
			release();
		});
	}

	/**
	 * Programmatic scroll that cannot be fought by CSS scroll-snap: snapping is suspended on the
	 * container for the duration of the scroll and resumed on scrollend (see #onScrollEnd), when
	 * the container sits exactly on the target's inline snap point.
	 *
	 * @param {number} position - target scroll offset on the axis (clamped to the scroll range)
	 * @param {Element} [slide] - slide to pin with an inline scroll-snap-align
	 * @param {"start"|"end"} [align]
	 */
	#scrollContainerTo(position, slide = null, align = null) {
		const sc = this.#scrollingContainer;
		const { scrollPos, scrollKey, scrollSize, clientSize } = this.#axis;
		const max = Math.max(0, sc[scrollSize] - sc[clientSize]);
		const target = Math.min(max, Math.max(0, position));

		this.#suspendSnap();
		this.#clearSnapped();

		if (slide) {
			this.#snapped = slide;
			slide.style.scrollSnapAlign = align;
		}

		// No movement means no scroll / scrollend events: resume right away.
		if (Math.abs(target - sc[scrollPos]) < 1) {
			this.#resumeSnap();
			return;
		}

		sc.scrollTo({ [scrollKey]: target, behavior: this.#scrollBehavior() });
	}

	#suspendSnap() {
		const sc = this.#scrollingContainer;

		if (!this.#snapSuspended) {
			this.#savedSnapType = sc.style.getPropertyValue("scroll-snap-type");
			sc.style.setProperty("scroll-snap-type", "none");
			this.#snapSuspended = true;
		}

		this.#armSnapRestore();
	}

	/** Safety net: resume snapping even if scrollend never arrives (interrupted scroll, etc.). */
	#armSnapRestore() {
		clearTimeout(this.#snapRestoreTimer);
		this.#snapRestoreTimer = setTimeout(() => this.#resumeSnap(), 1000);
	}

	#resumeSnap() {
		if (this.#holdActive) {
			return; // a press-and-hold scroll is running; it resumes snapping when released
		}

		clearTimeout(this.#snapRestoreTimer);
		this.#snapRestoreTimer = 0;

		if (!this.#snapSuspended) {
			return;
		}

		const sc = this.#scrollingContainer;

		if (this.#savedSnapType) {
			sc.style.setProperty("scroll-snap-type", this.#savedSnapType);
		} else {
			sc.style.removeProperty("scroll-snap-type");
		}

		this.#snapSuspended = false;
	}

	#clearSnapped() {
		if (this.#snapped) {
			this.#snapped.style.removeProperty("scroll-snap-align");
			this.#snapped = null;
		}
	}

	/** Coalesced, clamped, based on the scroll container itself. */
	#setScrollingShadows() {
		if (this.#shadowRaf) {
			return;
		}

		this.#shadowRaf = requestAnimationFrame(() => {
			this.#shadowRaf = 0;

			const sc = this.#scrollingContainer;
			const { shadowTop, shadowBottom } = this.#opts.cssVars;
			const { scrollSize, clientSize, scrollPos } = this.#axis;
			const maxScroll = sc[scrollSize] - sc[clientSize];
			const range = this.#opts.shadowRange;
			let top = 0;
			let bottom = 0;

			if (maxScroll > 0) {
				const pos = Math.min(maxScroll, Math.max(0, sc[scrollPos]));

				if (range) {
					// Per-edge: each shadow reaches 1 once that edge is `range` px from the end.
					top = Math.min(1, pos / range);
					bottom = Math.min(1, (maxScroll - pos) / range);
				} else {
					// Legacy: linear progress over the whole scroll range.
					top = pos / maxScroll;
					bottom = 1 - top;
				}
			}

			sc.style.setProperty(shadowTop, top);
			sc.style.setProperty(shadowBottom, bottom);
		});
	}

	/**
	 * Mouse swipe via Pointer Events instead of HTML5 drag & drop (along the scroll axis).
	 * - Mouse only (touch/pen use native scrolling), so hybrid devices keep working.
	 * - No draggable attribute, no dragImage, no reliance on dragend coordinates.
	 */
	#setDesktopScroller() {
		const sc = this.#scrollingContainer;
		const threshold = 50;
		const allowedTime = 500;

		const { pointer } = this.#axis;

		let startPos = 0;
		let startTime = 0;

		// Native drag of images/links would fire pointercancel and abort the swipe.
		this.#onNativeDragStart = (e) => e.preventDefault();

		this.#onPointerDown = (e) => {
			if (e.pointerType !== "mouse" || e.button !== 0) {
				return;
			}

			startPos = e[pointer];
			startTime = Date.now();

			document.addEventListener("pointerup", this.#onPointerUp);
			document.addEventListener("pointercancel", this.#onPointerCancel);
		};

		this.#onPointerUp = (e) => {
			document.removeEventListener("pointerup", this.#onPointerUp);
			document.removeEventListener("pointercancel", this.#onPointerCancel);

			const elapsed = Date.now() - startTime;
			const diff = e[pointer] - startPos;

			if (Math.abs(diff) < threshold) {
				return;
			}

			// The click that follows a swipe must not activate links/buttons inside slides.
			this.#suppressClick = true;
			setTimeout(() => {
				this.#suppressClick = false;
			}, 0);

			if (elapsed <= allowedTime) {
				this.shiftSlides(diff < 0);
			}
		};

		this.#onPointerCancel = () => {
			document.removeEventListener("pointerup", this.#onPointerUp);
			document.removeEventListener("pointercancel", this.#onPointerCancel);
		};

		this.#onClickCapture = (e) => {
			if (this.#suppressClick) {
				this.#suppressClick = false;
				e.preventDefault();
				e.stopPropagation();
			}
		};

		sc.addEventListener("dragstart", this.#onNativeDragStart);
		sc.addEventListener("pointerdown", this.#onPointerDown);
		sc.addEventListener("click", this.#onClickCapture, true);
	}

	/** Guarded against load failure and against destroy() racing the import. */
	async #loadScrollendPolyfill() {
		if ("onscrollend" in window) {
			return;
		}

		const url = this.#opts.scrollendPolyfill;

		if (!url) {
			this.#scrollFallback = true;
			return;
		}

		try {
			await import(url);

			if (this.#destroyed) {
				return;
			}

			// The polyfill only wraps scrollend listeners added AFTER it loads: the one added in the
			// constructor was registered natively and would never fire. Re-register it (the browser
			// de-duplicates the native registration, the polyfill adds its scroll-based wrapper).
			this.#scrollingContainer.addEventListener("scrollend", this.#onScrollEnd, {
				passive: true,
			});

			this.#scrollingContainer.classList.add(
				this.#opts.classes.scrollendPolyfilled,
			);
		} catch (err) {
			console.warn(
				"VanillaSlider: scrollend polyfill failed to load, using timer fallback.",
				err,
			);

			if (!this.#destroyed) {
				this.#scrollFallback = true;
			}
		}
	}
}
