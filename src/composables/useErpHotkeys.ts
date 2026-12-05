import { onActivated, onBeforeUnmount, onDeactivated, onMounted } from 'vue';

export interface ErpHotkeyBinding {
  alt?: boolean;
  ctrl?: boolean;
  shift?: boolean;
  meta?: boolean;
  key: string;
  description?: string;
  handler: (event: KeyboardEvent) => void | boolean | Promise<void | boolean>;
  enabled?: () => boolean;
}

export interface UseErpHotkeysOptions {
  onSave?: (event: KeyboardEvent) => void | Promise<void>;
  onNew?: (event: KeyboardEvent) => void | Promise<void>;
  canSave?: () => boolean;
  canNew?: () => boolean;
  extraBindings?: ErpHotkeyBinding[];
  allowInInput?: boolean;
}

function normalizeKey(key: string): string {
  return key.trim().toLowerCase();
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

export function useErpHotkeys(options: UseErpHotkeysOptions = {}) {
  const {
    onSave,
    onNew,
    canSave = () => true,
    canNew = () => true,
    extraBindings = [],
    allowInInput = true
  } = options;

  const builtInBindings: ErpHotkeyBinding[] = [];

  if (onSave) {
    builtInBindings.push({
      alt: true, ctrl: false, shift: false, meta: false,
      key: 's', description: '保存单据 (Alt+S)', enabled: canSave, handler: onSave
    });
  }

  if (onNew) {
    builtInBindings.push({
      alt: true, ctrl: false, shift: false, meta: false,
      key: 'n', description: '新增单据/明细行 (Alt+N)', enabled: canNew, handler: onNew
    });
  }

  const allBindings: ErpHotkeyBinding[] = [...builtInBindings, ...extraBindings];

  const handleKeyDown = async (event: KeyboardEvent) => {
    if (event.repeat) return;
    if (event.isComposing) return;
    if (!allowInInput && isEditableElement(event.target)) return;

    const pressedKey = normalizeKey(event.key);
    const codeLetter = event.code.startsWith('Key') ? normalizeKey(event.code.slice(3)) : '';

    for (const binding of allBindings) {
      const modMatched =
        event.altKey === Boolean(binding.alt) &&
        event.ctrlKey === Boolean(binding.ctrl) &&
        event.shiftKey === Boolean(binding.shift) &&
        event.metaKey === Boolean(binding.meta);

      if (!modMatched) continue;
      const targetKey = normalizeKey(binding.key);
      if (pressedKey !== targetKey && codeLetter !== targetKey) continue;
      if (binding.enabled && !binding.enabled()) continue;

      event.preventDefault();
      event.stopPropagation();
      await binding.handler(event);
      break;
    }
  };

  // keep-alive 缓存页不会 unmount：deactivated 摘监听，activated 重新挂载
  let listening = false;

  const attach = () => {
    if (listening) return;
    window.addEventListener('keydown', handleKeyDown, { capture: true });
    listening = true;
  };

  const detach = () => {
    if (!listening) return;
    window.removeEventListener('keydown', handleKeyDown, { capture: true });
    listening = false;
  };

  onMounted(attach);
  onActivated(attach);
  onDeactivated(detach);
  onBeforeUnmount(detach);

  return { bindings: allBindings };
}
