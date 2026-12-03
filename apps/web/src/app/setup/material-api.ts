import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { KnowledgeInput } from './setup-api';

// Mirrors apps/api/src/setup/material/* (H-78); the web does not import server code.

export const SourceKind = { pdf: 'pdf', docx: 'docx', text: 'text', site: 'site' } as const;
export type SourceKind = (typeof SourceKind)[keyof typeof SourceKind];

export interface MaterialSource {
  id: string;
  name: string;
  kind: SourceKind;
  sizeBytes: number;
  createdAt: string;
  /** Approved questions that came from this source. */
  questions: number;
}

export type NewSource =
  | { kind: 'file'; name: string; data: string }
  | { kind: 'text'; name: string; text: string }
  | { kind: 'site'; url: string };

export interface MaterialDraft extends KnowledgeInput {
  documentId?: string;
}

export const SOURCES_PATH = '/api/knowledge/sources';
const PATH = SOURCES_PATH;
const KNOWLEDGE = '/api/knowledge';
const POST = 'POST';
/** Same cap as core MATERIAL_MAX_FILE_BYTES: checked here so a big file is not even sent. */
export const MAX_FILE_BYTES = 5_242_880;
export const FILE_ACCEPT = '.pdf,.docx,.txt,.md';
const DATA_URL_SEPARATOR = ',';

export const useSources = () =>
  useQuery({
    queryKey: [PATH],
    queryFn: () => api<{ sources: MaterialSource[] }>(PATH),
  });

export const useAddSource = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: NewSource) => api<MaterialSource>(PATH, { method: POST, body }),
    onSuccess: () => client.invalidateQueries({ queryKey: [PATH] }),
  });
};

export const useRemoveSource = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api(`${PATH}/${id}`, { method: 'DELETE' }),
    onSuccess: () => client.invalidateQueries({ queryKey: [PATH] }),
  });
};

/** "Gerar perguntas do meu material": drafts only; each is saved when the owner approves it. */
export const useGenerateFromMaterial = () =>
  useMutation({
    mutationFn: () =>
      api<{ items: MaterialDraft[] }>(`${KNOWLEDGE}/generate`, {
        method: POST,
        body: { from: 'material' },
      }),
  });

/** The file as base64, without the data-URL prefix. */
export function fileBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const url = reader.result instanceof ArrayBuffer ? '' : (reader.result ?? '');
      resolve(url.split(DATA_URL_SEPARATOR).pop() ?? '');
    };
    reader.onerror = () => {
      reject(reader.error ?? new Error(reader.readyState.toString()));
    };
    reader.readAsDataURL(file);
  });
}
