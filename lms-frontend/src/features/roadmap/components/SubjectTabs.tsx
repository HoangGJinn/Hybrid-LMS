import { cn } from '@shared/utils/cn';
import type { SubjectRoadmap } from '../types/roadmap.types';

/** One tab per subject; a dot marks a roadmap that is out of date with the student's current mastery. */
export const SubjectTabs = ({
  subjects,
  activeId,
  onSelect,
}: {
  subjects: readonly SubjectRoadmap[];
  activeId: string;
  onSelect: (subjectId: string) => void;
}) => (
  <div role="tablist" aria-label="Subjects" className="mb-4 flex flex-wrap gap-2">
    {subjects.map((s) => {
      const active = s.subjectId === activeId;
      return (
        <button
          key={s.subjectId}
          type="button"
          role="tab"
          aria-selected={active}
          onClick={() => onSelect(s.subjectId)}
          className={cn(
            'relative rounded-full border px-4 py-1.5 text-sm font-medium transition-colors',
            active
              ? 'border-primary bg-primary text-primary-foreground'
              : 'bg-card text-muted-foreground hover:bg-accent hover:text-accent-foreground',
          )}
        >
          {s.subjectName}
          {s.roadmap?.needsRefresh && (
            <span
              aria-label="Roadmap is out of date"
              className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-warning ring-2 ring-background"
            />
          )}
        </button>
      );
    })}
  </div>
);
