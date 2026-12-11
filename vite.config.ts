import {defineConfig} from 'vite';

const receiptProxy = {
  '/api/receipt-recognition': {
    target: 'http://127.0.0.1:4194',
    rewrite: () => '/api/recognize',
    proxyTimeout: 110_000,
  },
};

export default defineConfig({
  server: {proxy: receiptProxy},
  preview: {proxy: receiptProxy},
});
