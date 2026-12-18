export type ColumnDataType = 'number' | 'text' | 'date' | 'boolean' | 'mixed' | 'empty';

export interface ColumnProfile {
  index: number;
  name: string;
  letter: string;
  type: ColumnDataType;
  nonEmptyCount: number;
  emptyCount: number;
  uniqueCount: number;
  sum?: number;
  avg?: number;
  min?: number;
  max?: number;
  sampleValues: string[];
}

export interface ParsedSheet {
  name: string;
  rowCount: number;
  colCount: number;
  headers: string[];
  rows: (string | number | boolean | null)[][];
  columns: ColumnProfile[];
  isTruncated?: boolean;
}

export interface ParsedWorkbook {
  id: string;
  fileName: string;
  fileSize: number;
  sheetNames: string[];
  sheets: ParsedSheet[];
  parsedAt: string;
}

export interface ExcelInsight {
  title: string;
  detail: string;
  severity: 'info' | 'positive' | 'warning';
}

export interface ExcelAnalysisResult {
  documentType: string;
  summary: string;
  keyInsights: ExcelInsight[];
  dataQualityNotes: string[];
  suggestedQuestions: string[];
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  sheetIndex?: number;
  isStreaming?: boolean;
  error?: string;
}

export type SlotFrequency = 'daily' | 'weekly' | 'monthly' | 'adhoc';

export interface ReportSlot {
  id: string;
  ownerId: string;
  title: string;
  description: string;
  frequency: SlotFrequency;
  expectedColumns: string[];
  aiInstruction?: string;
  createdAt: string;
  updatedAt: string;
  isCloudSynced: boolean;
}

export interface LibraryWorkbookMeta {
  id: string;
  ownerId: string;
  slotId?: string;
  reportDate?: string;
  submittedBy?: string;
  fileName: string;
  fileSize: number;
  sheetCount: number;
  totalRows: number;
  sheetNames: string[];
  documentType?: string;
  summary?: string;
  isPinned: boolean;
  createdAt: string;
  updatedAt: string;
  isCloudSynced: boolean;
}
