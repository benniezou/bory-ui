<template>
  <div>
    <template v-for="(item, index) in options" :key="item.value">
      <template v-if="isValueMatch(item.value)">
        <span
          v-if="(item.elTagType == 'default' || item.elTagType == '') && (item.elTagClass == '' || item.elTagClass == null)"
          :index="index"
          :class="item.elTagClass"
        >{{ item.label + " " }}</span>
        <el-tag
          v-else
          :disable-transitions="true"
          :index="index"
          :type="item.elTagType"
          :class="item.elTagClass"
        >{{ item.label + " " }}</el-tag>
      </template>
    </template>
    <template v-if="unmatch && showValue">
      {{ unmatchArray | handleArray }}
    </template>
  </div>
</template>

<script setup lang="ts">
// @ts-nocheck
interface DictOption {
  label: string
  value: string | number
  elTagType?: string
  elTagClass?: string
}

interface Props {
  options?: DictOption[] | null
  value?: number | string | (number | string)[]
  showValue?: boolean
  separator?: string
}

const props = withDefaults(defineProps<Props>(), {
  options: null,
  showValue: true,
  separator: ","
})

const values = computed(() => {
  if (props.value === null || typeof props.value === 'undefined' || props.value === '') return []
  if (typeof props.value === 'number' || typeof props.value === 'boolean') return [props.value]
  return Array.isArray(props.value) ? props.value.map(item => '' + item) : String(props.value).split(props.separator)
})

// 记录未匹配的项
const unmatchArray = computed<(string | number)[]>(() => {
  // 没有value不处理
  if (props.value === null || typeof props.value === 'undefined' || props.value === '' || !Array.isArray(props.options) || props.options.length === 0) return []
  return values.value.filter(item => !props.options?.some(v => v.value == item))
})

const unmatch = computed(() => unmatchArray.value.length > 0)

function handleArray(array: (string | number)[]): string {
  if (array.length === 0) return ""
  return array.reduce((pre, cur) => {
    return pre + " " + cur
  }, "")
}

function isValueMatch(itemValue: string | number): boolean {
  return values.value.some(val => val == itemValue)
}
</script>

<style scoped>
.el-tag + .el-tag {
  margin-left: 10px;
}
</style>
