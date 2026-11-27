// Positioning and dismissal of a panel anchored to a trigger element.
import { nextTick, onBeforeUnmount, ref, watch, type Ref } from 'vue';

interface Placement {
  align?: 'start' | 'end';
  width?: number | 'trigger';
}

export function useAnchoredPanel(
  trigger: Ref<HTMLElement | undefined>,
  panel: Ref<HTMLElement | undefined>,
  placement: () => Placement,
  hooks: { opened: () => void; closed: () => void },
) {
  const open = ref(false);
  const position = ref({ top: 0, left: 0, minWidth: 0, maxHeight: 400 });

  function place() {
    const r = trigger.value?.getBoundingClientRect();
    if (!r) return;
    const { align, width } = placement();
    const w = panel.value?.offsetWidth ?? 0,
      h = panel.value?.offsetHeight ?? 0;
    let left = align === 'end' ? r.right - w : r.left;
    left = Math.max(8, Math.min(left, window.innerWidth - w - 8));
    const below = window.innerHeight - r.bottom - 12,
      above = r.top - 12;
    const up = h > below && above > below;
    position.value = {
      top: up ? Math.max(8, r.top - 4 - Math.min(h, above)) : r.bottom + 4,
      left,
      minWidth: width === 'trigger' ? r.width : (width ?? 0),
      maxHeight: Math.max(160, up ? above : below),
    };
  }
  async function show() {
    open.value = true;
    hooks.opened();
    await nextTick();
    place();
    await nextTick();
    place();
  }
  function close() {
    if (open.value) {
      open.value = false;
      hooks.closed();
    }
  }
  const toggle = () => {
    open.value ? close() : show();
  };

  function outside(e: Event) {
    const t = e.target as Node;
    if (!trigger.value?.contains(t) && !panel.value?.contains(t)) close();
  }
  const escape = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && open.value) {
      e.stopPropagation();
      close();
    }
  };
  function stop() {
    document.removeEventListener('mousedown', outside, true);
    document.removeEventListener('keydown', escape, true);
    window.removeEventListener('resize', place);
    window.removeEventListener('scroll', place, true);
  }
  watch(open, (v) => {
    if (!v) return stop();
    document.addEventListener('mousedown', outside, true);
    document.addEventListener('keydown', escape, true);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
  });
  onBeforeUnmount(stop);
  return { open, position, toggle, show, close };
}
