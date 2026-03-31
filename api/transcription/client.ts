import axios, { AxiosInstance } from 'axios';
import { TranscriptInfoResponse, TranscriptRequestResponse, TranscriptResult, TranscriptStatusResponse } from './models';


export class ApiClient {
  private axiosInstance: AxiosInstance;

  constructor(baseURL: string, token?: string) {
    this.axiosInstance = axios.create({
      baseURL,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });
  }

  // --- Auth ---
  async login(username: string, password: string) {
    const params = new URLSearchParams();
    params.append('username', username);
    params.append('password', password);
    
    const { data } = await this.axiosInstance.post('/token', params, {
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
    });
    return data;
  }

  // --- Transcription Actions ---
  async listPublicTranscripts(page = 1, pageSize = 20): Promise<TranscriptInfoResponse[]> {
    const { data } = await this.axiosInstance.get('/transcription/transcribe', {
      params: { page, page_size: pageSize }
    });
    return data;
  }

  async getTranscriptData(id: string): Promise<TranscriptResult | null> {
    const { data } = await this.axiosInstance.get(`/transcription/transcribe/${id}/data`);
    return data;
  }

  /**
   * Uploads audio from a specific site (like YouTube)
   */
  async transcribeFromSite(payload: {
    name: string;
    audio: File | Blob;
    resource_url: string;
    thumbnail_url: string;
    resource_id: string;
    original_source: string;
  }): Promise<TranscriptRequestResponse> {
    const formData = new FormData();
    Object.entries(payload).forEach(([key, value]) => formData.append(key, value));

    const { data } = await this.axiosInstance.post('/transcription/transcribe/site', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
    return data;
  }

  async checkBatchStatus(ids: string[]): Promise<Record<string, TranscriptStatusResponse | null>> {
    const { data } = await this.axiosInstance.post('/transcription/transcribe/status', ids);
    return data;
  }
}