# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html). While the version is `0.x`, a minor release may contain breaking changes; they are always listed under **Changed** or **Removed**.

## [Unreleased]

## [0.4.0] - 2026-12-20

### Added

- `buttonStep: "shift"`: buttons move by one slide, or by a page with the Shift key held (Shift+click, Shift+Enter, Shift+Space).
- `holdToScroll` option (default `true`) and `holdSpeed` (px/s, default 600): keeping a prev / next button pressed scrolls continuously with snapping suspended, until release or the end of the list.
- Demos: "1 slide, Shift+click 1 page" choice in the "Buttons move" select; button styles that prevent touch callouts during a hold.

### Changed

- **Breaking:** `shift()` is renamed `shiftSlides()`, for consistency with `goToSlide()` / `goToNextSlide()` / `goToPrevSlide()`. Same arguments and return value; `shift()` no longer exists.
- Enter and Space on the prev / next buttons now act on key release (needed for press-and-hold); a held key no longer repeats steps.

## [0.3.0] - 2026-12-20

### Added

- `shift(forward = true)` public method: scrolls by one page (as many slides as are visible, at least one). The mouse swipe now calls it.
- `buttonStep` option, `"slide"` (default, unchanged behaviour) or `"page"`: what the prev / next buttons move by.
- `goToPrevSlide()` and `goToNextSlide()` return the target slide, or `null` when they scroll to the start / end of the list.
- Demos: "Buttons move: 1 slide / 1 page" select.

### Fixed

- With no slide reaching `visibleRatio` (scrolled halfway between slides, or inside a slide larger than the container), the buttons and the swipe jumped to the start or end of the list. The partially visible slide in the direction of travel is now the first step.

## [0.2.0] - 2026-12-20

### Added

- `shadowRange` option (px): the scroll-shadow variables ramp from 0 to 1 over that distance from each edge, independently of the content length, so edge fades stay visible with many or small slides. Default `null` keeps the linear scroll-progress behaviour.
- README: note on declaring variables derived from the scroll-shadow properties on the container itself.
- Demos use `shadowRange: 40`, matching their 2.5rem fade.

## [0.1.0] - 2026-12-19

First tagged release.

### Added

- `VanillaSlider` class: carousel on a native scroll container, horizontal or vertical (`orientation`).
- Prev / next buttons, found by class inside the container, then in its parent, then by id; enabled and disabled automatically.
- Visibility tracking with an own `IntersectionObserver`: `is-visible` class and `show` / `hide` events, fired only on transitions; `visibleRatio` option (default 0.8), measured against `min(slide size, container size)`.
- Automatic refresh through a `MutationObserver` when slides are added, removed or moved; public `refresh()`.
- Mouse swipe with Pointer Events (mouse only), suppressing the click that ends a swipe.
- Public methods `goToPrevSlide(skip)`, `goToNextSlide(skip)`, `goToSlide(target, { align })`, `checkScroller(checkCallback, changeCallback)`, `destroy()`.
- Version: `VERSION` export, `VanillaSlider.version`, `slider.version`, and the `data-vanillaslider-version` attribute on the container.
- Scroll progress CSS custom properties (`--scrollshadow-opacity-top` / `--scrollshadow-opacity-bottom`).
- WAI-ARIA APG carousel semantics (`applyAria`, `ariaLabel`, `slideLabel`), `aria-hidden` on slides out of view, keyboard focus scrolling a hidden slide into view.
- `prefers-reduced-motion` support.
- Configurable ids, class names, CSS variables and event names; `VANILLA_SLIDER_DEFAULTS` export.
- On-demand `scrollend` polyfill (`scrollendPolyfill` option, `null` for a timer fallback).
- Works with or without CSS scroll-snap: snapping is suspended during programmatic scrolls so the browser never re-snaps the target away.
- One instance per container: a new instance replaces the previous one.
- Demos (horizontal and vertical) with container-query layouts, resizable frame, event log, add / remove / auto-add slides.

[Unreleased]: https://github.com/gpizzimenti/vanilla-slider/compare/v0.4.0...HEAD
[0.4.0]: https://github.com/gpizzimenti/vanilla-slider/releases/tag/v0.4.0
[0.3.0]: https://github.com/gpizzimenti/vanilla-slider/releases/tag/v0.3.0
[0.2.0]: https://github.com/gpizzimenti/vanilla-slider/releases/tag/v0.2.0
[0.1.0]: https://github.com/gpizzimenti/vanilla-slider/releases/tag/v0.1.0
