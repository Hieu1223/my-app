import {
  documentDirectory,
  readAsStringAsync,
  writeAsStringAsync,
  deleteAsync,
  makeDirectoryAsync,
  getInfoAsync,
} from 'expo-file-system/legacy';
import { TranscriptHistory } from '@/api/transcription/models';

const TRANSCRIPTS_DIR = `${documentDirectory}transcripts/`;
const TRANSCRIPTS_FILE = `${TRANSCRIPTS_DIR}history.json`;

// Initialize the transcripts directory
async function ensureTranscriptsDirExists(): Promise<void> {
  try {
    const dirInfo = await getInfoAsync(TRANSCRIPTS_DIR);
    if (!dirInfo.exists) {
      await makeDirectoryAsync(TRANSCRIPTS_DIR, { intermediates: true });
    }
  } catch (error) {
    console.error('Error creating transcripts directory:', error);
  }
}

export const storageService = {
  // Save transcript to history
  async saveTranscript(transcript: TranscriptHistory): Promise<void> {
    try {
      await ensureTranscriptsDirExists();
      const transcripts = await this.getAllTranscripts();
      const index = transcripts.findIndex((t) => t.transcriptId === transcript.transcriptId);

      if (index !== -1) {
        transcripts[index] = transcript;
      } else {
        transcripts.unshift(transcript);
      }

      await writeAsStringAsync(TRANSCRIPTS_FILE, JSON.stringify(transcripts, null, 2));
    } catch (error) {
      console.error('Error saving transcript:', error);
      throw error;
    }
  },

  // Get all transcripts from history
  async getAllTranscripts(): Promise<TranscriptHistory[]> {
    try {
      await ensureTranscriptsDirExists();
      const fileInfo = await getInfoAsync(TRANSCRIPTS_FILE);

      if (!fileInfo.exists) {
        return [];
      }

      const data = await readAsStringAsync(TRANSCRIPTS_FILE);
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
      await writeAsStringAsync(TRANSCRIPTS_FILE, JSON.stringify(filtered, null, 2));
    } catch (error) {
      console.error('Error deleting transcript:', error);
      throw error;
    }
  },

  // Clear all transcripts
  async clearAllTranscripts(): Promise<void> {
    try {
      const fileInfo = await getInfoAsync(TRANSCRIPTS_FILE);
      if (fileInfo.exists) {
        await deleteAsync(TRANSCRIPTS_FILE);
      }
    } catch (error) {
      console.error('Error clearing transcripts:', error);
      throw error;
    }
  },
};
