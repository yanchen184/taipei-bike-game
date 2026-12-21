/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      screens: {
        // 直立的高手機（390×844 等）：比賽 HUD 照目標稿的尺寸排
        tall: { raw: '(max-width: 639px) and (min-height: 800px)' },
        // 橫放的手機（844×390 等）：比賽 HUD 縮小小地圖、收起操作提示
        short: { raw: '(min-width: 640px) and (max-height: 500px)' },
      },
    },
  },
  plugins: [],
}
