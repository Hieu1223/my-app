import AsyncStorage from '@react-native-async-storage/async-storage';
import { TranscriptHistory } from '@/api/transcription/models';

const TRANSCRIPTS_KEY = 'transcripts_history';

export const storageService = {
  // Save transcript to history
  async saveTranscript(transcript: TranscriptHistory): Promise<void> {
    try {
      const transcripts = await this.getAllTranscripts();
      const index = transcripts.findIndex((t) => t.transcriptId === transcript.transcriptId);
      
      if (index !== -1) {
        transcripts[index] = transcript;
      } else {
        transcripts.unshift(transcript);
      }
      
      await AsyncStorage.setItem(TRANSCRIPTS_KEY, JSON.stringify(transcripts));
    } catch (error) {
      console.error('Error saving transcript:', error);
      throw error;
    }
  },

  // Get all transcripts from history
  async getAllTranscripts(): Promise<TranscriptHistory[]> {
    try {
      const data = await AsyncStorage.getItem(TRANSCRIPTS_KEY);
      return data ? JSON.parse(data) : [];
    } catch (error) {
      console.error('Error fetching transcripts:', error);
      return [];
    }
  },

  // Get a specific transcript by ID
  async getTranscript(transcriptId: string): Promise<TranscriptHistory | null> {
    try {
      const transcripts = await this.getAllTranscripts();
      return transcripts.find((t) => t.transcriptId === transcriptId) || null;
    } catch (error) {
      console.error('Error fetching transcript:', error);
      return null;
    }
  },

  // Delete a transcript from history
  async deleteTranscript(transcriptId: string): Promise<void> {
    try {
      const transcripts = await this.getAllTranscripts();
      const filtered = transcripts.filter((t) => t.transcriptId !== transcriptId);
      await AsyncStorage.setItem(TRANSCRIPTS_KEY, JSON.stringify(filtered));
    } catch (error) {
      console.error('Error deleting transcript:', error);
      throw error;
    }
  },

  // Clear all transcripts
  async clearAllTranscripts(): Promise<void> {
    try {
      await AsyncStorage.removeItem(TRANSCRIPTS_KEY);
    } catch (error) {
      console.error('Error clearing transcripts:', error);
      throw error;
    }
  },
};
