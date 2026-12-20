# vanilla-slider
ES module carousel on native CSS scroll-snap/vanilla JS : IntersectionObserver visibility, MutationObserver auto-refresh, Pointer Events swipe, reduced-motion support, APG ARIA.

`VanillaSlider` turns a scrollable list of slides into a carousel without taking over the scrolling: the browser does the scrolling (and the snapping, if you use CSS `scroll-snap`), the library adds what CSS cannot do on its own. It works with or without scroll-snap: buttons and swipe always align slides exactly, snapping only affects free scrolling with fingers, trackpad or wheel.

- **Horizontal or vertical**: one option (`orientation`), fixed per instance.
- **Prev / next buttons**, enabled and disabled automatically at the start and end of the list. They move by one slide, by as many slides as are in view (`buttonStep: "page"`), or by one slide and a page with Shift held (`buttonStep: "shift"`). Keeping one pressed scrolls continuously until it is released.
- **Visibility tracking**: each slide gets an `is-visible` class and fires `show` / `hide` events when at least 80% of it (configurable) is in view. A slide larger than the container counts as visible once it fills it.
- **Mouse swipe** on desktop (Pointer Events, mouse only: touch and pen keep native scrolling). The click that ends a swipe does not activate links inside the slides.
- **Auto-refresh**: slides added, removed or moved at runtime are picked up by a `MutationObserver`.
- **Scroll progress** exposed as two CSS custom properties, ready for edge shadows or fades: linear over the whole scroll, or per edge over a fixed distance (`shadowRange`), so the fades behave the same with 5 slides or 500.
- **Accessibility**: WAI-ARIA APG carousel roles and labels, `aria-hidden` on slides out of view, keyboard focus moving into a hidden slide scrolls it into view, `prefers-reduced-motion` respected. Everything ARIA can be turned off.
- **Configurable identifiers**: every class name, CSS variable, id and custom event name can be renamed.
- **No build step, no runtime dependencies**: plain ES modules, about 15 KB minified including the helper module. A `scrollend` polyfill is loaded on demand only where the browser lacks the event.

Version: 0.3.0, returned as `vanillasliderVersion` by the container's `dataset` once a slider is initialized (`data-vanillaslider-version` attribute), and as `VanillaSlider.version` (see [Versioning](#versioning)).

Live demo: https://gpizzimenti.github.io/vanilla-slider/demo/ — see [Demos](#demos).


## Contents

- [Configuration](#configuration)
- [Events](#events)
- [Code examples](#code-examples)
  - [Load the module](#load-the-module)
  - [Markup](#markup)
  - [Minimal CSS](#minimal-css)
  - [Horizontal slider](#horizontal-slider)
  - [Vertical slider](#vertical-slider)
  - [Listening to events](#listening-to-events)
  - [Renaming classes and variables](#renaming-classes-and-variables)
  - [Adding slides at runtime](#adding-slides-at-runtime)
  - [Going to a given slide](#going-to-a-given-slide)
  - [Moving by a page](#moving-by-a-page)
  - [Cleaning up](#cleaning-up)
- [Demos](#demos)
- [Public API](#public-api)
- [Styling hooks](#styling-hooks)
- [Behaviour details](#behaviour-details)
- [Accessibility](#accessibility)
- [Browser support](#browser-support)
- [Project structure](#project-structure)
- [Using it without domUtils](#using-it-without-domutils)
- [Versioning](#versioning)
- [License](#license)
- [Credits & Acknowledgments](#credits--acknowledgments)

## Configuration

```js
new VanillaSlider(container, options);
```

`container` is the scrolling element (the one with `overflow: auto`). It must contain at least one element with the slide class, otherwise the constructor throws.

All options are optional. Defaults are exported as `VANILLA_SLIDER_DEFAULTS`. Unknown keys produce a `console.warn` and are ignored; invalid values fall back to the default.

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `orientation` | `"horizontal"` \| `"vertical"` | `"horizontal"` | Scroll axis, fixed for the lifetime of the instance. Vertical needs a container with a constrained height and `overflow-y: auto`. |
| `visibleRatio` | `number` (0 < n ≤ 1) | `0.8` | Fraction of a slide that must be in view to count as visible. Measured along the scroll axis against `min(slide size, container size)`. |
| `shadowRange` | `number` (px, > 0) \| `null` | `null` | How the scroll-shadow variables are computed (see [Styling hooks](#styling-hooks)). A number: each variable goes from 0 to 1 over that many pixels from its own edge, independently of the content length. `null`: linear scroll progress over the whole range. |
| `buttonStep` | `"slide"` \| `"page"` \| `"shift"` | `"slide"` | What the prev / next buttons move by. `"slide"`: one slide (`goToPrevSlide` / `goToNextSlide`). `"page"`: as many slides as are currently visible (`shiftSlides()`), like the mouse swipe. `"shift"`: one slide, or a page when the Shift key is held (Shift+click, Shift+Enter, Shift+Space); on touch screens, where there is no Shift, it always moves by one slide. |
| `holdToScroll` | `boolean` | `true` | Keeping a prev / next button pressed for more than 300ms (mouse, touch, pen, or Enter / Space) scrolls continuously, with snapping suspended, until it is released or the end of the list is reached. The click that ends a hold does not also move by a slide. |
| `holdSpeed` | `number` (px/s, > 0) | `600` | Speed of the press-and-hold scroll. |
| `applyAria` | `boolean` | `true` | Add ARIA roles and labels (see [Accessibility](#accessibility)). `false` writes no ARIA attribute at all. |
| `ariaLabel` | `string` | `"Carousel"` | Accessible name of the container. Ignored if the container already has `aria-label` or `aria-labelledby`. |
| `slideLabel` | `(n, total) => string` | `` (n, total) => `${n} of ${total}` `` | Accessible name of each slide. Ignored for slides with their own `aria-label` / `aria-labelledby`. Renumbered on every refresh. |
| `scrollendPolyfill` | `string` \| `null` | `../polyfills/scrollend.polyfill.min.js`, resolved against the module URL | URL of the `scrollend` polyfill, imported only in browsers without native `scrollend`. `null` skips it and uses a built-in timer fallback. |
| `ids.btnPrev` | `string` | `"btnPrev"` | Id of the previous button, used only if no button is found by class (see [Behaviour details](#behaviour-details)). |
| `ids.btnNext` | `string` | `"btnNext"` | Id of the next button, same rule. |
| `classes.slide` | `string` | `"slide"` | Class identifying the slides. |
| `classes.visible` | `string` | `"is-visible"` | Added to slides in view. |
| `classes.scrolling` | `string` | `"scrolling"` | On the container while it scrolls. Button clicks are ignored meanwhile. |
| `classes.scrolledLeft` | `string` | `"scrolled-left"` | Horizontal: the container can scroll back. |
| `classes.scrolledRight` | `string` | `"scrolled-right"` | Horizontal: the container can scroll forward. |
| `classes.scrolledUp` | `string` | `"scrolled-up"` | Vertical: the container can scroll back. |
| `classes.scrolledDown` | `string` | `"scrolled-down"` | Vertical: the container can scroll forward. |
| `classes.scrollendPolyfilled` | `string` | `"scrollend-polyfilled"` | On the container when the polyfill was loaded. |
| `classes.btnPrev` | `string` | `"btn-prev"` | Class of the previous button. |
| `classes.btnNext` | `string` | `"btn-next"` | Class of the next button. |
| `cssVars.shadowTop` | `string` | `"--scrollshadow-opacity-top"` | Start-edge shadow, 0 when scrolled to the start. Without `shadowRange`: scroll progress (0 → 1). With it: `min(1, scrolled / shadowRange)`. Written on the container. |
| `cssVars.shadowBottom` | `string` | `"--scrollshadow-opacity-bottom"` | End-edge shadow, 0 when scrolled to the end. Without `shadowRange`: `1 - progress`. With it: `min(1, remaining / shadowRange)`. Both are 0 when the content does not overflow. |
| `events.show` | `string` | `"show"` | Name of the event fired when a slide becomes visible. |
| `events.hide` | `string` | `"hide"` | Name of the event fired when a slide stops being visible. |
| `events.imgLoad` | `string` | `"img-load"` | Name of the event the container listens to for a re-check (see [Events](#events)). |

The `shadowTop` / `shadowBottom` names come from the original vertical use; in both orientations they mean "start" and "end".

## Events

| Event | Dispatched on | Bubbles | `detail` | When |
| --- | --- | --- | --- | --- |
| `show` | the slide | yes | the slide element | The slide becomes visible (crosses `visibleRatio`). |
| `hide` | the slide | yes | the slide element | The slide stops being visible. |

Both are `CustomEvent`s, fired only on transitions: no duplicates while a slide stays in the same state, and no `hide` for slides that were never visible. Since they bubble, one listener on the container covers every slide.

The container also **listens** for `img-load`. Dispatch it when something changes the slide sizes without changing the container size (typically images without `width`/`height` finishing to load), so the buttons and the progress variables are re-evaluated:

```js
img.addEventListener("load", () => {
	img.dispatchEvent(new CustomEvent("img-load", { bubbles: true }));
});
```

All three names can be changed with the `events` option.

## Code examples

### Load the module

The library is plain ES modules. `vanilla-slider.js` imports `../domUtils/domUtils.min.js` and, on demand, `../polyfills/scrollend.polyfill.min.js`, so keep the `src/` folder structure when you copy it.

From a copy of the repository:

```js
import { VanillaSlider } from "./src/vanilla-slider/vanilla-slider.min.js";
```

From jsDelivr, which serves GitHub repositories with the right MIME type and CORS headers. Pin a release: `@0.2.0` is fixed, `@0.2` follows the latest 0.2.x patch, `@main` follows every commit, breaking changes included:

```js
import { VanillaSlider } from "https://cdn.jsdelivr.net/gh/gpizzimenti/vanilla-slider@0.3.0/src/vanilla-slider/vanilla-slider.min.js";
```

The relative imports resolve against the module URL, so they are fetched from the same place.

### Markup

```html
<div class="slider-frame">
	<button class="btn-prev" type="button" aria-label="Previous slide" aria-controls="gallery">‹</button>
	<button class="btn-next" type="button" aria-label="Next slide" aria-controls="gallery">›</button>

	<div class="slider" id="gallery" tabindex="0">
		<ul class="slider-track">
			<li class="slide">
				<figure>
					<img src="photo-1.jpg" width="800" height="600" alt="…">
					<figcaption>…</figcaption>
				</figure>
			</li>
			<!-- more .slide elements -->
		</ul>
	</div>
</div>
```

The buttons are optional. `tabindex="0"` makes the scrolling region reachable with the keyboard when the slides contain nothing focusable.

### Minimal CSS

The library does not ship CSS: the layout is yours. This is the minimum for scrolling and sizing; the `scroll-snap-*` lines are optional.

```css
.slider {
	overflow-x: auto;
	overflow-y: hidden;
	scroll-snap-type: x proximity; /* optional */
	overscroll-behavior-x: contain;
}

.slider-track {
	display: flex;
	gap: 1rem;
	margin: 0;
	padding: 0;
	list-style: none;
}

.slide {
	flex: 0 0 80%; /* any size: the library adapts to it */
	scroll-snap-align: start; /* optional, with scroll-snap-type */
}

.btn-prev:disabled,
.btn-next:disabled {
	opacity: 0.3;
}
```

For a vertical slider the container needs a height:

```css
.slider--vertical {
	height: 32rem;
	overflow-x: hidden;
	overflow-y: auto;
	scroll-snap-type: y proximity; /* optional */
}

.slider--vertical .slider-track {
	flex-direction: column;
	height: 100%;
}
```

Both `proximity` and `mandatory` work with the buttons and the mouse swipe, which always align slides exactly. For free scrolling, `proximity` is usually the better fit with slides of different sizes: `mandatory` always forces a snap, so an oversized or oddly sized slide can never be left partially in view.

The [demo stylesheet](demo/demo.css) shows a complete responsive setup: container queries for 1, 2 or aspect-ratio-sized slides, and edge fades driven by the scroll progress variables.

### Horizontal slider

```js
import { VanillaSlider } from "./src/vanilla-slider/vanilla-slider.min.js";

const slider = new VanillaSlider(document.getElementById("gallery"), {
	ariaLabel: "Photo gallery",
});
```

### Vertical slider

```js
const slider = new VanillaSlider(document.getElementById("timeline"), {
	orientation: "vertical",
	ariaLabel: "Timeline",
	visibleRatio: 0.6,
});
```

### Listening to events

```js
const container = document.getElementById("gallery");

container.addEventListener("show", (e) => {
	const slide = e.target;
	slide.querySelector("video")?.play();
});

container.addEventListener("hide", (e) => {
	e.target.querySelector("video")?.pause();
});
```

### Renaming classes and variables

Pass only the keys you want to change; the others keep their defaults.

```js
new VanillaSlider(container, {
	classes: { slide: "card", visible: "card--in-view", btnPrev: "nav-back", btnNext: "nav-forward" },
	cssVars: { shadowTop: "--fade-start", shadowBottom: "--fade-end" },
	events: { show: "card:show", hide: "card:hide" },
});
```

### Adding slides at runtime

Nothing to call: the slider observes its own subtree.

```js
const li = document.createElement("li");
li.className = "slide";
li.innerHTML = `<figure><img src="new.jpg" width="800" height="600" alt="…"></figure>`;
container.querySelector(".slider-track").append(li);
// visibility, ARIA labels ("n of N") and buttons are updated on the next frame
```

Call `slider.refresh()` yourself only if you change something the observer cannot see, such as the slide class of an existing element.

### Going to a given slide

```js
slider.goToSlide(0);                    // first slide
slider.goToSlide(4);                    // fifth slide, aligned to the start edge
slider.goToSlide(-1);                   // last slide
slider.goToSlide(4, { align: "end" });  // fifth slide, aligned to the end edge

const slide = document.querySelector("#gallery .slide.featured");
slider.goToSlide(slide);                // by element
```

The index is 0-based and counts only the slides. It returns the target slide, or `null` (and does not scroll) when there is no such slide.

### Moving by a page

```js
slider.shiftSlides();        // forward by as many slides as are in view
slider.shiftSlides(false);   // back by a page

// prev / next buttons move by a page
new VanillaSlider(container, { buttonStep: "page" });

// one slide on click, a page on Shift+click (or Shift+Enter / Shift+Space)
new VanillaSlider(container, { buttonStep: "shift" });

// slower press-and-hold scrolling, or none at all
new VanillaSlider(container, { holdSpeed: 300 });
new VanillaSlider(container, { holdToScroll: false });
```

On touch screens a long press on a button can also open the system callout or start a text selection. The library cancels the context menu during a hold; for the rest, add to your button styles:

```css
.btn-prev,
.btn-next {
	touch-action: none;
	-webkit-touch-callout: none;
	user-select: none;
}
```

### Cleaning up

```js
slider.destroy();
```

Removes listeners and observers, the classes and variables the slider set, and only the ARIA attributes it added (yours are left untouched). Creating a second instance on the same container destroys the first one automatically.

## Demos

Live on GitHub Pages:

- [All demos](https://gpizzimenti.github.io/vanilla-slider/demo/)
- [Horizontal](https://gpizzimenti.github.io/vanilla-slider/demo/horizontal.html): slides respond to the width of a resizable frame
- [Vertical](https://gpizzimenti.github.io/vanilla-slider/demo/vertical.html): same layouts on the y axis, responding to the frame height

Both demos use CSS container queries on the frame around the slider:

| Container size on the scroll axis | Layout |
| --- | --- |
| under 400px | one slide fills the container |
| 400px to 800px | two slides share it, 50% each |
| over 800px | each slide is sized by its image's aspect ratio along the axis |

On the other axis slides always take 100%. Each demo has size presets, an event log, buttons to add or remove slides at runtime, and an *Auto-add* checkbox that appends N slides whenever the last one comes into view (an infinite list built only on the `show` event). Placeholder photos come from [Lorem Picsum](https://picsum.photos/).

To run the demos locally, serve the repository root over HTTP (ES modules do not load from `file://`), for example with `npx serve .` or `python -m http.server`, and open `/demo/`.

## Public API

Exports: `VanillaSlider` (class) and `VANILLA_SLIDER_DEFAULTS` (frozen object with every default).

| Method | Description |
| --- | --- |
| `goToNextSlide(skip = 1)` | Scrolls forward to the slide `skip` positions after the last visible one, aligned to the end edge. Returns that slide; at the end of the list scrolls to the end and returns `null`. |
| `goToPrevSlide(skip = 1)` | Scrolls back to the slide `skip` positions before the first visible one, aligned to the start edge. Returns that slide; at the start scrolls to the start and returns `null`. |
| `shiftSlides(forward = true)` | Scrolls by one page: as many slides as are currently visible (at least one), forward or back. Used by the mouse swipe and by the buttons with `buttonStep: "page"` (or `"shift"` with Shift held). Returns the target slide or `null`, like the two methods above. |
| `goToSlide(target, { align = "start" } = {})` | Scrolls to a slide given by 0-based index (negative counts from the end, `-1` is the last) or by element, aligned to the `start` or `end` edge. Near the ends of the list the scroll is clamped, so the slide may not reach that edge. Returns the slide, or `null` if there is no such slide. |
| `checkScroller(checkCallback?, changeCallback?)` | Re-evaluates whether the container can scroll back or forward and updates classes, buttons and progress variables. Both callbacks receive `(canGoBack, canGoForward, container)`; `changeCallback` runs only when the state changed. |
| `refresh()` | Re-scans the slides: visibility, ARIA labels, scroll state. Called automatically on DOM changes. |
| `destroy()` | See [Cleaning up](#cleaning-up). |

## Styling hooks

Classes on the **container** (default names):

- `scrolling` while it scrolls;
- `scrolled-left` / `scrolled-right` (horizontal) or `scrolled-up` / `scrolled-down` (vertical) when it can scroll in that direction;
- `scrollend-polyfilled` when the polyfill was loaded.

Class on the **slides**: `is-visible`.

CSS custom properties on the **container**: `--scrollshadow-opacity-top` (start edge) and `--scrollshadow-opacity-bottom` (end edge), each 0 when there is nothing more to scroll on that side and up to 1 otherwise.

How they grow depends on `shadowRange`:

- `null` (default): linear over the whole scroll, `top = progress` and `bottom = 1 - progress`. The start shadow is fully on only at the very end. With long content (many or small slides) one screen of scrolling moves it by a few percent, so a start fade can stay almost invisible.
- a number of pixels: each shadow reaches 1 once its edge is that far from the end of the content, whatever the content length. Match it to the fade length used in CSS (e.g. `40` for `2.5rem`).

```js
new VanillaSlider(container, { shadowRange: 40 });
```

For example, an edge fade:

```css
.slider {
	--fade-start: calc(1 - var(--scrollshadow-opacity-top, 0));
	--fade-end: calc(1 - var(--scrollshadow-opacity-bottom, 0));
	mask-image: linear-gradient(
		to right,
		rgb(0 0 0 / var(--fade-start)),
		#000 2.5rem,
		#000 calc(100% - 2.5rem),
		rgb(0 0 0 / var(--fade-end))
	);
}
```

Declare the derived variables (`--fade-start` / `--fade-end` above) on the **container itself**, not on an ancestor. A `var()` inside a custom property is resolved on the element that declares it, and descendants inherit the result: declared on a wrapper, they would read the wrapper's (missing) value once and never see the updates the slider writes on the container.

The `disabled` attribute on the prev/next buttons is toggled by the slider.

## Behaviour details

- **Buttons lookup**: inside the container first (by class), then inside its parent element, then by id in the whole document as a last resort. With several sliders on a page, keep each pair of buttons next to its own container.
- **Buttons** are ignored while the container is scrolling, so repeated clicks do not stack. They call `goToPrevSlide()` / `goToNextSlide()`, or `shiftSlides(false)` / `shiftSlides()` with `buttonStep: "page"` (and with `"shift"` when Shift is held).
- **Keyboard on the buttons**: Enter and Space act when the key is released, so a held key neither repeats steps nor moves by a slide before the hold starts.
- **Press and hold** (`holdToScroll`): after 300ms the container scrolls linearly at `holdSpeed`, with CSS scroll-snap suspended. On release it stops where it is and snapping is restored, so the browser may settle on the nearest snap point. It also stops by itself at the end of the list.
- **No visible slide**: when no slide reaches `visibleRatio` (scrolled halfway between two slides, or inside a slide larger than the container), the partially visible slide in the direction of travel counts as the first step, so navigation completes it instead of skipping it.
- **Mouse swipe**: a horizontal (or vertical) drag of at least 50px completed within 500ms calls `shiftSlides()`, moving by as many slides as are currently visible. Native image and link dragging is disabled inside the container for this to work.
- **Scrolling** uses `scrollTo()` on the container only, so the page never jumps. With CSS scroll-snap, snapping is suspended on the container (inline `scroll-snap-type: none`) for the duration of a button, swipe or focus scroll, and restored when it ends; your own inline `scroll-snap-type`, if any, is preserved. The target slide keeps an inline `scroll-snap-align` matching how it was aligned (`start` going back, `end` going forward), so the browser does not re-snap it away, not even on resize. That inline value is replaced at the next navigation and removed by `destroy()`.
- **Reduced motion**: with `prefers-reduced-motion: reduce` scrolling is instant. If your CSS sets `scroll-behavior: smooth` on the container, reset it in the same media query.
- **`scrollend`**: browsers without the native event get the polyfill (see `scrollendPolyfill`); if it fails to load, or the option is `null`, a 150ms debounce on `scroll` takes its place.
- **One instance per container**: creating a new one destroys the previous one with a warning.

## Accessibility

With `applyAria: true` (default) the slider follows the [WAI-ARIA APG carousel pattern](https://www.w3.org/WAI/ARIA/apg/patterns/carousel/):

- container: `role="region"`, `aria-roledescription="carousel"`, `aria-label` (from `ariaLabel`);
- each slide: `role="group"`, `aria-roledescription="slide"`, `aria-label="n of N"` (from `slideLabel`);
- slides out of view: `aria-hidden="true"`.

Attributes you set in the markup are never overwritten. When keyboard focus moves into a slide that is out of view (for example tabbing to a link inside it), the slider scrolls that slide into view.

`aria-hidden` on a slide that still contains focusable elements is a known trade-off: automated checkers such as axe report it (`aria-hidden-focus`). It is resolved as soon as focus enters the slide, because the slide then scrolls into view and loses `aria-hidden`. If you need a clean audit, set `applyAria: false` and manage visibility yourself, for example with `inert`.

Give the prev/next buttons an accessible name (`aria-label`) when they contain only an icon.

## Browser support

Current evergreen browsers. The newest language feature used is `Object.hasOwn`, which sets the approximate floor: Chrome / Edge 93, Firefox 92, Safari 15.4. The library also relies on `IntersectionObserver`, `ResizeObserver`, `MutationObserver`, Pointer Events and `CSS.escape`.

The demo stylesheet additionally uses CSS container queries and `color-mix()` (Chrome 111, Firefox 113, Safari 16.2).

## Project structure

```
src/
  vanilla-slider/   vanilla-slider.js, vanilla-slider.min.js   the library
  domUtils/         domUtils.js, domUtils.min.js               helpers imported by the library
  polyfills/        scrollend.polyfill.js, .min.js             loaded on demand
demo/               index.html, horizontal.html, vertical.html, demo.css, demo.js
scripts/            build.mjs (minification), set-version.mjs (release)
CHANGELOG.md        release notes
```

## Using it without domUtils

`vanilla-slider.js` uses only two functions from [src/domUtils](https://github.com/gpizzimenti/js-utils): `getSiblings` and `isScrollable`. If you prefer a single self-contained file, you can inline them with a bundler or copy them by hand.

### With a bundler

```sh
npx esbuild src/vanilla-slider/vanilla-slider.js --bundle --format=esm --minify --outfile=vanilla-slider.standalone.min.js
```

esbuild copies in only the two functions the slider uses and drops the rest of `domUtils`. The result is one ES module of about 11.5 KB with the same exports. Rollup and Vite in library mode give the same result.

### By hand

1. In `src/vanilla-slider/vanilla-slider.js`, delete the first line:

   ```js
   import { getSiblings, isScrollable } from "../domUtils/domUtils.min.js";
   ```

2. Paste this in its place. It is the code from `src/domUtils/domUtils.js`, reduced to what the slider reads:

   ```js
   /** Siblings of `el`, nearest first, optionally only those matching `selector`, at most `nr`. */
   function getSiblings(el, isNext, nr = Number.POSITIVE_INFINITY, selector) {
   	const siblings = [];
   	let current = isNext ? el.nextElementSibling : el.previousElementSibling;

   	while (current && siblings.length < nr) {
   		if (!selector || current.matches(selector)) {
   			siblings.push(current);
   		}
   		current = isNext ? current.nextElementSibling : current.previousElementSibling;
   	}

   	return siblings;
   }

   /** Whether `element` can still scroll in each direction (1px tolerance for fractional offsets). */
   function isScrollable(element) {
   	const { scrollLeft, scrollTop, scrollWidth, scrollHeight, clientWidth, clientHeight } = element;
   	const TOLERANCE = 1;

   	return {
   		left: scrollLeft > TOLERANCE,
   		right: scrollLeft < scrollWidth - clientWidth - TOLERANCE,
   		up: scrollTop > TOLERANCE,
   		down: scrollTop < scrollHeight - clientHeight - TOLERANCE,
   	};
   }
   ```

   The full `isScrollable` in `domUtils` also returns `horizontal`, `vertical` and `both`; the slider does not use them.

3. Optionally minify it, for example with `npx terser vanilla-slider.js --module -c -m -o vanilla-slider.min.js`.

A hand-made copy does not follow updates to [domUtils](https://github.com/gpizzimenti/js-utils): repeat the steps when you update the library.

### The scrollend polyfill

Either way the polyfill stays a separate file, loaded only in browsers without native `scrollend`. Its default URL is `../polyfills/scrollend.polyfill.min.js` relative to the slider file, so you have three choices:

- keep a `polyfills/` folder next to the folder that contains the slider file;
- point `scrollendPolyfill` to another URL, for example jsDelivr: `https://cdn.jsdelivr.net/gh/gpizzimenti/vanilla-slider@0.3.0/src/polyfills/scrollend.polyfill.min.js`;
- set `scrollendPolyfill: null` to use the built-in timer fallback and ship no extra file at all.

If the file cannot be loaded, the slider logs a warning and uses the timer fallback.

## Versioning

The library follows [Semantic Versioning](https://semver.org/). Every release is a git tag (`v0.1.0`) with a [GitHub release](https://github.com/gpizzimenti/vanilla-slider/releases); changes are listed in the [changelog](CHANGELOG.md).

While the version is `0.x` the API may still change: a minor release can contain breaking changes, always listed in the changelog. For this library a breaking change is anything that can break existing code or CSS: renaming or removing an option, method, export or event, changing a default class name, CSS variable or event name, or changing what an existing method does.

The version can be read in four ways:

```js
import { VanillaSlider, VERSION } from "./src/vanilla-slider/vanilla-slider.min.js";

VERSION;                                  // "0.2.0"
VanillaSlider.version;                    // "0.2.0"
slider.version;                           // "0.2.0"
container.dataset.vanillasliderVersion;   // "0.2.0", set on init, removed by destroy()
```

The `data-vanillaslider-version` attribute also makes it visible in the browser's element inspector. The minified file starts with a `/*! vanilla-slider v0.1.0 … */` banner.

### Releasing

Requires Node.js. Once, after cloning: `npm install` (installs terser, used only for the build).

1. Add the changes to the `## [Unreleased]` section of `CHANGELOG.md` and commit them.
2. Run `npm version patch` (or `minor`, `major`, or an explicit `0.2.0`) on a clean working tree. It bumps `package.json`, writes the version into the source, the banner, this README and the changelog, rebuilds the `.min.js` files, commits and creates the `vX.Y.Z` tag.
3. `git push --follow-tags`
4. Create the GitHub release from the tag (Releases → Draft a new release) and paste the changelog section as its notes, or use the GitHub CLI: `gh release create vX.Y.Z --title vX.Y.Z --notes "…"`.

To rebuild the minified files without releasing: `npm run build`.

## License

[MIT](LICENSE) © 2026 Giuseppe Pizzimenti

## Credits & Acknowledgments

Code and documentation built with the assistance of [Claude](https://claude.ai) (Anthropic, Claude Opus 5.5, via the Claude app and Claude Code).