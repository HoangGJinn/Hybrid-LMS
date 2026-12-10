import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@shared/components/ui/button';

/** Previous / numbered / next buttons under the questions. */
export const QuizPagination = ({
  page,
  pageCount,
  onChange,
}: {
  page: number;
  pageCount: number;
  onChange: (page: number) => void;
}) => {
  if (pageCount <= 1) return null;
  return (
    <nav aria-label="Quiz pages" className="mt-6 flex items-center justify-center gap-2">
      <Button
        variant="outline"
        size="sm"
        disabled={page === 0}
        onClick={() => onChange(page - 1)}
      >
        <ChevronLeft /> Previous
      </Button>
      {Array.from({ length: pageCount }, (_, i) => (
        <Button
          key={i}
          size="sm"
          variant={i === page ? 'default' : 'outline'}
          aria-current={i === page ? 'page' : undefined}
          onClick={() => onChange(i)}
        >
          {i + 1}
        </Button>
      ))}
      <Button
        variant="outline"
        size="sm"
        disabled={page === pageCount - 1}
        onClick={() => onChange(page + 1)}
      >
        Next <ChevronRight />
      </Button>
    </nav>
  );
};
