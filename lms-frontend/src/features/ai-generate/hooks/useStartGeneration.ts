import { useMutation } from '@tanstack/react-query';
import { aiGenerateService } from '../api/ai-generate.service';
import type { StartGenerationRequest } from '../types/ai-generate.types';

/** Asks the backend to generate draft questions from a PDF. Questions are stored as drafts, not in the bank. */
export const useStartGeneration = () =>
  useMutation({
    mutationFn: (request: StartGenerationRequest) => aiGenerateService.startJob(request),
  });
