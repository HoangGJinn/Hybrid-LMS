import { Card } from '@shared/components/ui/card';
import { QuestionBankPanel } from './QuestionBankPanel';

/** Question bank of the class picked above it (AI Assessment page): every approved question, editable in place. */
export const QuestionBankSection = ({ classId }: { classId: string }) => (
  <div className="mt-8">
    <Card title="Question bank">
      <p className="m-0 mb-4 text-sm text-muted-foreground">
        Approved questions of the selected class that students can be given. Open a question to edit it.
      </p>
      <QuestionBankPanel key={classId} classId={classId} />
    </Card>
  </div>
);
