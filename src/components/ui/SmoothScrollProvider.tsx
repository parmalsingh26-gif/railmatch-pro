import React from 'react';

/**
 * Uses native hardware-accelerated browser scrolling (120Hz ProMotion / wheel inertia)
 * with zero JS rAF hijacking so long transfer lists stay silky-smooth and responsive.
 */
export function SmoothScrollProvider({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
