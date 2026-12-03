export type AppState =
  | 'WELCOME'
  | 'LOADING'
  | 'SUCCESS'
  | 'PRINT'
  | 'UPLOAD'
  | 'ERROR'
  | 'ADMIN';

export type GenerationMode = 'individual' | 'tv';

export type LayoutType = 'grid2x3' | 'grid2x4';

export type BoothMode = 'normal' | 'drop' | 'vibe';

export type BoothAccess = 'codes' | 'google' | 'open';

export interface BoothConsoleStatus {
  heartbeatAt?: number;
  printersReady?: number;
  printersTotal?: number;
  queueLength?: number;
  waitingReason?: string;
}

export interface BoothConfig {
  name?: string;
  eventId?: string;
  mode?: BoothMode;
  access?: BoothAccess;
  paused?: boolean;
  maxWaiting?: number;
  sheetsPerPerson?: number;
  printed?: number;
  theme?: string;
  themeEvery?: boolean;
  appletUrl?: string;
  console?: BoothConsoleStatus;
}

export type PrintJobStatus =
  | 'submitted'
  | 'claimed'
  | 'queued'
  | 'printing'
  | 'printed'
  | 'needs_attention'
  | 'rejected'
  | 'cancelled';

export interface PrintJob {
  id: string;
  uid: string;
  title: string;
  eventId: string;
  status: PrintJobStatus;
  bytes: number;
  position?: number;
  message?: string;
  code?: string;
  email?: string;
  createdAt?: number;
  updatedAt?: number;
}

export type StickerRowStatus =
  | 'idle'
  | 'uploading'
  | 'pending'
  | 'processing'
  | 'retrying'
  | 'refining'
  | 'completed'
  | 'error';

export interface StickerProgressRow {
  id: number;
  theme: string;
  status: StickerRowStatus;
  progressText: string;
  stickerUrl?: string;
  error?: string;
}

export interface SheetHistoryItem {
  id: string;
  sheetUrl: string;
  createdAt: number;
  title: string;
}

export interface UploadedSheetData {
  dataUrl: string;
  width: number;
  height: number;
  exactSize: boolean;
}

export type PrintSheetSource = 'generated' | 'upload' | null;

export interface SendSheetOptions {
  source?: 'generated' | 'upload';
  jobId?: string;
  fp?: string;
}
