import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { aiGenerateService } from '../api/ai-generate.service';
import { aiGenerateKeys } from '../api/queryKeys';
import type { BankFilter, UpdateQuestionRequest } from '../types/ai-generate.types';

export const BANK_PAGE_SIZE = 20;

/** One page of approved questions (the question bank), newest first, narrowed by class / topic / document. */
export const useQuestionBank = (page: number, filter: BankFilter, enabled = true) =>
  useQuery({
    queryKey: aiGenerateKeys.bank(filter, page),
    queryFn: () => aiGenerateService.getBank(page, BANK_PAGE_SIZE, filter),
    placeholderData: keepPreviousData,
    enabled,
  });

/** Topics that have approved questions, with their counts (for the bank filter). */
export const useBankTopics = (classId: string) =>
  useQuery({
    queryKey: aiGenerateKeys.bankTopics(classId),
    queryFn: () => aiGenerateService.getBankTopics(classId),
    enabled: classId !== '',
  });

/** Documents of a class with how many approved questions each has. */
export const useBankDocuments = (classId: string) =>
  useQuery({
    queryKey: aiGenerateKeys.bankDocuments(classId),
    queryFn: () => aiGenerateService.getBankDocuments(classId),
    enabled: classId !== '',
  });

/** Edits a question that is already in the bank. */
export const useUpdateBankQuestion = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, changes }: { id: string; changes: UpdateQuestionRequest }) =>
      aiGenerateService.updateQuestion(id, changes),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: aiGenerateKeys.bankAll }),
  });
};
