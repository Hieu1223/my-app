
export type OnLoadEventPayload = {
  url: string;
};


export interface DownloadResult {
  success?: boolean;
  error?: boolean;
  filePath?: string;
  message?: string;
  out?: string;
}

export type YtdlModuleEvents = {
  onChange: (params: { value: string }) => void;
};