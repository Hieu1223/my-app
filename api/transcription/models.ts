export interface TokenTimestamp {
  start: number | null;
  end: number | null;
  token: string;
}

export interface TranscriptSegment {
  text: string;
  words: TokenTimestamp[];
}

export interface TranscriptResult {
  segments: TranscriptSegment[];
}

export interface TranscriptInfoResponse {
  id: string;
  original_source: string;
  thumnail_url: string;
  resource_url: string;
  resource_id: string | null;
  status: number;
}

export interface TranscriptRequestResponse {
  transcript_id: string;
  success: boolean;
}

export interface TranscriptStatusResponse {
  done: boolean;
  msg: string;
}

// Local storage models
export interface TranscriptHistory {
  transcriptId: string;
  youtubeUrl: string;
  youtubeVideoId: string;
  title: string;
  thumbnailUrl: string;
  createdAt: number;
  status: 'processing' | 'completed' | 'failed';
  data?: TranscriptResult | null;
}

export interface LoopSelection {
  startWordIndex: number;
  endWordIndex: number;
}
