import YtdlModule from '@/modules/ytdl';
import {
  documentDirectory,
  cacheDirectory,
  getInfoAsync,
  readAsStringAsync,
  writeAsStringAsync,
  deleteAsync,
  makeDirectoryAsync,
} from 'expo-file-system/legacy';

export const audioDownloadService = {
  /**
   * Download audio from YouTube URL and save to file system
   * Returns the file URI
   */
  async downloadAudio(youtubeUrl: string): Promise<string> {
    try {
      // Use the cache directory as a safe location for audio files
      const baseDir = cacheDirectory || documentDirectory;
      if (!baseDir) {
        throw new Error('No file directory available');
      }

      const audioDir = `${baseDir}audio/`;

      // Try to create audio directory
      try {
        await makeDirectoryAsync(audioDir, { intermediates: true });
      } catch (err) {
        // Directory might already exist, continue
      }

      // Generate unique filename based on timestamp
      const timestamp = Date.now();
      const audioFilePath = `${audioDir}audio_${timestamp}.mp3`;

      // Call ytdl module to download audio
      const result = await YtdlModule.downloadAudio(youtubeUrl, audioFilePath);

      if (!result) {
        throw new Error('Failed to download audio from YouTube');
      }

      return audioFilePath;
    } catch (error) {
      console.error('Error downloading audio:', error);
      throw error;
    }
  },

  /**
   * Delete audio file
   */
  async deleteAudio(filePath: string): Promise<void> {
    try {
      await deleteAsync(filePath);
    } catch (error) {
      console.error('Error deleting audio file:', error);
      // Don't throw, just log - file might already be deleted
    }
  },

  /**
   * Get file info
   */
  async getFileInfo(filePath: string) {
    try {
      return await getInfoAsync(filePath);
    } catch (error) {
      console.error('Error getting file info:', error);
      throw error;
    }
  },
};
