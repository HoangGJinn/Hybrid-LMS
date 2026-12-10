import { useMutation, useQueryClient } from '@tanstack/react-query';
import { downloadBlob } from '@shared/utils/download';
import { aiGenerateService } from '../api/ai-generate.service';
import { aiGenerateKeys } from '../api/queryKeys';

/** Saves the Excel template for importing questions. */
export const useDownloadTemplate = () =>
  useMutation({
    mutationFn: async () => downloadBlob(await aiGenerateService.downloadTemplate(), 'Mau-import-cau-hoi.xlsx'),
  });

/** Saves the approved questions of one document as an Excel file. */
export const useExportQuestions = () =>
  useMutation({
    mutationFn: async ({ classId, documentId, fileName }: { classId: string; documentId: string; fileName: string }) =>
      downloadBlob(await aiGenerateService.exportQuestions(classId, documentId), fileName),
  });

/** Imports an Excel file into a document; the question bank is refreshed afterwards. */
export const useImportQuestions = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ classId, documentId, file }: { classId: string; documentId: string; file: File }) =>
      aiGenerateService.importQuestions(classId, documentId, file),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: aiGenerateKeys.bankAll }),
  });
};
