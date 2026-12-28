import { useEffect, useState } from 'react';
import { Briefcase, Blocks, Check, GraduationCap, Rocket, Sprout, X } from 'lucide-react';
import { allCourses, gradesForStage, stages } from '../content';
import type { UserState } from '../types';

const STAGE_ICONS: Record<string, typeof Sprout> = {
  primary: Sprout,
  junior: Blocks,
  senior: Rocket,
  university: GraduationCap,
  skills: Briefcase,
};

interface Props {
  open: boolean;
  state: UserState;
  onClose: () => void;
  onConfirm: (stageId: string, gradeId: string) => void;
}

export function GradePickerModal({ open, state, onClose, onConfirm }: Props) {
  const [stageId, setStageId] = useState(state.stageId);
  const [gradeId, setGradeId] = useState(state.gradeId);

  useEffect(() => {
    if (open) {
      setStageId(state.stageId);
      setGradeId(state.gradeId);
    }
  }, [open, state.stageId, state.gradeId]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  const grades = gradesForStage(stageId);
  const stage = stages.find((s) => s.id === stageId);

  const chooseStage = (id: string) => {
    setStageId(id);
    const list = gradesForStage(id);
    const withCourses = list.find((g) => g.count > 0) ?? list[0];
    setGradeId(withCourses?.id ?? '');
  };

  return (
    <div className="modal-backdrop" onMouseDown={onClose} role="presentation">
      <div className="modal grade-modal" onMouseDown={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="选择年级">
        <div className="modal-head">
          <div>
            <span className="eyebrow">学习阶段</span>
            <h2>你现在学到哪一步？</h2>
            <p>选好阶段和年级，首页推荐与科目会跟着变化。</p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="关闭">
            <X size={20} />
          </button>
        </div>

        <div className="stage-picker">
          {stages.map((s) => {
            const Icon = STAGE_ICONS[s.id] ?? Sprout;
            const count = allCourses.filter((c) => c.stageId === s.id).length;
            return (
              <button
                key={s.id}
                type="button"
                className={`stage-option ${stageId === s.id ? 'is-active' : ''}`}
                onClick={() => chooseStage(s.id)}
              >
                <span className="stage-icon">
                  <Icon size={20} />
                </span>
                <strong>{s.name}</strong>
                <small>{count} 门课程</small>
                {stageId === s.id && (
                  <span className="stage-check">
                    <Check size={13} strokeWidth={3} />
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="grade-picker-head">
          <strong>{stage?.name} · 选择年级</strong>
          <span>{stage?.tagline}</span>
        </div>
        <div className="grade-grid">
          {grades.map((g) => (
            <button
              key={g.id}
              type="button"
              className={`grade-option ${gradeId === g.id ? 'is-active' : ''} ${g.count === 0 ? 'is-empty' : ''}`}
              onClick={() => setGradeId(g.id)}
            >
              <strong>{g.name}</strong>
              <small>{g.count > 0 ? `${g.count} 门课` : '课程待补充'}</small>
            </button>
          ))}
        </div>
        {grades.find((g) => g.id === gradeId)?.count === 0 && (
          <p className="grade-hint">这个年级暂时还没有课程，你仍然可以切换；课程中心会提示你查看本学段的其他课程。</p>
        )}

        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            取消
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!gradeId}
            onClick={() => {
              if (!gradeId) return;
              onConfirm(stageId, gradeId);
              onClose();
            }}
          >
            确认切换
          </button>
        </div>
      </div>
    </div>
  );
}
