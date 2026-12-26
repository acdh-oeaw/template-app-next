"use client";

import { createContext, use } from "react";

type OnNavigate = () => void;

/** Closes the menus around a navigation link when it is followed. Each menu also calls the one around it. */
export const NavigateContext = createContext<OnNavigate | undefined>(undefined);

export function useOnNavigate(): OnNavigate | undefined {
	return use(NavigateContext);
}
