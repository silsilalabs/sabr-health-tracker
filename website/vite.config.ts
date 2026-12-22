import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { silsilaLocales } from '@silsilalabs/ui/vite-plugin';

export default defineConfig({
  plugins: [silsilaLocales(), react()],
});
