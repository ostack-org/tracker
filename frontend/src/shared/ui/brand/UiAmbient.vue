<script setup lang="ts">
// A quiet backdrop for welcome screens: northern lights over a sky of faint
// stars. Anything in the slot sits above it.
//
// Kept cheap on purpose. Each curtain is an SVG drawn and blurred once; only
// transform and opacity animate, which the browser composites on the GPU
// without repainting. Nothing animates a filter, a gradient or layout. It holds
// still for people who prefer reduced motion.
import { useId } from 'vue';

const props = withDefaults(defineProps<{ stars?: number }>(), { stars: 110 });

// SVG ids are global to the page; several backdrops may be on one.
const id = useId();
const uid = (name: string) => `${id}-${name}`;

const rand = (min: number, max: number) => min + Math.random() * (max - min);
// Scattered once per mount, so a re-render doesn't reshuffle them. Most of the
// stars sit high, where the sky is darkest; a few in eight twinkle.
const stars = Array.from({ length: props.stars }, (_, i) => ({
  left: `${rand(0, 100).toFixed(2)}%`,
  top: `${(Math.pow(Math.random(), 1.6) * 100).toFixed(2)}%`,
  size: `${rand(1, 2).toFixed(1)}px`,
  opacity: rand(0.2, 0.6).toFixed(2),
  twinkle: i % 8 === 0,
  delay: `${rand(-8, 0).toFixed(1)}s`,
}));

// Each curtain: its colours, the wave of its lower edge and the top it fades to.
const curtains = [
  {
    name: 'a',
    from: 'teal',
    to: 'green',
    d: 'M-20 62 C5 48 30 78 55 58 S95 40 120 52 L120 4 C95 -6 70 18 45 4 S5 0 -20 14 Z',
  },
  {
    name: 'b',
    from: 'cyan',
    to: 'blue',
    d: 'M-20 88 C10 74 35 98 60 82 S100 70 120 80 L120 30 C100 22 70 44 45 30 S5 26 -20 40 Z',
  },
  {
    name: 'c',
    from: 'purple',
    to: 'pink',
    d: 'M-20 46 C15 36 40 60 65 44 S100 30 120 38 L120 -10 C95 -16 70 4 40 -8 S0 -12 -20 0 Z',
  },
] as const;
</script>

<template>
  <div class="ambient">
    <div class="layers" aria-hidden="true">
      <span
        v-for="(s, i) in stars"
        :key="i"
        class="star"
        :class="{ twinkle: s.twinkle }"
        :style="{
          left: s.left,
          top: s.top,
          width: s.size,
          height: s.size,
          '--o': s.opacity,
          animationDelay: s.delay,
        }"
      />

      <div v-for="c in curtains" :key="c.name" class="curtain" :class="c.name">
        <svg viewBox="0 0 100 150" preserveAspectRatio="none">
          <defs>
            <!-- Brightest at the lower edge, fading up into the sky. -->
            <linearGradient :id="uid(`fill-${c.name}`)" x1="0" y1="1" x2="0" y2="0">
              <stop offset="0" :class="`stop-${c.from}`" stop-opacity=".85" />
              <stop offset=".35" :class="`stop-${c.to}`" stop-opacity=".4" />
              <stop offset="1" :class="`stop-${c.to}`" stop-opacity="0" />
            </linearGradient>
            <!-- Vertical rays: stripes of uneven strength across the curtain. -->
            <pattern
              :id="uid(`rays-${c.name}`)"
              width="13"
              height="150"
              patternUnits="userSpaceOnUse"
            >
              <rect width="13" height="150" class="ray" opacity=".45" />
              <rect x="0" width="2" height="150" class="ray" />
              <rect x="3.5" width="1" height="150" class="ray" opacity=".6" />
              <rect x="6" width="3" height="150" class="ray" opacity=".85" />
              <rect x="10.5" width="1.2" height="150" class="ray" opacity=".5" />
            </pattern>
            <mask :id="uid(`mask-${c.name}`)">
              <rect
                x="-20"
                y="-20"
                width="140"
                height="190"
                :fill="`url(#${uid(`rays-${c.name}`)})`"
              />
            </mask>
            <filter :id="uid(`soft-${c.name}`)" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="1.6 2.4" />
            </filter>
          </defs>
          <g :filter="`url(#${uid(`soft-${c.name}`)})`">
            <path
              :d="c.d"
              :fill="`url(#${uid(`fill-${c.name}`)})`"
              :mask="`url(#${uid(`mask-${c.name}`)})`"
            />
          </g>
        </svg>
      </div>

      <div class="horizon" />
    </div>
    <slot />
  </div>
</template>

<style scoped>
.ambient {
  position: relative;
  overflow: hidden;
  isolation: isolate;
  contain: paint;
  background: linear-gradient(
    to bottom,
    var(--sunken),
    color-mix(in oklab, var(--c-teal) 6%, var(--sunken))
  );
}
.layers {
  position: absolute;
  inset: 0;
  z-index: -1;
}

.star {
  position: absolute;
  border-radius: 9999px;
  background: var(--subtle);
  opacity: var(--o);
}
.twinkle {
  animation: twinkle 6s ease-in-out infinite;
}

.curtain {
  position: absolute;
  inset: -10% -25% 20%;
  transform-origin: 50% 100%;
  will-change: transform, opacity;
}
.curtain svg {
  display: block;
  width: 100%;
  height: 100%;
  overflow: visible;
}
.a {
  animation:
    sway-a 26s ease-in-out infinite alternate,
    breathe 9s ease-in-out infinite;
}
.b {
  opacity: 0.8;
  animation:
    sway-b 34s ease-in-out infinite alternate,
    breathe 12s ease-in-out -4s infinite;
}
.c {
  opacity: 0.6;
  animation:
    sway-c 41s ease-in-out infinite alternate,
    breathe 15s ease-in-out -7s infinite;
}

.stop-teal {
  stop-color: var(--c-teal);
}
.stop-green {
  stop-color: var(--c-green);
}
.stop-cyan {
  stop-color: var(--c-cyan);
}
.stop-blue {
  stop-color: var(--c-blue);
}
.stop-purple {
  stop-color: var(--c-purple);
}
.stop-pink {
  stop-color: var(--c-pink);
}
.ray {
  fill: var(--on-brand);
}

/* A little of the light reflected low in the sky. Static. */
.horizon {
  position: absolute;
  inset: auto -20% -30% -20%;
  height: 60%;
  background: radial-gradient(
    ellipse at 50% 100%,
    color-mix(in oklab, var(--c-teal) 14%, transparent),
    transparent 65%
  );
}

/* Curtains fold and drift: a sway with a little skew and stretch. */
@keyframes sway-a {
  0% {
    transform: translateX(-6%) skewX(-6deg) scaleY(1);
  }
  50% {
    transform: translateX(2%) skewX(3deg) scaleY(1.12);
  }
  100% {
    transform: translateX(7%) skewX(-2deg) scaleY(0.94);
  }
}
@keyframes sway-b {
  0% {
    transform: translateX(8%) skewX(5deg) scaleY(0.95);
  }
  50% {
    transform: translateX(-3%) skewX(-4deg) scaleY(1.1);
  }
  100% {
    transform: translateX(-8%) skewX(2deg) scaleY(1);
  }
}
@keyframes sway-c {
  0% {
    transform: translateX(-4%) skewX(4deg) scaleY(1.05);
  }
  100% {
    transform: translateX(6%) skewX(-5deg) scaleY(0.92);
  }
}
@keyframes breathe {
  50% {
    opacity: 0.55;
  }
}
@keyframes twinkle {
  50% {
    opacity: calc(var(--o) * 0.2);
  }
}

@media (prefers-reduced-motion: reduce) {
  .curtain,
  .twinkle {
    animation: none;
  }
}
</style>
