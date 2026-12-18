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
 */
export function initDemo(root, slider, prefix) {
	const frame = root.querySelector(".vs-frame");
	const track = root.querySelector(".vs__track");
	const readout = root.querySelector("[data-readout]");
	const log = root.querySelector("[data-log]");

	window.slider = slider;

	// Container size readout (content box = what the container queries measure).
	new ResizeObserver(([entry]) => {
		const { width, height } = entry.contentRect;
		readout.textContent = `${Math.round(width)} × ${Math.round(height)} px`;
	}).observe(frame);

	// Size presets.
	for (const btn of root.querySelectorAll("[data-preset]")) {
		btn.addEventListener("click", () => {
			frame.style.width = btn.dataset.width ?? "";
			frame.style.height = btn.dataset.height ?? "";
		});
	}

	// Event log: show / hide bubble from the slides to the container.
	const addLog = (e) => {
		const li = document.createElement("li");
		const label =
			e.target.getAttribute("aria-label") ??
			`slide ${[...track.children].indexOf(e.target) + 1}`;
		li.innerHTML = `<span class="ev-${e.type}">${e.type}</span> · ${label}`;
		log.prepend(li);
		while (log.children.length > 8) {
			log.lastElementChild.remove();
		}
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
}
