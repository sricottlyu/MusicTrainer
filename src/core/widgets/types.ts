import type { SpelledNote } from '../music-theory';

/** 组件通用语义高亮状态 */
export type WidgetHighlightStatus =
  | 'default'
  | 'reference'
  | 'selected'
  | 'correct'
  | 'wrong'
  | 'active';

/** 键面与品格文字标签展示模式 */
export type PitchLabelMode = 'note-name' | 'solfege' | 'hidden';

/** 五线谱支持的谱号形态 */
export type StaffClefMode = 'treble' | 'treble_8vb' | 'bass' | 'grand';

export interface StaffNoteItem {
  note: SpelledNote;
  status?: WidgetHighlightStatus;
}
