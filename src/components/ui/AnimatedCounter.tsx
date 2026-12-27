import React, { useEffect, useRef, useState } from 'react';
import { useInView, useMotionValue, useSpring } from 'motion/react';

interface AnimatedCounterProps {
  value: number;
  suffix?: string;
  prefix?: string;
  className?: string;
  fallback?: string;
}

export const AnimatedCounter: React.FC<AnimatedCounterProps> = ({
  value,
  suffix = '',
  prefix = '',
  className,
  fallback = '—',
}) => {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.2 });
  const motionVal = useMotionValue(0);
  const springVal = useSpring(motionVal, { stiffness: 75, damping: 20, mass: 0.8 });
  const [display, setDisplay] = useState<string>(value > 0 ? '0' : fallback);

  useEffect(() => {
    if (value <= 0) {
      setDisplay(fallback);
      return;
    }
    if (inView) {
      motionVal.set(value);
    }
  }, [value, inView, motionVal, fallback]);

  useEffect(() => {
    const unsubscribe = springVal.on('change', (latest) => {
      if (value > 0) {
        setDisplay(`${prefix}${Math.round(latest).toLocaleString('en-IN')}${suffix}`);
      }
    });
    return unsubscribe;
  }, [springVal, value, prefix, suffix]);

  return (
    <span ref={ref} className={className}>
      {value <= 0 ? fallback : display}
    </span>
  );
};
