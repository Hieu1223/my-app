import { NativeModule, requireNativeModule } from 'expo';
import { DownloadResult, YtdlModuleEvents } from './Ytdl.types';

declare class YtdlModule extends NativeModule<YtdlModuleEvents> {
  // Matches the Kotlin AsyncFunction("download_audio")
  download_audio(url: string): Promise<DownloadResult>;
}

export default requireNativeModule<YtdlModule>('Ytdl');