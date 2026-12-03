import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { aiGenerateService } from '../api/ai-generate.service';
import { aiGenerateKeys } from '../api/queryKeys';
import type { UpdateQuestionRequest } from '../types/ai-generate.types';

export const BANK_PAGE_SIZE = 10;

/** One page of approved questions (the question bank), newest first; kcId '' means every topic. */
export const useQuestionBank = (page: number, kcId: string) =>
  useQuery({
    queryKey: aiGenerateKeys.bank(kcId, page),
    queryFn: () => aiGenerateService.getBank(page, BANK_PAGE_SIZE, kcId),
    placeholderData: keepPreviousData,
  });

/** Topics that have approved questions, with their counts (for the bank filter). */
export const useBankTopics = () =>
  useQuery({
    queryKey: aiGenerateKeys.bankTopics,
    queryFn: () => aiGenerateService.getBankTopics(),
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