import { useParams } from 'react-router';
import { QuestionBankPanel } from '../components/QuestionBankPanel';

/** "Question bank" tab of a class: the approved questions of the course, grouped by topic (knowledge component). */
const LecturerQuestionBankPage = () => {
  const { courseId = '' } = useParams();
  return (
    <div>
      <p className="mt-0 mb-4 text-sm text-muted-foreground">
        Approved questions generated from this course&apos;s documents, grouped by topic. Open a question to edit it.
      </p>
      <QuestionBankPanel key={courseId} classId={courseId} />
    </div>
  );
};

export default LecturerQuestionBankPage;
