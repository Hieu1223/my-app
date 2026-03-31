// Reexport the native module. On web, it will be resolved to YtdlModule.web.ts
// and on native platforms to YtdlModule.ts
export * from './src/Ytdl.types';
export { default } from './src/YtdlModule';

