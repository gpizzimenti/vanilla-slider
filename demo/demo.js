/* Demo-only helpers: size readout, size presets, event log, add/remove slides.
   None of this is needed to use VanillaSlider. */

const LOREM = [
	"Lorem ipsum dolor sit amet, consectetur adipiscing elit.",
	"Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.",
	"Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.",
	"Duis aute irure dolor in reprehenderit in voluptate velit esse.",
	"Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim id est laborum.",
	"Curabitur pretium tincidunt lacus, nulla gravida orci a odio.",
];

const SIZES = [
	[800, 600],
	[600, 800],
	[960, 540],
	[700, 700],
	[900, 600],
	[600, 900],
	[1000, 500],
	[640, 800],
];

let added = 0;

/** Build a slide like the ones in the static markup. */
function createSlide(prefix) {
	added += 1;
	const [w, h] = SIZES[added % SIZES.length];
	const li = document.createElement("li");
	li.className = "slide";
	li.style.setProperty("--ar", `${w} / ${h}`);
	li.innerHTML = `
		<figure>
			<img src="https://picsum.photos/seed/${prefix}-new-${added}/${w}/${h}"
				width="${w}" height="${h}" loading="lazy"
				alt="Added placeholder photo ${added} (${w} × ${h})">
			<figcaption>Added slide ${added} (${w} × ${h}). ${LOREM[added % LOREM.length]}</figcaption>
		</figure>`;
	return li;
}

/**
 * @param {HTMLElement} root   - element containing the demo (frame, toolbar, log)
 * @param {object} slider      - the VanillaSlider instance (exposed on window for the console)
 * @param {string} prefix      - picsum seed prefix for added slides
 * @param {(extra?: object) => object} [create] - builds a new slider with extra options (used by the "Buttons move" select)
 */
export function initDemo(root, slider, prefix, create) {
	const frame = root.querySelector(".vs-frame");
	const track = root.querySelector(".vs__track");
	const readout = root.querySelector("[data-readout]");
	const log = root.querySelector("[data-log]");

	window.slider = slider;

	// Button step: options are read at construction, so the slider is re-created with the new value.
	const stepSelect = root.querySelector("[data-button-step]");
	if (stepSelect && create) {
		stepSelect.addEventListener("change", () => {
			window.slider.destroy();
			window.slider = create({ buttonStep: stepSelect.value });
		});
	}

	// Library version, from the instance getter.
	const nav = document.querySelector(".site-nav");
	if (nav && !nav.querySelector(".version")) {
		const version = document.createElement("span");
		version.className = "version";
		version.textContent = `v${slider.version}`;
		nav.append(version);
	}

	// Container size readout (content box = what the container queries measure).
	new ResizeObserver(([entry]) => {
		const { width, height } = entry.contentRect;
		readout.textContent = `${Math.round(width)} × ${Math.round(height)} px`;
	}).observe(frame);

	// Edge resize handles: right edge = width, bottom edge = height (the corner is native CSS resize).
	initResizeHandles(frame);

	// Size presets.
	for (const btn of root.querySelectorAll("[data-preset]")) {
		btn.addEventListener("click", () => {
			frame.style.width = btn.dataset.width ?? "";
			frame.style.height = btn.dataset.height ?? "";
		});
	}

	// Event log: show / hide bubble from the slides to the container.
	const logLine = (type, text) => {
		const li = document.createElement("li");
		const tag = document.createElement("span");
		tag.className = `ev-${type}`;
		tag.textContent = type;
		li.append(tag, ` · ${text}`);
		log.prepend(li);
		while (log.children.length > 8) {
			log.lastElementChild.remove();
		}
	};
	const addLog = (e) => {
		const label =
			e.target.getAttribute("aria-label") ??
			`slide ${[...track.children].indexOf(e.target) + 1}`;
		logLine(e.type, label);
	};
	frame.addEventListener("show", addLog);
	frame.addEventListener("hide", addLog);

	// Add / remove slides: the MutationObserver inside VanillaSlider refreshes automatically.
	root.querySelector("[data-add]")?.addEventListener("click", () => {
		track.append(createSlide(prefix));
	});
	root.querySelector("[data-remove]")?.addEventListener("click", () => {
		const slides = track.querySelectorAll(".slide");
		if (slides.length > 1) {
			slides[slides.length - 1].remove();
		}
	});

	// Auto-add ("infinite" list): when the last slide becomes visible, append N more.
	// Driven only by the slider's `show` event; the new slides are picked up by its
	// MutationObserver, which re-enables the next button.
	const autoAdd = root.querySelector("[data-auto-add]");
	const autoCount = root.querySelector("[data-auto-count]");
	const MAX_SLIDES = 200; // safety cap for the demo

	if (!autoAdd) {
		return;
	}

	const lastSlide = () => {
		const slides = track.querySelectorAll(".slide");
		return slides[slides.length - 1];
	};

	const fill = () => {
		const total = track.querySelectorAll(".slide").length;

		if (total >= MAX_SLIDES) {
			autoAdd.checked = false;
			logLine("auto", `stopped at ${MAX_SLIDES} slides`);
			return;
		}

		const requested = Math.min(20, Math.max(1, Number.parseInt(autoCount?.value, 10) || 5));
		const count = Math.min(requested, MAX_SLIDES - total);
		const fragment = document.createDocumentFragment();

		for (let i = 0; i < count; i++) {
			fragment.append(createSlide(prefix));
		}

		track.append(fragment);
		logLine("auto", `+${count} slides (${total + count} total)`);
	};

	frame.addEventListener("show", (e) => {
		if (autoAdd.checked && e.target === lastSlide()) {
			fill();
		}
	});

	// Checking the box while the last slide is already in view adds right away.
	autoAdd.addEventListener("change", () => {
		if (autoAdd.checked && lastSlide()?.classList.contains("is-visible")) {
			fill();
		}
	});
}

/** Pointer and keyboard resizing of the frame from its right and bottom edges. */
function initResizeHandles(frame) {
	const MIN = 200; // same as the CSS min-width / min-height
	const MAX_HEIGHT = 2000;
	const STEP = 20; // px per arrow key, 100 with Shift

	// The widest the frame may be: CSS max-width is 100% of its containing block.
	const maxWidth = () => {
		const previous = frame.style.width;
		frame.style.width = "100%";
		const width = frame.getBoundingClientRect().width;
		frame.style.width = previous;
		return width;
	};

	const clamp = (value, max) => Math.round(Math.min(max, Math.max(MIN, value)));

	const update = (handle) => {
		const rect = frame.getBoundingClientRect();
		const isX = handle.dataset.resize === "x";
		handle.setAttribute("aria-valuenow", Math.round(isX ? rect.width : rect.height));
		handle.setAttribute("aria-valuemin", MIN);
		handle.setAttribute("aria-valuemax", Math.round(isX ? maxWidth() : MAX_HEIGHT));
	};

	for (const handle of frame.querySelectorAll("[data-resize]")) {
		const isX = handle.dataset.resize === "x";
		let start = 0;
		let startSize = 0;
		let max = 0;

		handle.addEventListener("pointerdown", (e) => {
			if (e.button !== 0) {
				return;
			}
			e.preventDefault();
			const rect = frame.getBoundingClientRect();
			start = isX ? e.clientX : e.clientY;
			startSize = isX ? rect.width : rect.height;
			max = isX ? maxWidth() : MAX_HEIGHT;
			handle.setPointerCapture(e.pointerId);
			handle.classList.add("is-dragging");
			document.body.classList.add("is-resizing");
		});

		handle.addEventListener("pointermove", (e) => {
			if (!handle.hasPointerCapture(e.pointerId)) {
				return;
			}
			const delta = (isX ? e.clientX : e.clientY) - start;
			frame.style[isX ? "width" : "height"] = `${clamp(startSize + delta, max)}px`;
		});

		const end = (e) => {
			if (handle.hasPointerCapture(e.pointerId)) {
				handle.releasePointerCapture(e.pointerId);
			}
			handle.classList.remove("is-dragging");
			document.body.classList.remove("is-resizing");
			update(handle);
		};
		handle.addEventListener("pointerup", end);
		handle.addEventListener("pointercancel", end);

		handle.addEventListener("keydown", (e) => {
			const grow = isX ? "ArrowRight" : "ArrowDown";
			const shrink = isX ? "ArrowLeft" : "ArrowUp";
			if (e.key !== grow && e.key !== shrink) {
				return;
			}
			e.preventDefault();
			const rect = frame.getBoundingClientRect();
			const step = (e.shiftKey ? 100 : STEP) * (e.key === grow ? 1 : -1);
			const size = (isX ? rect.width : rect.height) + step;
			frame.style[isX ? "width" : "height"] = `${clamp(size, isX ? maxWidth() : MAX_HEIGHT)}px`;
			update(handle);
		});

		update(handle);
	}

	// Keep aria-valuenow in step with presets, the native corner resizer and window resizes.
	new ResizeObserver(() => {
		for (const handle of frame.querySelectorAll("[data-resize]")) {
			if (!handle.classList.contains("is-dragging")) {
				update(handle);
			}
		}
	}).observe(frame);
}
