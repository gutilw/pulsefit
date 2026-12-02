import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config';

// Gera os ícones do app (vários tamanhos, inclusive o "maskable" do Android) a partir de public/icone.svg
export default defineConfig({
  preset: {
    ...minimal2023Preset,
    maskable: { ...minimal2023Preset.maskable, resizeOptions: { background: '#09090b' } },
    apple: { ...minimal2023Preset.apple, resizeOptions: { background: '#09090b' } },
  },
  images: ['public/icone.svg'],
});
