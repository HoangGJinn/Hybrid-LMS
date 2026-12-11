import type { CrumbProps } from '@core/router/route-handle';
import { useClassAnalytics } from '../hooks/useClassAnalytics';

/** Breadcrumb label for a route with `:classId`: `Analytics > Cơ sở dữ liệu CLC01`. */
export const ClassCrumb = ({ params }: CrumbProps) => (
  <>{useClassAnalytics(params.classId ?? '').data?.className ?? 'Class'}</>
);