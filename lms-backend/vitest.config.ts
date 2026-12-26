import { defineConfig } from 'vitest/config';
import tsconfigPaths from 'vite-tsconfig-paths';

export default defineConfig({
  // Resolves the path aliases declared in tsconfig.json, including the ones
  // added by `nest g library`.
  plugins: [tsconfigPaths()],
  test: {
    globals: true,
    root: './',
    include: ['**/*.spec.ts'],
    exclude: ['test/integration/**', 'node_modules/**', 'dist/**'],
    coverage: {
      provider: 'v8',
      // 'lcov' là định dạng SonarQube đọc được để hiển thị % coverage trên dashboard
      reporter: ['text', 'lcov', 'html'],
      include: ['src/**/*.ts'],
      exclude: [
        'src/main.ts',
        'src/config/**',
        'src/**/index.ts',
        // Các file không chứa logic nghiệp vụ / lớp điều phối & adapter mỏng
        'src/**/*.module.ts',
        'src/**/*.dto.ts',
        'src/**/*.entity.ts',
        'src/**/*.enum.ts',
        'src/**/*.type.ts',
        'src/**/*.types.ts',
        'src/**/*.constant.ts',
        'src/**/*.schema.ts',
        'src/**/*.config.ts',
        'src/**/*.decorator.ts',
        'src/**/*.controller.ts',
        'src/**/*.repository.ts',
        'src/**/*.facade.ts',
        'src/**/*.d.ts',
        'src/**/*.spec.ts',
        'src/**/migrations/**',
        'src/**/gemini-samples.ts',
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
});
