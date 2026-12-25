"use client";

import { createContext } from "react";

/**
 * True while the page shows kept data under its one stale notice: the reads around
 * it then stay quiet about the same failure.
 */
export const PageStaleContext = createContext(false);
