import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Online, AWS Amplify gives us these two values. Both are public. On this computer we use the pretend clinic in tests/.
export default defineConfig({
  plugins: [react()],
  define: {
    __BACKEND_URL__: JSON.stringify(process.env.AMPLIFY_BACKEND_URL ?? 'http://localhost:5191'),
    __BACKEND_KEY__: JSON.stringify(process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY ?? 'local'),
  },
});
