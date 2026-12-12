"use client";

/**
 * @module lib/gsap
 * Selective client-side GSAP registration with ScrollTrigger and @gsap/react
 * useGSAP hook for leak-free lifecycle cleanup and reduced-motion safety.
 */
import { gsap } from "gsap";
import { useGSAP } from "@gsap/react";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(useGSAP, ScrollTrigger);

export const ALLOW_MOTION_QUERY = "(prefers-reduced-motion: no-preference)";

export { gsap, useGSAP, ScrollTrigger };
