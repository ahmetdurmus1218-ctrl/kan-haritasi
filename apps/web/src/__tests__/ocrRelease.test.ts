import { afterEach, describe, expect, it, vi } from 'vitest';

type Fake = { dead: boolean; terminate: () => Promise<void>; setParameters: () => Promise<void>; recognize: () => Promise<unknown> };
const made: Fake[] = [];
const sentToDead: string[] = [];
let gate: Promise<void> = Promise.resolve();
let paramGate: Promise<void> = Promise.resolve();

vi.mock('tesseract.js', () => ({
  OEM: { LSTM_ONLY: 1 },
  PSM: { AUTO: '3' },
  createWorker: async () => {
    await gate;
    const w: Fake = {
      dead: false,
      terminate: async () => void (w.dead = true),
      setParameters: async () => {
        if (w.dead) sentToDead.push('setParameters');
        await paramGate;
      },
      recognize: async () => {
        if (w.dead) sentToDead.push('recognize');
        return { data: { blocks: [] } };
      },
    };
    made.push(w);
    return w;
  },
}));

vi.stubGlobal('document', { baseURI: 'http://localhost/' });
const { recognizeCanvas, releaseOcr } = await import('../lib/ocr');
const canvas = {} as HTMLCanvasElement;
const tick = () => new Promise((r) => setTimeout(r, 20));

describe('OCR işçisini bırakma', () => {
  afterEach(async () => {
    await releaseOcr();
    made.length = 0;
    sentToDead.length = 0;
    gate = paramGate = Promise.resolve();
  });

  it('işçi kurulurken belge kapanırsa işçi kapatılır, sonraki okuma çalışır', async () => {
    let open!: () => void;
    gate = new Promise((r) => (open = r));
    const first = recognizeCanvas(canvas, 1, 1).catch((e: { code: string }) => e.code);
    await tick();
    await releaseOcr();
    open();
    expect(await first).toBe('CANCELLED');
    expect(made).toHaveLength(1);
    expect(made[0]!.dead).toBe(true);
    expect(await recognizeCanvas(canvas, 1, 1)).toHaveLength(2);
    expect(made[1]!.dead).toBe(false);
  });

  it('okuma sürerken bırakılırsa kapatılmış işçiye komut gitmez', async () => {
    await recognizeCanvas(canvas, 1, 1);
    let open!: () => void;
    paramGate = new Promise((r) => (open = r));
    const p = recognizeCanvas(canvas, 1, 1).catch((e: { code: string }) => e.code);
    await tick();
    await releaseOcr();
    open();
    expect(await p).toBe('CANCELLED');
    expect(sentToDead).toEqual([]);
  });
});
