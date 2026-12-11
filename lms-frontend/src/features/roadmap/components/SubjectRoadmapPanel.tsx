import { useState } from 'react';
import { AlertTriangle, Loader2, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { toPercent } from '@features/mastery';
import { EmptyState } from '@shared/components/EmptyState';
import { StatCard } from '@shared/components/StatCard';
import { Button } from '@shared/components/ui/button';
import { formatDate } from '@shared/utils/format';
import { useGenerateRoadmap, useUpdateRoadmapItemStatus } from '../hooks/useRoadmaps';
import type { RoadmapItemStatus, SubjectRoadmap } from '../types/roadmap.types';
import { formatMinutes, progressOf } from '../utils/roadmap-view';
import { MasteryOverview } from './MasteryOverview';
import { RoadmapTimeline } from './RoadmapTimeline';

const HORIZONS = [7, 14, 30] as const;
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** Why there is no roadmap yet, and what the AI would plan from. */
const emptyDescription = (s: SubjectRoadmap): string => {
  if (s.plannableTopicCount === 0) {
    return 'None of the topics in this subject has a question bank yet, so there is nothing to plan. A roadmap becomes available once your lecturer adds approved questions.';
  }
  const scope =
    s.plannableTopicCount < s.topicCount
      ? ` The roadmap covers the ${plural(s.plannableTopicCount, 'topic')} that already ha${s.plannableTopicCount === 1 ? 's' : 've'} questions (out of ${s.topicCount}).`
      : '';
  return s.practisedCount === 0
    ? `You have not practised any topic yet. The AI will start you from the course material; practise a few quizzes first for a more accurate plan.${scope}`
    : `The AI will plan your study from your mastery of ${plural(s.practisedCount, 'practised topic')}.${scope}`;
};

const errorText = (error: unknown) => (error instanceof Error ? error.message : 'Something went wrong');

export const SubjectRoadmapPanel = ({ subject }: { subject: SubjectRoadmap }) => {
  const [horizon, setHorizon] = useState<number>(14);
  const generate = useGenerateRoadmap();
  const updateStatus = useUpdateRoadmapItemStatus();
  const { roadmap } = subject;

  const onGenerate = () =>
    generate.mutate(
      { subjectId: subject.subjectId, horizonDays: horizon },
      { onError: (error) => toast.error(errorText(error)) },
    );
  const onStatusChange = (itemId: string, status: RoadmapItemStatus) =>
    updateStatus.mutate({ itemId, status }, { onError: (error) => toast.error(errorText(error)) });

  const generateButton = (label: string) => (
    <Button onClick={onGenerate} disabled={generate.isPending || subject.plannableTopicCount === 0}>
      {generate.isPending ? <Loader2 className="animate-spin" /> : <Sparkles />}
      {generate.isPending ? 'Generating…' : label}
    </Button>
  );

  const horizonPicker = (
    <label className="flex items-center gap-2 text-sm text-muted-foreground">
      Plan for
      <select
        value={horizon}
        onChange={(e) => setHorizon(Number(e.target.value))}
        disabled={generate.isPending}
        className="h-10 rounded-md border border-input bg-background px-2 text-sm text-foreground"
      >
        {HORIZONS.map((d) => (
          <option key={d} value={d}>
            {d} days
          </option>
        ))}
      </select>
    </label>
  );

  if (!roadmap) {
    return (
      <div className="space-y-6">
        <EmptyState
          title="No roadmap for this subject yet"
          description={emptyDescription(subject)}
          action={
            <div className="mt-2 flex flex-wrap items-center justify-center gap-3">
              {horizonPicker}
              {generateButton('Generate roadmap')}
            </div>
          }
        />
        {generate.isPending && <p className="m-0 text-center text-sm text-muted-foreground">This can take up to a minute.</p>}
        <MasteryOverview topics={subject.topics} />
      </div>
    );
  }

  const progress = progressOf(roadmap.items);
  return (
    <div className="space-y-6">
      <section className="rounded-lg border bg-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="m-0 text-lg font-semibold">{roadmap.title}</h2>
            <p className="m-0 mt-1 text-xs text-muted-foreground">
              Version {roadmap.version} · generated {formatDate(roadmap.createdAt)}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {horizonPicker}
            {generateButton('Regenerate')}
          </div>
        </div>
        {roadmap.summary && <p className="m-0 mt-3 text-sm">{roadmap.summary}</p>}
        {subject.plannableTopicCount < subject.topicCount && (
          <p className="m-0 mt-2 text-xs text-muted-foreground">
            Covers {subject.plannableTopicCount} of {plural(subject.topicCount, 'topic')}: the rest have no question
            bank yet.
          </p>
        )}
        {roadmap.needsRefresh && (
          <p className="m-0 mt-3 flex items-center gap-2 rounded-md bg-warning/15 px-3 py-2 text-sm">
            <AlertTriangle className="h-4 w-4 shrink-0 text-warning" />
            Your mastery has changed since this roadmap was made. Regenerate it to plan from your latest results.
          </p>
        )}
        {generate.isPending && (
          <p className="m-0 mt-3 text-sm text-muted-foreground">The AI is building your roadmap. This can take up to a minute.</p>
        )}
      </section>

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Progress" value={`${progress.percent}%`} hint={`${progress.completed}/${progress.total} steps done`} />
        <StatCard
          label="Average mastery"
          value={subject.averageMastery === null ? '–' : `${toPercent(subject.averageMastery)}%`}
          hint={`${subject.practisedCount}/${subject.topicCount} topics practised`}
        />
        <StatCard label="Time left" value={formatMinutes(progress.remainingMinutes)} hint="Estimated for the open steps" />
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <RoadmapTimeline items={roadmap.items} disabled={false} onStatusChange={onStatusChange} />
        <MasteryOverview topics={subject.topics} />
      </div>
    </div>
  );
};
