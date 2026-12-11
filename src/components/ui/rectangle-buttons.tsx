"use client";

/**
 * @module components/ui/rectangle-buttons
 * Canonical ThreeUI RectangleButtons (`dot-border-button`) implementation preserving the
 * authored DOM/CSS corner dots, sequential dashed border strokes, light/dark grading tokens,
 * and diagonal hatch backdrop from dot-border-button.html without decorative button symbols.
 */
import React, { type CSSProperties } from "react";
import Link from "next/link";
import "./dot-border-button.css";

export type RectangleButtonVariant = "dot-border-button";
export type RectangleButtonMode = "dark" | "light";

export interface RectangleButtonsProps {
  variant?: RectangleButtonVariant;
  mode?: RectangleButtonMode;
  hue?: number;
  saturation?: number;
  brightness?: number;
  label?: string;
  href?: string;
  onClick?: () => void;
  className?: string;
  style?: CSSProperties;
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value));
}

export function RectangleButtons({
  variant = "dot-border-button",
  mode = "dark",
  hue = 0,
  saturation = 1.0,
  brightness = 1.0,
  label = "Start Creating",
  href,
  onClick,
  className,
  style,
}: RectangleButtonsProps) {
  const safeMode: RectangleButtonMode = mode === "light" ? "light" : "dark";
  const safeHue = clamp(hue, -180, 180);
  const safeSaturation = clamp(saturation, 0, 2);
  const safeBrightness = clamp(brightness, 0.35, 1.65);
  const filter =
    safeHue === 0 && safeSaturation === 1 && safeBrightness === 1
      ? undefined
      : `hue-rotate(${safeHue}deg) saturate(${safeSaturation}) brightness(${safeBrightness})`;

  const innerContent = <span className="btn-text">{label}</span>;

  return (
    <div
      data-variant={variant}
      data-threeui-mode={safeMode}
      className={
        className
          ? `threeui-dot-border-wrapper ${className}`
          : "threeui-dot-border-wrapper"
      }
      style={{ filter, ...style }}
    >
      <div className="threeui-line horizontal top" aria-hidden="true" />
      <div className="threeui-line vertical right" aria-hidden="true" />
      <div className="threeui-line horizontal bottom" aria-hidden="true" />
      <div className="threeui-line vertical left" aria-hidden="true" />

      <div className="threeui-dot top left" aria-hidden="true" />
      <div className="threeui-dot top right" aria-hidden="true" />
      <div className="threeui-dot bottom right" aria-hidden="true" />
      <div className="threeui-dot bottom left" aria-hidden="true" />

      {href ? (
        <Link href={href} className="threeui-dot-border-btn">
          {innerContent}
        </Link>
      ) : (
        <button
          type="button"
          onClick={onClick}
          className="threeui-dot-border-btn"
        >
          {innerContent}
        </button>
      )}
    </div>
  );
}
