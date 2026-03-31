import axios from 'axios';

const BASE_URL = 'https://japlearningbackend.onrender.com';

export const transcriptionService = {
  // Simple fetch
  async fetchFeed(page: number) {
    const { data } = await axios.get(`${BASE_URL}/transcription/transcribe`, {
      params: { page, page_size: 10 }
    });
    return data;
  },

  // The polling logic
  async pollForCompletion(transcriptId: string, onUpdate?: (msg: string) => void) {
    return new Promise((resolve, reject) => {
      const interval = setInterval(async () => {
        try {
          const { data } = await axios.post(`${BASE_URL}/transcription/transcribe/status`, [transcriptId]);
          const status = data[transcriptId];

          if (status?.done) {
            clearInterval(interval);
            // Fetch final data
            const final = await axios.get(`${BASE_URL}/transcription/transcribe/${transcriptId}/data`);
            resolve(final.data);
          } else if (status) {
            onUpdate?.(status.msg);
          }
        } catch (err) {
          clearInterval(interval);
          reject(err);
        }
      }, 3000);
    });
  }
};