<script setup lang="ts">
import { computed } from 'vue';
import type { PriceSettings } from '../../utils/storage';
import { DEFAULT_PRICE_SETTINGS } from '../../utils/storage';

const props = defineProps<{
  modelValue: PriceSettings;
  onClose: () => void;
}>();

const emit = defineEmits<{
  'update:modelValue': [value: PriceSettings];
}>();

const settings = computed({
  get: () => props.modelValue,
  set: (val: PriceSettings) => emit('update:modelValue', val),
});

// Display returnRate / profitRate as percentages in the UI
// Storage stores ratios (0.1 = 10%), UI shows percentages (10)
const returnRatePercent = computed({
  get: () => Math.round(settings.value.returnRate * 100),
  set: (val: number) => {
    settings.value = { ...settings.value, returnRate: val / 100 };
  },
});

const profitRatePercent = computed({
  get: () => Math.round(settings.value.profitRate * 100),
  set: (val: number) => {
    settings.value = { ...settings.value, profitRate: val / 100 };
  },
});

function handleFieldUpdate<K extends keyof PriceSettings>(key: K, value: number) {
  settings.value = { ...settings.value, [key]: value };
}

function resetDefaults() {
  settings.value = { ...DEFAULT_PRICE_SETTINGS };
}
</script>

<template>
  <div class="kp-settings-panel">
    <el-form label-position="top" size="default">
      <el-form-item label="商品重量 (kg)">
        <el-input-number
          :model-value="settings.weight"
          :min="0.01"
          :step="0.1"
          :precision="2"
          controls-position="right"
          @update:model-value="(v: number | undefined) => handleFieldUpdate('weight', v ?? 1)"
        />
      </el-form-item>

      <el-form-item label="头程运费 (RMB)">
        <el-input-number
          :model-value="settings.firstMileFreight"
          :min="0"
          :step="0.5"
          :precision="1"
          controls-position="right"
          @update:model-value="(v: number | undefined) => handleFieldUpdate('firstMileFreight', v ?? 9)"
        />
      </el-form-item>

      <el-form-item label="尾程运费 (RMB)">
        <el-input-number
          :model-value="settings.lastMileCost"
          :min="0"
          :step="1"
          :precision="0"
          controls-position="right"
          @update:model-value="(v: number | undefined) => handleFieldUpdate('lastMileCost', v ?? 70)"
        />
      </el-form-item>

      <el-form-item label="卸货费 (RMB)">
        <el-input-number
          :model-value="settings.unloadingFee"
          :min="0"
          :step="0.01"
          :precision="2"
          controls-position="right"
          @update:model-value="(v: number | undefined) => handleFieldUpdate('unloadingFee', v ?? 0.58)"
        />
      </el-form-item>

      <el-form-item label="退货比例 (%)">
        <el-input-number
          v-model="returnRatePercent"
          :min="0"
          :max="99"
          :step="1"
          :precision="0"
          controls-position="right"
        />
      </el-form-item>

      <el-form-item label="利润比例 (%)">
        <el-input-number
          v-model="profitRatePercent"
          :min="0"
          :max="99"
          :step="1"
          :precision="0"
          controls-position="right"
        />
      </el-form-item>

      <el-form-item label="备用汇率 (RMB/USD)">
        <el-input-number
          :model-value="settings.backupExchangeRate"
          :min="1"
          :step="0.01"
          :precision="2"
          controls-position="right"
          @update:model-value="(v: number | undefined) => handleFieldUpdate('backupExchangeRate', v ?? 7.2)"
        />
      </el-form-item>
    </el-form>

    <div class="kp-settings-panel__footer">
      <el-button @click="resetDefaults">重置默认</el-button>
      <el-button type="primary" @click="onClose">关闭</el-button>
    </div>
  </div>
</template>
