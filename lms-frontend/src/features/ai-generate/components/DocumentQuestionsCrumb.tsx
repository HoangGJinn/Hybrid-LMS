import type { CrumbProps } from '@core/router/route-handle';
import { useDocument } from '@features/documents';

/** Breadcrumb label of the lecturer document page: the document's title. */
export const DocumentQuestionsCrumb = ({ params }: CrumbProps) => (
  <>{useDocument(params.courseId ?? '', params.docId ?? '').data?.title ?? 'Document'}</>
);
