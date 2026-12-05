import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config({ ignores: ['**/.next/**', '**/node_modules/**', '**/dist/**', 'apps/web/next-env.d.ts', 'supabase/functions/_shared/scheduler.generated.mjs'] }, js.configs.recommended, ...tseslint.configs.recommended);
