import { Download, FileSpreadsheet, Sparkles, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@shared/components/ui/button';
import { useQuestionBank } from '../hooks/useQuestionBank';
import { useDownloadTemplate, useExportQuestions, useImportQuestions } from '../hooks/useQuestionExcel';
import type { ImportResult } from '../types/ai-generate.types';
import { QuestionBankPanel } from './QuestionBankPanel';

const errorText = (error: unknown) => (error instanceof Error ? error.message : 'Something went wrong');
const MAX_SHOWN_ERRORS = 10;

interface Props {
  classId: string;
  documentId: string;
  /** Used to name the exported file. */
  documentTitle?: string;
}

/**
 * Questions of one document (grouped by topic) with Excel import / export.
 * A document without questions offers two ways to get some: import an Excel file or generate with AI.
 */
export const DocumentQuestionsSection = ({ classId, documentId, documentTitle = 'document' }: Props) => {
  const fileInput = useRef<HTMLInputElement>(null);
  const [report, setReport] = useState<ImportResult | null>(null);
  const bank = useQuestionBank(1, { classId, documentId });
  const importer = useImportQuestions();
  const exporter = useExportQuestions();
  const template = useDownloadTemplate();
  const total = bank.data?.total ?? 0;
  const aiLink = `/lecturer/ai-generator?classId=${classId}&documentId=${documentId}`;

  const handleFile = async (file: File | undefined) => {
    if (fileInput.current) fileInput.current.value = '';
    if (!file) return;
    try {
      const result = await importer.mutateAsync({ classId, documentId, file });
      setReport(result);
      if (result.imported > 0) toast.success(`Imported ${result.imported} question${result.imported === 1 ? '' : 's'}`);
      else toast.error('No question was imported');
    } catch (error) {
      toast.error(errorText(error));
    }
  };

  const run = (action: () => Promise<unknown>) => action().catch((error) => toast.error(errorText(error)));

  const importButton = (
    <Button size="sm" disabled={importer.isPending} onClick={() => fileInput.current?.click()}>
      <Upload className="mr-2 h-4 w-4" />
      {importer.isPending ? 'Importing…' : 'Import Excel'}
    </Button>
  );
  const templateButton = (
    <Button variant="outline" size="sm" disabled={template.isPending} onClick={() => run(() => template.mutateAsync())}>
      <FileSpreadsheet className="mr-2 h-4 w-4" />
      Template
    </Button>
  );

  return (
    <section className="mt-6 min-w-0 rounded-lg border bg-card p-4">
      <input
        ref={fileInput}
        type="file"
        accept=".xlsx"
        className="hidden"
        onChange={(e) => void handleFile(e.target.files?.[0])}
      />
      {bank.isPending ? (
        <p className="m-0 text-sm text-muted-foreground">Loading questions…</p>
      ) : total === 0 ? (
        <div>
          <h3 className="m-0 text-base font-semibold">No questions for this document yet</h3>
          <p className="mt-1 mb-4 text-sm text-muted-foreground">Add some by importing an Excel file or generating them with AI.</p>
          <div className="flex flex-wrap items-center gap-2">
            {importButton}
            <Button variant="outline" size="sm" asChild>
              <Link to={aiLink}>
                <Sparkles className="mr-2 h-4 w-4" />
                Generate with AI
              </Link>
            </Button>
            {templateButton}
          </div>
        </div>
      ) : (
        <>
          <div className="mb-3 flex flex-wrap items-center justify-end gap-2">
            {templateButton}
            {importButton}
            <Button
              variant="outline"
              size="sm"
              disabled={exporter.isPending}
              onClick={() => run(() => exporter.mutateAsync({ classId, documentId, fileName: `Cau-hoi-${documentTitle}.xlsx` }))}
            >
              <Download className="mr-2 h-4 w-4" />
              Export Excel
            </Button>
          </div>
          <QuestionBankPanel key={documentId} classId={classId} documentId={documentId} title="Questions from this document" />
        </>
      )}
      {report && (report.errors.length > 0 || report.duplicates > 0 || report.imported > 0) && (
        <div className="mt-4 rounded-md border bg-muted/40 p-3 text-sm">
          <div className="flex items-start justify-between gap-2">
            <p className="m-0">
              {report.imported} imported
              {report.duplicates > 0 && `, ${report.duplicates} duplicate${report.duplicates === 1 ? '' : 's'} skipped`}
              {report.errors.length > 0 && `, ${report.errors.length} row${report.errors.length === 1 ? '' : 's'} with errors`}.
            </p>
            <button type="button" className="text-muted-foreground" onClick={() => setReport(null)}>
              Dismiss
            </button>
          </div>
          {report.errors.length > 0 && (
            <ul className="mt-2 mb-0 list-disc pl-5 text-muted-foreground">
              {report.errors.slice(0, MAX_SHOWN_ERRORS).map((e) => (
                <li key={`${e.row}-${e.reason}`}>
                  {e.row > 0 ? `Row ${e.row}: ` : ''}
                  {e.reason}
                </li>
              ))}
              {report.errors.length > MAX_SHOWN_ERRORS && <li>…and {report.errors.length - MAX_SHOWN_ERRORS} more</li>}
            </ul>
          )}
        </div>
      )}
    </section>
  );
};
