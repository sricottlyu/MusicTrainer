/** 基本音名字母（决定五线谱上的线/间纵向位置） */
export type NoteStep = 'C' | 'D' | 'E' | 'F' | 'G' | 'A' | 'B';

/** 变音升降半音偏移：-2=重降(bb), -1=降(b), 0=自然还原, 1=升(#), 2=重升(##) */
export type AlterValue = -2 | -1 | 0 | 1 | 2;

/** 五线谱需要显式绘制的临时变音记号类型 */
export type AccidentalSymbol = 'bb' | 'b' | 'n' | '#' | '##';

/** 兼具记谱拼写与物理 MIDI 音高的标准音符结构 */
export interface SpelledNote {
  step: NoteStep;
  alter: AlterValue;
  octave: number; // 科学音高八度，中央 C 为 C4 (midi = 60)
  midi: number;   // 物理半音编号 0 ~ 127
}

/** 音程规格定义 */
export interface IntervalSpec {
  id: string;
  nameZh: string;
  shortNameZh: string;
  semitones: number;     // 物理半音跨度
  diatonicSteps: number; // 自然音级字母跨度（一度=0，二度=1，三度=2...）
}

/** 和弦性质规格定义 */
export interface ChordQualitySpec {
  id: string;
  nameZh: string;
  symbol: string;
  intervals: string[]; // 相对根音的 IntervalSpec.id 数组
}

/** 调号与调性规格定义 */
export interface KeySignatureSpec {
  id: string;
  tonic: NoteStep;
  tonicAlter: AlterValue;
  mode: 'major' | 'minor';
  fifths: number;      // 五度圈升降号数量：-7(7降) ~ +7(7升)
  vexFlowKey: string;  // VexFlow 识别的调号标识，如 'C', 'G', 'Bb', 'Am'
  nameZh: string;
}
