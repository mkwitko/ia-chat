import type { RemoteTemplate, TemplateGraph } from './graph.ts';

/** Tests only: Meta's templates in memory. */
export class FakeGraph implements TemplateGraph {
  created: string[] = [];
  deleted: string[] = [];
  remote: RemoteTemplate[] = [];
  info = { status: 'PENDING', reason: undefined as string | undefined };
  failOn: string | null = null;
  bodies = new Set<string>();
  createTemplate(_waba: string, template: { name: string; body: string }) {
    if (template.name === this.failOn) return Promise.reject(new Error('boom'));
    // Meta refuses a template with the body of another one.
    if (this.bodies.has(template.body)) return Promise.reject(new Error('Invalid parameter'));
    this.bodies.add(template.body);
    this.created.push(template.name);
    return Promise.resolve({ id: `meta-${template.name}`, status: 'PENDING' });
  }
  deleteTemplate(_waba: string, name: string) {
    this.deleted.push(name);
    return Promise.resolve();
  }
  templates() {
    return Promise.resolve(this.remote);
  }
  templateInfo() {
    return Promise.resolve(this.info);
  }
}
