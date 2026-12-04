<script setup lang="ts">
withDefaults(
  defineProps<{
    title: string
    /** 内容区列数，默认 2（制造业表单标准） */
    cols?: 1 | 2 | 3
  }>(),
  { cols: 2 }
)
</script>

<template>
  <section class="erp-section">
    <div class="erp-section__head">
      <i />
      <h4>{{ title }}</h4>
      <div class="extra"><slot name="extra" /></div>
    </div>

    <div class="erp-form-grid" :class="`cols-${cols}`">
      <slot />
    </div>
  </section>
</template>

<style scoped lang="scss">
@use '@/assets/styles/tokens.scss' as t;

.erp-section {
  padding: 16px 0 4px;
}

.erp-section__head {
  display: flex;
  align-items: center;
  gap: 9px;
  margin-bottom: 14px;

  i {
    display: block;
    width: 2px;
    height: 12px;
    background: t.$accent-600;
  }

  h4 {
    font-size: calc(var(--erp-font-sm) + .5px);
    font-weight: 600;
    letter-spacing: .4px;
    color: t.$text-1;
    white-space: nowrap;
  }

  .extra { margin-left: auto; display: flex; gap: 8px; }

  &::after {
    content: '';
    flex: 1;
    height: 1px;
    background: t.$surface-3;
    order: 1;
  }

  .extra { order: 2; }
}

.erp-form-grid {
  display: grid;
  gap: 14px 20px;

  &.cols-1 { grid-template-columns: 1fr; }
  &.cols-2 { grid-template-columns: 1fr 1fr; }
  &.cols-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }

  @media (max-width: 900px) {
    grid-template-columns: 1fr;
  }
}
</style>
