/*-----------------------------------------------------------------------------------------------*/

export const escapeHtml = (html) => {
	const text = document.createTextNode(html);
	const p = document.createElement("p");
	p.appendChild(text);
	return p.innerHTML.replace(/"/g, "&quot;");
};

/*-----------------------------------------------------------------------------------------------*/

export const unescapeHtml = (html) => {
	const doc = new DOMParser().parseFromString(html, "text/html");
	return doc.documentElement.textContent;
};

/*-----------------------------------------------------------------------------------------------*/

export const index = (element) =>
	element?.parentElement
		? Array.from(element.parentElement.children).indexOf(element)
		: -1;

/*-----------------------------------------------------------------------------------------------*/

export const getCSSVariable = (name, context) => {
	if (typeof window === "undefined") return "";
	return window
		.getComputedStyle(context || document.documentElement)
		.getPropertyValue(name)
		.trim();
};

/*----------------------------------------------------------------*/

export function getLang(dflt) {
	// Priorità: <html lang> della pagina, poi lingua del browser, poi dflt, poi "en".
	const htmlLang = document.documentElement.getAttribute("lang")?.trim();
	if (htmlLang) return htmlLang.toLowerCase().split("-")[0];

	// Intl.Locale lancia RangeError su tag mancanti o non validi: in quel caso si passa al fallback.
	try {
		const browserLang = new Intl.Locale(navigator.language).language;
		if (browserLang) return browserLang;
	} catch {
		/* navigator.language assente o non valido */
	}

	return dflt || "en";
}

/*----------------------------------------------------------------*/

export function getBase() {
	return document.querySelector("base")?.getAttribute("href");
}

/*-----------------------------------------------------------------------------------------------*/

/**
 * @param {Element} el - The starting DOM element
 * @param {boolean} isNext - true for next siblings, false for previous
 * @param {number} [nr] - Optional: limit the number of siblings returned
 * @param {string} [selector] - Optional: only count/return siblings matching this selector
 * @returns {Element[]} Array of sibling elements, nearest first
 */
export function getSiblings(
	el,
	isNext,
	nr = Number.POSITIVE_INFINITY,
	selector,
) {
	const siblings = [];
	let current = isNext ? el.nextElementSibling : el.previousElementSibling;

	while (current && siblings.length < nr) {
		if (!selector || current.matches(selector)) {
			siblings.push(current);
		}
		current = isNext
			? current.nextElementSibling
			: current.previousElementSibling;
	}

	return siblings;
}

/*-----------------------------------------------------------------------------------------------*/

export const isScrollable = (element) => {
	const scrollLeft = element.scrollLeft;
	const scrollTop = element.scrollTop;
	const scrollWidth = element.scrollWidth;
	const scrollHeight = element.scrollHeight;
	const clientWidth = element.clientWidth;
	const clientHeight = element.clientHeight;

	const style = window.getComputedStyle(element);
	// <html>/<body> (o lo scrollingElement) scorrono anche con overflow "visible":
	// è il viewport a fare da contenitore di scroll.
	const isRootScroller =
		element === document.scrollingElement ||
		element === document.documentElement ||
		element === document.body;
	const scrollsOn = (overflow) =>
		overflow === "scroll" ||
		overflow === "auto" ||
		overflow === "overlay" ||
		(isRootScroller && overflow === "visible");

	const HasV = scrollsOn(style.overflowY) && scrollHeight > clientHeight;
	const HasH = scrollsOn(style.overflowX) && scrollWidth > clientWidth;
	// up/down/left/right indicano solo se c'è ancora spazio da scorrere in quella direzione,
	// indipendentemente da overflow: un contenitore con overflow "hidden" può essere fatto
	// scorrere via script (es. pulsanti prev/next di ScrollableList).
	// 1px tolerance: scroll offsets are fractional with zoom / high-density displays,
	// so exact comparisons leave "can scroll" true at the very ends.
	const TOLERANCE = 1;
	const CanScrollLeft = scrollLeft > TOLERANCE;
	const CanScrollRight = scrollLeft < scrollWidth - clientWidth - TOLERANCE;
	const CanScrollTop = scrollTop > TOLERANCE;
	const CanScrollDown = scrollTop < scrollHeight - clientHeight - TOLERANCE;

	return {
		vertical: HasV,
		horizontal: HasH,
		both: HasV && HasH,
		up: CanScrollTop,
		down: CanScrollDown,
		left: CanScrollLeft,
		right: CanScrollRight,
	};
};

/*---------------------------------------------------------------------------------------*/
/**
 * @param {Element} el
 * @param {{ partial?: boolean, root?: Element|null }} [opts]
 *   partial: true = basta che sia visibile in parte; false = deve essere interamente dentro
 *   root: contenitore scrollabile di riferimento (default: viewport)
 */
export const isInView = (el, { partial = true, root = null } = {}) => {
	const r = el.getBoundingClientRect();

	let top = 0,
		left = 0;
	let bottom = window.innerHeight || document.documentElement.clientHeight;
	let right = window.innerWidth || document.documentElement.clientWidth;

	if (root) {
		const rr = root.getBoundingClientRect();
		top = Math.max(top, rr.top);
		left = Math.max(left, rr.left);
		bottom = Math.min(bottom, rr.bottom);
		right = Math.min(right, rr.right);
	}

	return partial
		? r.bottom > top && r.top < bottom && r.right > left && r.left < right
		: r.top >= top && r.left >= left && r.bottom <= bottom && r.right <= right;
};

/*---------------------------------------------------------------------------------------*/

const VOID_ELEMENTS = new Set([
	"area",
	"base",
	"br",
	"col",
	"embed",
	"hr",
	"img",
	"input",
	"link",
	"meta",
	"source",
	"track",
	"wbr",
]);

const URL_ATTRIBUTES = new Set([
	"href",
	"src",
	"action",
	"formaction",
	"poster",
	"cite",
	"background",
	"xlink:href",
]);

const SAFE_URL_SCHEMES = new Set(["http:", "https:", "mailto:", "tel:"]);

const isSafeUrl = (value) => {
	// I browser ignorano spazi e caratteri di controllo dentro lo schema ("java\tscript:")
	const compact = String(value).replace(/[\u0000-\u0020\u007f]/g, "");
	const scheme = compact.match(/^([a-z][a-z\d+.-]*:)/i)?.[1];
	return !scheme || SAFE_URL_SCHEMES.has(scheme.toLowerCase());
};

/**
 * Strips HTML tags using DOMParser, with optional whitelist of tags to preserve.
 * Il testo viene sempre ri-escapato; gli attributi on* non passano mai; negli attributi URL
 * (href, src, action, ...) sono ammessi solo URL relativi e gli schemi http, https, mailto, tel.
 *
 * @param {string} html - The HTML string to process.
 * @param {string[]|"minimal"} [allowedTags=[]] - Tags to preserve (e.g. ['a', 'strong']),
 *   oppure il nome di una whitelist predefinita ("minimal").
 * @param {string[]} [allowedAttributes=[]] - Attributes to preserve (e.g. ['class', 'data-*']).
 *   Una voce che termina con "*" vale come prefisso.
 * @param {boolean} [externalAnchors=false] - Se true, sui tag <a> conservati imposta href assoluto
 *   (se sicuro), target="_blank" e rel="nofollow noopener noreferrer", ignorando quelli originali.
 * @returns {string} - The cleaned string.
 */
export const stripHtmlTags = (
	html,
	allowedTags,
	allowedAttributes = [],
	externalAnchors = false,
) => {
	if (!html) {
		return "";
	}

	const whitelists = {
		minimal: [
			"strong",
			"em",
			"b",
			"i",
			"u",
			"q",
			"br",
			"a",
			"ol",
			"ul",
			"li",
			"dl",
			"dt",
			"dd",
			"dfn",
			"cite",
			"blockquote",
			"address",
			"acronym",
			"abbr",
			"bdo",
			"bdi",
			"p",
			"s",
			"del",
			"ins",
			"mark",
		],
	};

	const parser = new DOMParser();
	const doc = parser.parseFromString(html, "text/html");
	const allowed = Array.isArray(allowedTags)
		? allowedTags.map((t) => t.toLowerCase())
		: (typeof allowedTags === "string" && whitelists[allowedTags]) || [];

	const isAttributeAllowed = (name) =>
		allowedAttributes.some((rule) =>
			rule.endsWith("*") ? name.startsWith(rule.slice(0, -1)) : rule === name,
		);

	function processNode(node) {
		// Text nodes — re-escaped, altrimenti "&lt;script&gt;" tornerebbe markup attivo
		if (node.nodeType === Node.TEXT_NODE) {
			return escapeHtml(node.textContent);
		}

		// Element nodes
		if (node.nodeType === Node.ELEMENT_NODE) {
			const tag = node.tagName.toLowerCase();
			const children = Array.from(node.childNodes).map(processNode).join("");

			if (allowed.includes(tag)) {
				const isExternalAnchor = tag === "a" && externalAnchors;

				// Rebuild the tag with its attributes
				const attrs = Array.from(node.attributes)
					.filter((a) => {
						const name = a.name.toLowerCase();
						if (name.startsWith("on")) return false;
						if (isExternalAnchor && ["target", "rel", "href"].includes(name))
							return false;
						if (!isAttributeAllowed(name)) return false;
						if (URL_ATTRIBUTES.has(name) && !isSafeUrl(a.value)) return false;
						return true;
					})
					.map((a) => `${a.name}="${escapeHtml(a.value)}"`);

				if (isExternalAnchor) {
					const rawHref = node.getAttribute("href");
					if (rawHref?.trim() && isSafeUrl(rawHref)) {
						attrs.push(
							`href="${escapeHtml(node.href)}"`,
							'target="_blank"',
							'rel="nofollow noopener noreferrer"',
						);
					}
				}

				const openTag = attrs.length
					? `<${tag} ${attrs.join(" ")}>`
					: `<${tag}>`;
				return VOID_ELEMENTS.has(tag) ? openTag : `${openTag}${children}</${tag}>`;
			}

			// Disallowed tag — drop the tag but keep its inner content
			return children;
		}

		return "";
	}

	return Array.from(doc.body.childNodes).map(processNode).join("");
};

/*-----------------------------------------------------------------------------------------------*/

/**
 * @returns {IntersectionObserver|false} The observer (so callers can disconnect it),
 *   or false when no elements were provided.
 */
export function setIntersectionObserverItems(options) {
	if (!options?.elements) {
		return false;
	}

	// Accetta un singolo Element, NodeList, HTMLCollection, Array o Set (duplicati rimossi)
	const elements =
		options.elements instanceof Element
			? [options.elements]
			: Array.from(new Set(options.elements));

	if (!elements.length) {
		return false;
	}

	let intersectionObserver;
	let itemsObserved = elements.length;

	const onIntersection = function onIntersection(entries) {
		entries.forEach((entry) => {
			if (entry.isIntersecting) {
				options.callbackIn?.(entry);

				if (!options.dontUnobserve && intersectionObserver) {
					intersectionObserver.unobserve(entry.target);
					itemsObserved -= 1;

					if (itemsObserved === 0) {
						intersectionObserver.disconnect();
						intersectionObserver = null;
						options.callbackCompleted?.();
					}
				}
			} else if (options.callbackOut) {
				options.callbackOut(entry);
			}
		});
	};

	let observerOptions;

	if (
		options.root ||
		options.rootMargin ||
		options.threshold !== undefined
	) {
		observerOptions = {};

		if (options.root) {
			observerOptions.root = options.root;
		}
		if (options.rootMargin) {
			observerOptions.rootMargin = options.rootMargin;
		}
		if (options.threshold !== undefined) {
			observerOptions.threshold = options.threshold;
		}
	}

	intersectionObserver = new IntersectionObserver(
		onIntersection,
		observerOptions,
	);

	elements.forEach((element) => {
		intersectionObserver.observe(element);
	});

	return intersectionObserver;
}

/*-----------------------------------------------------------------------------------------------*/
