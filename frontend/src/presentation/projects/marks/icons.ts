import {
  Box,
  Compass,
  Flag,
  Globe,
  Heart,
  Layers,
  Rocket,
  Shield,
  Sparkles,
  Star,
  Target,
  Zap,
} from 'lucide-vue-next';
import type { Component } from 'vue';
import type { IconName } from '@/domain/projects/plan';

export const planIcons: Record<IconName, Component> = {
  box: Box,
  rocket: Rocket,
  target: Target,
  flag: Flag,
  zap: Zap,
  layers: Layers,
  compass: Compass,
  star: Star,
  heart: Heart,
  globe: Globe,
  shield: Shield,
  sparkles: Sparkles,
};
