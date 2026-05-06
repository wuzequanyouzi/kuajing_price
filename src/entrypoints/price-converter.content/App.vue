<script setup lang="ts">
import { ref, onMounted } from 'vue';
import type { PriceSettings } from '../../utils/storage';
import { priceSettings, DEFAULT_PRICE_SETTINGS } from '../../utils/storage';
import { getExchangeRate } from '../../utils/exchangeRate';
import SettingsPanel from './SettingsPanel.vue';

const drawerVisible = ref(false);
const settings = ref<PriceSettings>({ ...DEFAULT_PRICE_SETTINGS });
const containerRef = ref<HTMLElement | null>(null);

onMounted(async () => {
  // Load saved settings from storage
  const saved = await priceSettings.getValue();
  if (saved) {
    settings.value = { ...saved };
  }
  // Pre-fetch exchange rate in background
  getExchangeRate().catch(() => {});
});

async function handleDrawerClose() {
  // Persist settings when closing
  await priceSettings.setValue(settings.value);
  drawerVisible.value = false;
}
</script>

<template>
  <div ref="containerRef" class="kp-extension-root">
    <el-button
      v-if="!drawerVisible"
      class="kp-floating-btn"
      type="primary"
      circle
      size="large"
      @click="drawerVisible = true"
    >
      ¥
    </el-button>

    <el-drawer
      v-model="drawerVisible"
      :append-to-body="false"
      :append-to="containerRef"
      title="跨境价格设置"
      direction="rtl"
      size="400px"
    >
      <SettingsPanel v-model="settings" :on-close="handleDrawerClose" />
    </el-drawer>
  </div>
</template>
