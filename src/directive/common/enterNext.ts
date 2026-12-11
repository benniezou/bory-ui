import type { ObjectDirective, DirectiveBinding } from 'vue';

export interface EnterNextOptions {
  ignoreSelector?: string;
  onLastEnter?: (el: HTMLElement, currentTarget: HTMLElement) => void;
  selectOnFocus?: boolean;
}

type EnterNextBindingValue = EnterNextOptions | (() => void) | undefined;

const FOCUSABLE_SELECTOR = [
  'input:not([disabled]):not([type="hidden"])',
  'textarea:not([disabled])',
  'select:not([disabled])',
  '[tabindex]:not([tabindex="-1"]):not([disabled])'
].join(', ');

function isUsableFocusable(el: HTMLElement, ignoreSelector?: string): boolean {
  if (el.hasAttribute('disabled') || el.getAttribute('aria-disabled') === 'true') return false;
  const inputWrapper = el.closest('.el-input, .el-select, .el-date-editor, .el-input-number');
  if (inputWrapper?.classList.contains('is-disabled') || inputWrapper?.classList.contains('is-readonly')) return false;
  if (el instanceof HTMLInputElement && (el.readOnly || el.type === 'checkbox' || el.type === 'radio')) return false;
  if (ignoreSelector && el.matches(ignoreSelector)) return false;
  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden') return false;
  if (el.offsetParent === null && style.position !== 'fixed') return false;
  return true;
}

function getFocusableControls(container: HTMLElement, ignoreSelector?: string): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter((item) =>
    isUsableFocusable(item, ignoreSelector)
  );
}

function hasActivePopupOverlay(): boolean {
  return Array.from(
    document.querySelectorAll<HTMLElement>('.el-select-dropdown, .el-picker-panel, .el-cascader__dropdown')
  ).some((p) => {
    const st = window.getComputedStyle(p);
    return st.display !== 'none' && st.visibility !== 'hidden' && p.offsetParent !== null;
  });
}

function focusControl(target: HTMLElement, selectOnFocus: boolean): void {
  target.focus();
  if (selectOnFocus && target instanceof HTMLInputElement && target.type === 'text') {
    requestAnimationFrame(() => target.select());
  }
}

function parseBinding(binding: DirectiveBinding<EnterNextBindingValue>): EnterNextOptions {
  if (typeof binding.value === 'function') return { onLastEnter: binding.value, selectOnFocus: true };
  return { selectOnFocus: true, ...(binding.value ?? {}) };
}

const handlerMap = new WeakMap<HTMLElement, (e: KeyboardEvent) => void>();

export const vEnterNext: ObjectDirective<HTMLElement, EnterNextBindingValue> = {
  mounted(el: HTMLElement, binding: DirectiveBinding<EnterNextBindingValue>) {
    const onKeydown = (event: KeyboardEvent) => {
      if (event.key !== 'Enter' || event.isComposing) return;
      const opts = parseBinding(binding);
      const target = event.target as HTMLElement | null;
      if (!target || !el.contains(target)) return;
      if (target.tagName === 'TEXTAREA' && !event.ctrlKey && !event.metaKey) return;
      if (hasActivePopupOverlay()) return;

      const controls = getFocusableControls(el, opts.ignoreSelector);
      if (controls.length === 0) return;

      const currentIndex = controls.findIndex((item) => item === target || item.contains(target));
      if (currentIndex === -1) return;

      if (event.shiftKey) {
        if (currentIndex > 0) {
          event.preventDefault();
          focusControl(controls[currentIndex - 1], Boolean(opts.selectOnFocus));
        }
        return;
      }

      if (currentIndex < controls.length - 1) {
        event.preventDefault();
        focusControl(controls[currentIndex + 1], Boolean(opts.selectOnFocus));
        return;
      }

      if (opts.onLastEnter) {
        event.preventDefault();
        opts.onLastEnter(el, target);
      }
    };

    handlerMap.set(el, onKeydown);
    el.addEventListener('keydown', onKeydown, true);
  },

  unmounted(el: HTMLElement) {
    const fn = handlerMap.get(el);
    if (fn) {
      el.removeEventListener('keydown', fn, true);
      handlerMap.delete(el);
    }
  }
};

export default vEnterNext;
