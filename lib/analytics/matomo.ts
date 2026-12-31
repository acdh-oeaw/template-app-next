/** A queue of commands until `matomo.js` has loaded, which replaces it with an object that runs them on `push`. */
type MatomoQueue = Pick<Array<ReadonlyArray<unknown>>, "push">;

declare global {
	interface Window {
		_paq?: MatomoQueue;
	}
}

let previousUrl: string | null = null;
let previousRoute: string | null = null;
/** Tracks the page view that still waits for its title. */
let trackPending: (() => void) | null = null;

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
 * Calls back with the title of the page. After a client navigation to a page that was not prefetched, Next.js removes
 * the previous title before it adds the new one. Returns a function that stops waiting, and calls back without a
 * title.
 *
 * @see {@link https://github.com/vercel/next.js/issues/102582}
 */
function waitForTitle(callback: (title: string) => void): (() => void) | null {
	if (document.title !== "") {
		callback(document.title);
		return null;
	}

	const observer = new MutationObserver(() => {
		if (document.title !== "") {
			finish();
		}
	});

	function finish(title = document.title): void {
		observer.disconnect();
		callback(title);
	}

	observer.observe(document.head, { characterData: true, childList: true, subtree: true });

	return () => {
		finish("");
	};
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

	/** The title is now the one of another page. */
	trackPending?.();

	const referrer = previousUrl;

	trackPending = waitForTitle((title) => {
		trackPending = null;

		if (referrer != null) {
			queue.push(["setReferrerUrl", referrer]);
		}
		queue.push(["setCustomUrl", url.href]);
		queue.push(["setDocumentTitle", title]);
		queue.push(["trackPageView"]);
	});

	previousUrl = url.href;
	previousRoute = route;
}
