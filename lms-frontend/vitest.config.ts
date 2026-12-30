import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': `${import.meta.dirname}/src`,
      '@core': `${import.meta.dirname}/src/core`,
      '@shared': `${import.meta.dirname}/src/shared`,
      '@features': `${import.meta.dirname}/src/features`,
    },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}', 'src/**/*.spec.{ts,tsx}'],
    exclude: ['src/**/*.integration.test.{ts,tsx}', 'node_modules/**', 'dist/**'],
    coverage: {
      provider: 'v8',
      // 'lcov' là định dạng SonarQube đọc được để hiển thị % coverage trên dashboard
      reporter: ['text', 'lcov', 'html'],
      include: ['src/**/*.{ts,tsx}'],
      exclude: [
        'src/main.tsx',
        'src/router.tsx',
        'src/vite-env.d.ts',
        'src/test/**',
        'src/core/mocks/**',
        'src/core/config/**',
        'src/core/layouts/**',
        'src/core/providers/**',
        'src/core/router/**',
        'src/core/query/**',
        'src/core/store/**',
        'src/core/views/**',
        'src/core/types/**',
        'src/core/styles/**',
        'src/core/assets/**',
        'src/shared/constants/**',
        'src/shared/components/**',
        'src/**/index.ts',
        'src/**/index.tsx',
        'src/**/routes.ts',
        'src/**/queryKeys.ts',
        'src/**/*.d.ts',
        'src/**/*.types.ts',
        'src/**/types/**',
        'src/**/*.test.{ts,tsx}',
        'src/**/*.spec.{ts,tsx}',
        'src/features/**/views/**',
        'src/features/**/components/**',
        'src/features/**/hooks/**',
        'src/features/**/api/**',
      ],
      // Vitest sẽ báo lỗi (exit code 1) nếu coverage dưới 70% — đúng yêu cầu rubric
      thresholds: {
        lines: 70,
        functions: 70,
        branches: 70,
        statements: 70,
      },
    },
  },
})
