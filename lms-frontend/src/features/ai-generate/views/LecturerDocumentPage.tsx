import { Link, useParams } from 'react-router';
import { AsyncView } from '@shared/components/AsyncView';
import { EmptyState } from '@shared/components/EmptyState';
import { toAsyncState } from '@shared/utils/async-state';
import { DocumentFileView, useDocument } from '@features/documents';
import { DocumentQuestionsSection } from '../components/DocumentQuestionsSection';

/** Lecturer view of a class document: the file, with the approved questions generated from it below. */
const LecturerDocumentPage = () => {
  const { courseId = '', docId = '' } = useParams();
  const state = toAsyncState(useDocument(courseId, docId));

  return (
    <AsyncView
      state={state}
      empty={
        <EmptyState title="Document not found" action={<Link to={`/lecturer/classes/${courseId}`}>Back to course</Link>} />
      }
    >
      {(doc) => (
        <div className="min-w-0 max-w-full">
          <DocumentFileView doc={doc} />
          <DocumentQuestionsSection classId={courseId} documentId={doc.id} documentTitle={doc.title} />
        </div>
      )}
    </AsyncView>
  );
};

export default LecturerDocumentPage;
