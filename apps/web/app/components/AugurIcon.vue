<script setup lang="ts">
import {
  ArrowRight,
  BookOpen,
  ChartColumn,
  Check,
  ChevronDown,
  CircleHelp,
  Clock,
  Compass,
  Flame,
  Heart,
  Layers,
  Leaf,
  Lock,
  Menu,
  MessageCircle,
  Moon,
  Mountain,
  Orbit,
  PenLine,
  Scale,
  Search,
  ShieldCheck,
  Sparkles,
  Sprout,
  Sun,
  User,
  X,
  type LucideIcon,
} from 'lucide-vue-next'

export type AugurIconName =
  | 'sun' | 'moon' | 'compass' | 'chat' | 'book' | 'shield' | 'spark' | 'arrow'
  | 'check' | 'clock' | 'lock' | 'layers' | 'chart' | 'mountain' | 'leaf'
  | 'flame' | 'orbit' | 'scale' | 'heart' | 'pen' | 'search' | 'user' | 'seed'
  | 'chevron' | 'menu' | 'close'

const ICONS: Record<AugurIconName, LucideIcon> = {
  sun: Sun,
  moon: Moon,
  compass: Compass,
  chat: MessageCircle,
  book: BookOpen,
  shield: ShieldCheck,
  spark: Sparkles,
  arrow: ArrowRight,
  check: Check,
  clock: Clock,
  lock: Lock,
  layers: Layers,
  chart: ChartColumn,
  mountain: Mountain,
  leaf: Leaf,
  flame: Flame,
  orbit: Orbit,
  scale: Scale,
  heart: Heart,
  pen: PenLine,
  search: Search,
  user: User,
  seed: Sprout,
  chevron: ChevronDown,
  menu: Menu,
  close: X,
}

const props = withDefaults(defineProps<{ name?: AugurIconName }>(), { name: 'spark' })
const icon = computed(() => ICONS[props.name] ?? CircleHelp)
</script>

<template>
  <component :is="icon" class="tj-icon" :stroke-width="1.6" aria-hidden="true" focusable="false" />
</template>

<style scoped>
.tj-icon {
  display: inline-block;
  width: 1em;
  height: 1em;
  flex: none;
  vertical-align: -0.14em;
}
</style>