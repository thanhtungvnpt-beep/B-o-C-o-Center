import 'dotenv/config';
import express, { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_ID = 'gemini-4-hydrogen';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY chưa được cấu hình trên máy chủ. Vui lòng thiết lập khóa API trong phần Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

interface SheetPayload {
  name: string;
  rowCount: number;
  colCount: number;
  headers: string[];
  columns: {
    name: string;
    letter: string;
    type: string;
    nonEmptyCount: number;
    emptyCount: number;
    uniqueCount: number;
    sum?: number;
    avg?: number;
    min?: number;
    max?: number;
  }[];
  sampleCsv: string;
  sampledRowsCount: number;
}

interface WorkbookPayload {
  fileName: string;
  fileSize: number;
  activeSheetName: string;
  allSheetsSummary: { name: string; rowCount: number; colCount: number; headers: string[] }[];
  activeSheet: SheetPayload;
}

interface SlotContextPayload {
  title: string;
  description?: string;
  expectedColumns?: string[];
  aiInstruction?: string;
}

function buildWorkbookPromptContext(wb: WorkbookPayload): string {
  const sheetList = wb.allSheetsSummary
    .map((s) => `- "${s.name}": ${s.rowCount} dòng, ${s.colCount} cột (Cột: ${s.headers.slice(0, 15).join(', ')}${s.headers.length > 15 ? ', ...' : ''})`)
    .join('\n');

  const colStats = wb.activeSheet.columns
    .map((c) => {
      const parts = [
        `[${c.letter}] "${c.name}"`,
        `kiểu=${c.type}`,
        `hợp_lệ=${c.nonEmptyCount}`,
        `trống=${c.emptyCount}`,
        `duy_nhất=${c.uniqueCount}`,
      ];
      if (typeof c.sum === 'number') {
        parts.push(`tổng=${c.sum}`, `tb=${c.avg}`, `min=${c.min}`, `max=${c.max}`);
      }
      return `- ${parts.join(' | ')}`;
    })
    .join('\n');

  return [
    `THÔNG TIN TỆP EXCEL: "${wb.fileName}" (${(wb.fileSize / 1024).toFixed(1)} KB)`,
    `DANH SÁCH TRANG TÍNH (${wb.allSheetsSummary.length}):\n${sheetList}`,
    `\nTRANG TÍNH ĐANG XEM: "${wb.activeSheet.name}" (${wb.activeSheet.rowCount} dòng dữ liệu, ${wb.activeSheet.colCount} cột)`,
    `\nTHỐNG KÊ CHÍNH XÁC TỪNG CỘT (đã tính trên toàn bộ ${wb.activeSheet.rowCount} dòng):\n${colStats}`,
    `\nDỮ LIỆU MẪU DẠNG CSV (${wb.activeSheet.sampledRowsCount} / ${wb.activeSheet.rowCount} dòng):\n${wb.activeSheet.sampleCsv}`,
  ].join('\n');
}

function isTransientError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return msg.includes('503') || msg.includes('UNAVAILABLE') || msg.includes('high demand');
}

async function withRetry<T>(fn: () => Promise<T>, maxAttempts = 3): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (!isTransientError(err) || attempt === maxAttempts - 1) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 700 * Math.pow(2, attempt)));
    }
  }
  throw lastErr;
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('GEMINI_API_KEY')) {
    return { status: 500, message: raw };
  }
  if (raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID') || raw.includes('403') || raw.includes('401')) {
    return {
      status: 403,
      message: 'Khóa API Gemini không hợp lệ hoặc bị từ chối quyền truy cập. Vui lòng kiểm tra trong Settings > Secrets.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message: 'Đã vượt giới hạn tần suất gọi API Gemini. Vui lòng đợi giây lát rồi thử lại.',
    };
  }
  if (isTransientError(err)) {
    return {
      status: 503,
      message: 'Dịch vụ AI đang quá tải tạm thời. Vui lòng bấm Đọc lại sau vài giây.',
    };
  }
  return {
    status: 500,
    message: `Lỗi khi AI xử lý tệp Excel: ${raw}`,
  };
}

const VAULT_STORAGE_DIR = path.resolve(__dirname, '.vault_storage');
const ALLOWED_VAULT_EXTENSIONS = new Set([
  '.pdf',
  '.xlsx',
  '.xls',
  '.csv',
  '.ods',
  '.doc',
  '.docx',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
]);

async function startServer() {
  if (!fs.existsSync(VAULT_STORAGE_DIR)) {
    fs.mkdirSync(VAULT_STORAGE_DIR, { recursive: true });
  }

  const app = express();
  app.use('/api/vault/upload', express.raw({ type: '*/*', limit: '25mb' }));
  app.use(express.json({ limit: '15mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.post('/api/vault/upload', (req: Request, res: Response) => {
    try {
      const rawName = typeof req.headers['x-file-name'] === 'string'
        ? decodeURIComponent(req.headers['x-file-name'])
        : 'report.bin';
      const safeOriginalName = path.basename(rawName).slice(0, 255) || 'report.bin';
      const ext = path.extname(safeOriginalName).toLowerCase();

      if (!ALLOWED_VAULT_EXTENSIONS.has(ext)) {
        res.status(400).json({
          error: `Định dạng tệp "${ext || 'không xác định'}" chưa được hỗ trợ. Hỗ trợ PDF, Excel, Word và hình ảnh.`,
        });
        return;
      }

      const bodyBuffer = Buffer.isBuffer(req.body) ? req.body : Buffer.from(req.body || '');
      if (bodyBuffer.length === 0) {
        res.status(400).json({ error: 'Tệp tải lên rỗng.' });
        return;
      }

      const mimeType =
        typeof req.headers['x-mime-type'] === 'string' && req.headers['x-mime-type']
          ? req.headers['x-mime-type'].slice(0, 150)
          : 'application/octet-stream';

      const fileId = `vf_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const storedFilePath = path.join(VAULT_STORAGE_DIR, `${fileId}${ext}`);
      const metaFilePath = path.join(VAULT_STORAGE_DIR, `${fileId}.meta.json`);

      fs.writeFileSync(storedFilePath, bodyBuffer);
      fs.writeFileSync(
        metaFilePath,
        JSON.stringify({
          fileId,
          fileName: safeOriginalName,
          ext,
          mimeType,
          fileSize: bodyBuffer.length,
          uploadedAt: new Date().toISOString(),
        })
      );

      res.json({
        fileId,
        fileName: safeOriginalName,
        fileSize: bodyBuffer.length,
        mimeType,
        fileUrl: `/api/vault/files/${fileId}`,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Không thể lưu tệp lên máy chủ.',
      });
    }
  });

  app.get('/api/vault/files/:fileId', (req: Request, res: Response) => {
    const fileId = String(req.params.fileId || '');
    if (!/^[a-zA-Z0-9_-]+$/.test(fileId)) {
      res.status(400).json({ error: 'Mã tệp không hợp lệ.' });
      return;
    }

    const metaFilePath = path.join(VAULT_STORAGE_DIR, `${fileId}.meta.json`);
    if (!fs.existsSync(metaFilePath)) {
      res.status(404).json({ error: 'Không tìm thấy tệp báo cáo.' });
      return;
    }

    try {
      const meta = JSON.parse(fs.readFileSync(metaFilePath, 'utf-8')) as {
        fileName: string;
        ext: string;
        mimeType: string;
      };
      const storedFilePath = path.join(VAULT_STORAGE_DIR, `${fileId}${meta.ext}`);
      if (!fs.existsSync(storedFilePath)) {
        res.status(404).json({ error: 'Nội dung tệp không tồn tại trên máy chủ.' });
        return;
      }

      const isDownload = req.query.download === '1';
      res.setHeader('Content-Type', meta.mimeType || 'application/octet-stream');
      res.setHeader(
        'Content-Disposition',
        `${isDownload ? 'attachment' : 'inline'}; filename*=UTF-8''${encodeURIComponent(meta.fileName)}`
      );
      fs.createReadStream(storedFilePath).pipe(res);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Không thể đọc tệp.',
      });
    }
  });

  app.post('/api/excel/analyze', async (req: Request, res: Response) => {
    try {
      const workbook = req.body?.workbook as WorkbookPayload | undefined;
      const slotContext = req.body?.slotContext as SlotContextPayload | undefined;
      if (!workbook || !workbook.fileName || !workbook.activeSheet) {
        res.status(400).json({ error: 'Thiếu dữ liệu bảng tính hợp lệ để phân tích.' });
        return;
      }

      const ai = getGeminiClient();
      const contextText = buildWorkbookPromptContext(workbook);

      const slotBlock = slotContext
        ? [
            `\nNGỮ CẢNH FORM BÁO CÁO ĐƯỢC NỘP VÀO: "${slotContext.title}"`,
            slotContext.description ? `Mô tả form: ${slotContext.description}` : '',
            slotContext.expectedColumns && slotContext.expectedColumns.length > 0
              ? `Các cột kỳ vọng trong form: ${slotContext.expectedColumns.join(', ')}`
              : '',
            slotContext.aiInstruction ? `Yêu cầu đọc riêng của quản lý: ${slotContext.aiInstruction}` : '',
            'Hãy kiểm tra xem file nhân viên thả vào có đủ các cột kỳ vọng trên không; nếu thiếu cột nào hãy ghi rõ trong dataQualityNotes.',
          ]
            .filter(Boolean)
            .join('\n')
        : '';

      const interaction = await withRetry(() =>
        ai.interactions.create({
          model: MODEL_ID,
          system_instruction:
            'Bạn là chuyên gia phân tích dữ liệu bảng tính (Excel/CSV) nói tiếng Việt chuẩn xác, súc tích và thực tế. ' +
            'Hãy đọc kỹ thống kê cột (tính trên toàn bộ dữ liệu) và các dòng dữ liệu CSV mẫu để tóm tắt nội dung tệp, rút ra các phát hiện quan trọng bằng số liệu cụ thể, chỉ ra vấn đề chất lượng dữ liệu (hoặc cột thiếu so với form mẫu nếu có), và gợi ý các câu hỏi đào sâu phù hợp nhất với tệp này. ' +
            'Tuyệt đối không bịa đặt số liệu không có trong dữ liệu được cung cấp.',
          input: `Hãy đọc và phân tích bảng tính sau:${slotBlock}\n\n${contextText}`,
          store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              documentType: {
                type: 'string',
                description: 'Phân loại ngắn gọn của bảng dữ liệu bằng tiếng Việt (ví dụ: Báo cáo doanh thu, Danh sách nhân sự, Theo dõi tồn kho).',
              },
              summary: {
                type: 'string',
                description: 'Tóm tắt 2-4 câu về mục đích, phạm vi và bức tranh tổng thể của trang tính đang xem.',
              },
              keyInsights: {
                type: 'array',
                description: 'Từ 3 đến 5 điểm nổi bật cụ thể kèm số liệu thực tế từ bảng.',
                items: {
                  type: 'object',
                  properties: {
                    title: { type: 'string' },
                    detail: { type: 'string' },
                    severity: {
                      type: 'string',
                      enum: ['info', 'positive', 'warning'],
                    },
                  },
                  required: ['title', 'detail', 'severity'],
                },
              },
              dataQualityNotes: {
                type: 'array',
                description: 'Danh sách các lưu ý về dữ liệu thiếu, trùng lặp hoặc bất thường (tối đa 4 mục, mảng rỗng nếu dữ liệu sạch).',
                items: { type: 'string' },
              },
              suggestedQuestions: {
                type: 'array',
                description: 'Đúng 4 câu hỏi ngắn gọn bằng tiếng Việt mà người dùng nên hỏi tiếp về bảng dữ liệu này.',
                items: { type: 'string' },
              },
            },
            required: ['documentType', 'summary', 'keyInsights', 'dataQualityNotes', 'suggestedQuestions'],
          },
        },
      })
      );

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'AI không trả về nội dung phân tích.' });
        return;
      }

      const parsed = JSON.parse(rawText);
      res.json({ analysis: parsed });
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/excel/chat', async (req: Request, res: Response) => {
    try {
      const workbook = req.body?.workbook as WorkbookPayload | undefined;
      const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
      const history = Array.isArray(req.body?.history)
        ? (req.body.history as { role: string; content: string }[]).slice(-10)
        : [];

      if (!workbook || !workbook.activeSheet || !question) {
        res.status(400).json({ error: 'Thiếu dữ liệu bảng tính hoặc câu hỏi.' });
        return;
      }

      const ai = getGeminiClient();
      const contextText = buildWorkbookPromptContext(workbook);

      const historyBlock =
        history.length > 0
          ? 'LỊCH SỬ TRAO ĐỔI TRƯỚC ĐÓ:\n' +
            history
              .map((m) => `${m.role === 'user' ? 'Người dùng' : 'Trợ lý AI'}: ${m.content}`)
              .join('\n') +
            '\n\n'
          : '';

      const prompt = `${historyBlock}CÂU HỎI HIỆN TẠI CỦA NGƯỜI DÙNG:\n${question}`;

      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders?.();

      const stream = await ai.interactions.create({
        model: MODEL_ID,
        system_instruction:
          'Bạn là chuyên gia đọc và phân tích tệp Excel bằng tiếng Việt. ' +
          'Trả lời trực diện, rõ ràng, dùng danh sách gạch đầu dòng hoặc bảng Markdown gọn gàng khi cần đối chiếu số liệu. ' +
          'Khi nêu con số tổng, trung bình, lớn nhất, nhỏ nhất, hãy dựa vào phần THỐNG KÊ CHÍNH XÁC TỪNG CỘT (tính trên toàn bộ dòng) và dữ liệu CSV mẫu. ' +
          'Nếu câu hỏi yêu cầu chi tiết ở những dòng không nằm trong mẫu CSV (khi file quá lớn), hãy nói rõ giới hạn mẫu thay vì đoán bừa.\n\n' +
          contextText,
        input: prompt,
        stream: true,
        store: false,
      });

      for await (const event of stream) {
        if (event.event_type === 'step.delta' && event.delta.type === 'text' && event.delta.text) {
          res.write(`data: ${JSON.stringify({ type: 'delta', text: event.delta.text })}\n\n`);
        }
      }

      res.write(`data: ${JSON.stringify({ type: 'done' })}\n\n`);
      res.end();
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      if (!res.headersSent) {
        res.status(status).json({ error: message });
      } else {
        res.write(`data: ${JSON.stringify({ type: 'error', error: message })}\n\n`);
        res.end();
      }
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
