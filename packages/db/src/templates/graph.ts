// H-214: what the template code needs from Meta. packages/channels' BusinessClient satisfies it;
// tests pass a fake, so no test ever calls Meta.

export interface RemoteTemplate {
  id: string;
  name: string;
  language: string;
  /** Meta's status as sent: APPROVED, PENDING, REJECTED, PAUSED... */
  status: string;
  body: string;
}

export interface TemplateDraft {
  name: string;
  language: string;
  body: string;
  example: readonly string[];
  buttons?: readonly string[] | undefined;
  marketing?: boolean | undefined;
}

export interface TemplateGraph {
  createTemplate(wabaId: string, template: TemplateDraft): Promise<{ id: string; status: string }>;
  deleteTemplate(wabaId: string, name: string): Promise<void>;
  /** Every template of the WABA. */
  templates(wabaId: string): Promise<RemoteTemplate[]>;
  /** Status and rejection reason of one template. */
  templateInfo(id: string): Promise<{ status: string; reason?: string | undefined }>;
}
