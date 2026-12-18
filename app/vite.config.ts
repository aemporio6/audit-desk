import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
// built into ../next so GitHub Pages and Hostinger serve it at /next/ beside the classic tool
export default defineConfig({ plugins: [react()], base: './', define: { __BUILD__: JSON.stringify(Date.now().toString(36)) }, build: { outDir: '../next', emptyOutDir: true, chunkSizeWarningLimit: 900, rollupOptions: { output: { manualChunks: { react: ['react', 'react-dom', 'react-router-dom'], antd: ['antd'], icons: ['@ant-design/icons'], refine: ['@refinedev/core', '@refinedev/react-router-v6'] } } } } });
