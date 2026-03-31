import { ApiClient } from '@/api/transcription/client';
import { TranscriptResult, TranscriptStatusResponse } from '@/api/transcription/models';
import { readAsStringAsync } from 'expo-file-system/legacy';

const BASE_URL = 'https://japlearningbackend.onrender.com';
const apiClient = new ApiClient(BASE_URL);

export const transcriptionApiService = {
  /**
   * Upload audio file to transcription API
   */
  async uploadForTranscription(payload: {
    name: string;
    audioFilePath: string;
    youtubeUrl: string;
    thumbnailUrl: string;
    videoId: string;
  }): Promise<string> {
    try {
      // Read audio file as base64
      const audioBase64 = await readAsStringAsync(payload.audioFilePath, {
        encoding: 'base64',
      });

      // Create blob from base64
      const audioBlob = new Blob(
        [Uint8Array.from(atob(audioBase64), (c) => c.charCodeAt(0))],
        { type: 'audio/mpeg' }
      );

      const uploadPayload = {
        name: payload.name,
        audio: audioBlob as any,
        resource_url: payload.youtubeUrl,
        thumbnail_url: payload.thumbnailUrl,
        resource_id: payload.videoId,
        original_source: 'youtube',
      };

      const response = await apiClient.transcribeFromSite(uploadPayload);

      if (!response.success) {
        throw new Error('Failed to upload audio for transcription');
      }

      return response.transcript_id;
    } catch (error) {
      console.error('Error uploading for transcription:', error);
      throw error;
    }
  },

  /**
   * Check status of transcription
   */
  async checkStatus(transcriptId: string): Promise<TranscriptStatusResponse | null> {
    try {
      const statuses = await apiClient.checkBatchStatus([transcriptId]);
      return statuses[transcriptId] || null;
    } catch (error) {
      console.error('Error checking status:', error);
      throw error;
    }
  },

  /**
   * Poll for transcription completion
   * Returns transcript data when ready
   */
  async pollForCompletion(
    transcriptId: string,
    onUpdate?: (msg: string) => void,
    intervalMs: number = 3000
  ): Promise<TranscriptResult> {
    return new Promise((resolve, reject) => {
      const interval = setInterval(async () => {
        try {
          const status = await this.checkStatus(transcriptId);

          if (status?.done) {
            clearInterval(interval);
            // Fetch final data
            const data = await apiClient.getTranscriptData(transcriptId);
            if (data) {
              resolve(data);
            } else {
              reject(new Error('Failed to fetch transcript data'));
            }
          } else if (status) {
            onUpdate?.(status.msg);
          }
        } catch (err) {
          clearInterval(interval);
          reject(err);
        }
      }, intervalMs);
    });
  },

  /**
   * Get transcript data directly
   */
  async getTranscriptData(transcriptId: string): Promise<TranscriptResult | null> {
    try {
      return await apiClient.getTranscriptData(transcriptId);
    } catch (error) {
      console.error('Error fetching transcript data:', error);
      throw error;
    }
  },
};
