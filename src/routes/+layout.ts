import { browser } from "$app/environment";
import { getLocale } from "$lib/paraglide/runtime";
import { loadCatalog } from "$lib/i18n-lazy/lazy-catalogs.js";

export const load = async ({ data }) => {
	if (!browser) return data;

	// Make sure the active locale's translation catalog is available before
	// the page hydrates, so message lookups never fall back to the base
	// locale visibly. No-op (and no fetch) for the base locale.
	await loadCatalog(getLocale());
	window.plausible =
		window.plausible ||
		((_, opts) => {
			opts?.callback?.({
				status: 200,
			});
		});

	return data;
};

export const prerender = true;
export const trailingSlash = "always";
