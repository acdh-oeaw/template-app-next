/** A queue of commands until `matomo.js` has loaded, which replaces it with an object that runs them on `push`. */
type MatomoQueue = Pick<Array<ReadonlyArray<unknown>>, "push">;

declare global {
	interface Window {
		_paq?: MatomoQueue;
	}
}

let previousUrl: string | null = null;
let previousRoute: string | null = null;

/** Without cookies, so that no consent banner is needed. */
export function initMatomo(baseUrl: string, siteId: string): void {
	if (window._paq != null) {
		return;
	}

	const queue: MatomoQueue = (window._paq = []);
	queue.push(["disableCookies"]);
	queue.push(["enableHeartBeatTimer"]);
	/** Listens to clicks on `document.body`, so that it also tracks links that are rendered later. */
	queue.push(["enableLinkTracking"]);
	queue.push(["setTrackerUrl", new URL("./matomo.php", baseUrl).href]);
	queue.push(["setSiteId", siteId]);

	const script = document.createElement("script");
	script.async = true;
	script.src = new URL("./matomo.js", baseUrl).href;
	document.head.append(script);
}

/**
 * Tracks the current url, without its fragment, and the previous url as referrer after client navigations. On the first
 * page view, Matomo uses `document.referrer`. Tracks each `route` once, because effects run twice in development with
 * strict mode.
 *
 * @see {@link https://developer.matomo.org/guides/spa-tracking}
 */
export function trackPageView(route: string): void {
	const queue = window._paq;

	if (queue == null) {
		return;
	}

	if (route === previousRoute) {
		return;
	}

	const url = new URL(window.location.href);
	url.hash = "";

	if (previousUrl != null) {
		queue.push(["setReferrerUrl", previousUrl]);
	}
	queue.push(["setCustomUrl", url.href]);
	queue.push(["setDocumentTitle", document.title]);
	queue.push(["trackPageView"]);

	previousUrl = url.href;
	previousRoute = route;
}
