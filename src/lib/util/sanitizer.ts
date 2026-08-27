/**
 * HTML sanitizer for the app's translation strings.
 *
 * The client uses a small allowlist walker built on the browser's own
 * DOMParser instead of shipping sanitize-html (and its ~170KB of parser
 * dependencies) on the boot critical path. During prerendering there is no
 * DOM, so the build keeps using sanitize-html — the SSR-only dynamic import
 * below is dead-code-eliminated from the client bundle.
 */

type SanitizeHtmlFn = typeof import("sanitize-html").default;

let sanitizeHtmlServer: SanitizeHtmlFn | null = null;
if (import.meta.env.SSR) {
	sanitizeHtmlServer = (await import("sanitize-html")).default;
}

const ALLOWED_ATTRS: Record<string, string[]> = {
	a: ["href", "target", "rel", "class"],
	"*": ["class"],
};
const ALLOWED_SCHEMES = ["http", "https", "mailto", "blob"];
// Tags whose inner content must be dropped entirely, mirroring
// sanitize-html's nonTextTags default.
const NON_TEXT_TAGS = ["script", "style", "textarea", "option", "noscript"];

function isAllowedHref(value: string): boolean {
	try {
		// Relative URLs resolve against the dummy base and inherit its
		// (allowed) scheme; absolute URLs keep their own scheme. The URL
		// parser applies the same control-character stripping browsers do,
		// so scheme tricks like "java\tscript:" cannot slip through.
		const proto = new URL(value, "https://relative.invalid").protocol;
		return ALLOWED_SCHEMES.includes(proto.replace(/:$/, ""));
	} catch {
		return false;
	}
}

function copyAllowedNodes(
	src: Node,
	dst: Node,
	allowedTags: string[],
): void {
	for (const node of Array.from(src.childNodes)) {
		if (node.nodeType === Node.TEXT_NODE) {
			dst.appendChild(document.createTextNode(node.nodeValue ?? ""));
			continue;
		}
		if (node.nodeType !== Node.ELEMENT_NODE) continue; // drop comments etc.
		const el = node as Element;
		const tag = el.tagName.toLowerCase();
		if (!allowedTags.includes(tag)) {
			// Disallowed tag: discard it but keep its (sanitized) children,
			// except for tags whose content is not meaningful text.
			if (!NON_TEXT_TAGS.includes(tag)) {
				copyAllowedNodes(el, dst, allowedTags);
			}
			continue;
		}
		const clone = document.createElement(tag);
		const allowedAttrs = [
			...(ALLOWED_ATTRS[tag] ?? []),
			...ALLOWED_ATTRS["*"],
		];
		for (const attr of Array.from(el.attributes)) {
			const name = attr.name.toLowerCase();
			if (!allowedAttrs.includes(name)) continue;
			if (name === "href" && !isAllowedHref(attr.value)) continue;
			clone.setAttribute(name, attr.value);
		}
		dst.appendChild(clone);
		copyAllowedNodes(el, clone, allowedTags);
	}
}

export function sanitize(
	html: string,
	allowedTags: string[] = ["a", "b", "code", "br"],
): string {
	if (sanitizeHtmlServer) {
		return sanitizeHtmlServer(html, {
			allowedTags: allowedTags,
			allowedAttributes: {
				a: ["href", "target", "rel", "class"],
				"*": ["class"],
			},
			allowedSchemes: ["http", "https", "mailto", "blob"],
		});
	}
	const doc = new DOMParser().parseFromString(html, "text/html");
	const out = document.createElement("div");
	copyAllowedNodes(doc.body, out, allowedTags);
	return out.innerHTML;
}
