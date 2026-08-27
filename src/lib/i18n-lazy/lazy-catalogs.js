/**
 * Lazy per-locale translation catalogs.
 *
 * The compiled message modules only embed the base locale; every other
 * locale's message functions live in a catalog chunk under ./catalogs/ that
 * is generated at build time (see scripts/splitLocaleMessages.mjs) and loaded
 * here. Until a locale's catalog is loaded, message lookups fall back to the
 * base locale — the root layout awaits loadCatalog() before hydration, so
 * users never see that fallback.
 */

const loaded = new Map();
const pending = new Map();

/**
 * @param {string} locale
 * @param {string} key message function name
 * @param {Record<string, unknown>} inputs
 * @returns {string | undefined} the translated message, or undefined when the
 * catalog (or the message) is unavailable so the caller can fall back.
 */
export function getCatalogMessage(locale, key, inputs) {
	const catalog = loaded.get(locale);
	if (!catalog) return undefined;
	const fn = catalog[key];
	return typeof fn === "function" ? fn(inputs) : undefined;
}

/**
 * Loads the catalog for a locale (no-op for the base locale or when already
 * loaded). Safe to call repeatedly.
 * @param {string} locale
 * @returns {Promise<void>}
 */
export function loadCatalog(locale) {
	if (!locale || locale === "en" || loaded.has(locale)) {
		return Promise.resolve();
	}
	if (!pending.has(locale)) {
		pending.set(
			locale,
			import(`./catalogs/${locale}.js`)
				.then((mod) => {
					loaded.set(locale, mod);
				})
				.catch((err) => {
					pending.delete(locale);
					console.warn(
						`[i18n] failed to load catalog for "${locale}":`,
						err,
					);
				}),
		);
	}
	return pending.get(locale);
}
