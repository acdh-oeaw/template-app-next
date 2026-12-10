"use client";

import { useLocale } from "next-intl";
import { useSearchParams } from "next/navigation";
import { type ReactNode, Suspense, useEffect } from "react";

import { initMatomo, trackPageView } from "#/lib/analytics/matomo.ts";
import { env } from "#/lib/env/public.ts";
import { usePathname } from "#/lib/navigation/navigation-hooks.ts";

export function Analytics(): ReactNode {
	const baseUrl = env.NEXT_PUBLIC_MATOMO_BASE_URL;
	const siteId = env.NEXT_PUBLIC_MATOMO_ID;

	if (siteId == null) {
		return null;
	}

	/** `useSearchParams()` opts out of prerendering up to the closest boundary. */
	return (
		<Suspense fallback={null}>
			<PageViewTracker baseUrl={baseUrl} siteId={siteId} />
		</Suspense>
	);
}

interface PageViewTrackerProps {
	baseUrl: string;
	siteId: string;
}

function PageViewTracker(props: Readonly<PageViewTrackerProps>): ReactNode {
	const { baseUrl, siteId } = props;

	const locale = useLocale();
	const pathname = usePathname();
	const searchParams = useSearchParams();

	useEffect(() => {
		initMatomo(baseUrl, siteId);
	}, [baseUrl, siteId]);

	const route = `${locale} ${pathname}?${searchParams.toString()}`;

	useEffect(() => {
		trackPageView(route);
	}, [route]);

	return null;
}
