// Checks everything Meta needs from our side (app, token, webhook, WABA, numbers, templates) and
// prints one line per item, ✓ or ✗ with the reason. Read-only: only GET calls (and the webhook
// verify handshake, which is a GET too). Never prints a token.
//   docker compose -f docker-compose.prod.yml exec -T api node scripts/meta-check.ts [waba-id ...]
// Needs META_APP_ID, META_APP_SECRET, META_ACCESS_TOKEN, META_VERIFY_TOKEN and PUBLIC_API_URL.
const GRAPH = 'https://graph.facebook.com/v27.0';
const WEBHOOK_PATH = '/webhooks/whatsapp';
const CHALLENGE = 'meta-check';
const REQUIRED_SCOPES = ['whatsapp_business_management', 'whatsapp_business_messaging'];
const REQUIRED_TEMPLATES = ['agendamento_confirmado', 'lembrete_agendamento'];
const APPROVED = 'APPROVED';
const VERIFIED = 'verified';
const CONNECTED = 'CONNECTED';
const MESSAGES_FIELD = 'messages';
const WABA_OBJECT = 'whatsapp_business_account';
const MS_PER_S = 1000;
const FIRST_ARG = 2;
const STRING = 'string';

type Json = Record<string, unknown>;
interface Check {
  ok: boolean;
  label: string;
  detail?: string | undefined;
}

const env = process.env;
const need = (name: string): string => {
  const value = env[name];
  if (!value) throw new Error(`Set ${name}.`);
  return value;
};
const appId = need('META_APP_ID');
const appToken = `${appId}|${need('META_APP_SECRET')}`;
const systemToken = need('META_ACCESS_TOKEN');
const results: Check[] = [];
const check = (ok: boolean, label: string, detail?: string): void => {
  results.push({ ok, label, detail });
};

async function graph(path: string, token: string): Promise<Json> {
  const url = `${GRAPH}/${path}${path.includes('?') ? '&' : '?'}access_token=${encodeURIComponent(token)}`;
  const body = (await (await fetch(url)).json()) as Json;
  const error = body.error as { message?: string } | undefined;
  if (error) throw new Error(error.message ?? 'Graph error');
  return body;
}
const isText = (value: unknown): value is string => typeof value === STRING;
const text = (value: unknown, fallback = ''): string => (isText(value) ? value : fallback);
const list = (body: Json): Json[] => (Array.isArray(body.data) ? (body.data as Json[]) : []);

async function checkToken(): Promise<string[]> {
  const info = (await graph(`debug_token?input_token=${systemToken}`, appToken)).data as Json;
  const scopes = (info.scopes as string[] | undefined) ?? [];
  const expires = Number(info.expires_at ?? 0);
  check(info.is_valid === true, 'Token do usuário do sistema válido');
  check(
    expires === 0,
    'Token permanente',
    expires ? `expira em ${new Date(expires * MS_PER_S).toISOString()}` : undefined,
  );
  for (const scope of REQUIRED_SCOPES) check(scopes.includes(scope), `Token com ${scope}`);
  // A system user with every asset of the portfolio has no target_ids: pass the WABA ids instead.
  const granular =
    (info.granular_scopes as { scope: string; target_ids?: string[] }[] | undefined) ?? [];
  return granular.find((g) => g.scope === REQUIRED_SCOPES[0])?.target_ids ?? [];
}

async function checkApp(): Promise<void> {
  const fields = 'name,privacy_policy_url,terms_of_service_url,category,icon_url,app_domains';
  const app = await graph(`${appId}?fields=${fields}`, appToken);
  check(
    Boolean(app.privacy_policy_url),
    'App: política de privacidade',
    text(app.privacy_policy_url, ''),
  );
  check(
    Boolean(app.terms_of_service_url),
    'App: termos de uso',
    text(app.terms_of_service_url, ''),
  );
  check(Boolean(app.icon_url), 'App: ícone');
  check(Boolean(app.category), 'App: categoria', text(app.category, ''));
  const subs = list(await graph(`${appId}/subscriptions`, appToken));
  const waba = subs.find((s) => s.object === WABA_OBJECT);
  const fieldNames = ((waba?.fields as { name: string }[] | undefined) ?? []).map((f) => f.name);
  check(waba?.active === true, 'Webhook do app ativo', text(waba?.callback_url, 'sem assinatura'));
  check(fieldNames.includes(MESSAGES_FIELD), 'Webhook recebe o campo messages');
}

async function checkWebhookHandshake(): Promise<void> {
  const base = need('PUBLIC_API_URL').replace(/\/$/, '');
  const query = `hub.mode=subscribe&hub.verify_token=${encodeURIComponent(need('META_VERIFY_TOKEN'))}&hub.challenge=${CHALLENGE}`;
  const response = await fetch(`${base}${WEBHOOK_PATH}?${query}`);
  const text = await response.text();
  check(
    response.ok && text === CHALLENGE,
    'Nossa URL de webhook responde à verificação',
    `${String(response.status)} ${base}${WEBHOOK_PATH}`,
  );
}

async function checkWaba(waba: string): Promise<void> {
  const info = await graph(
    `${waba}?fields=name,business_verification_status,account_review_status`,
    systemToken,
  );
  const name = text(info.name, waba);
  check(
    info.business_verification_status === VERIFIED,
    `${name}: empresa verificada`,
    text(info.business_verification_status, ''),
  );
  check(
    info.account_review_status === APPROVED,
    `${name}: conta revisada`,
    text(info.account_review_status, ''),
  );
  const apps = list(await graph(`${waba}/subscribed_apps`, systemToken));
  const ours = apps.some((a) => (a.whatsapp_business_api_data as Json | undefined)?.id === appId);
  check(ours, `${name}: nosso app inscrito nos webhooks da conta`);
  await checkNumbers(waba, name);
  const templates = list(
    await graph(`${waba}/message_templates?fields=name,status&limit=100`, systemToken),
  );
  for (const wanted of REQUIRED_TEMPLATES) {
    const status = templates.find((t) => t.name === wanted)?.status;
    check(status === APPROVED, `${name}: modelo ${wanted}`, text(status, 'não existe'));
  }
}

async function checkNumbers(waba: string, name: string): Promise<void> {
  const fields =
    'display_phone_number,verified_name,name_status,status,quality_rating,platform_type';
  const numbers = list(await graph(`${waba}/phone_numbers?fields=${fields}`, systemToken));
  check(numbers.length > 0, `${name}: tem número`);
  for (const n of numbers) {
    const label = `${name}: ${text(n.display_phone_number)}`;
    check(
      n.status === CONNECTED,
      `${label} conectado`,
      `status ${text(n.status)}, ${text(n.platform_type)}`,
    );
    check(
      n.name_status === APPROVED,
      `${label} nome de exibição aprovado`,
      text(n.name_status, ''),
    );
    console.log(`   qualidade ${text(n.quality_rating)}, nome "${text(n.verified_name)}"`);
  }
}

async function run(label: string, step: () => Promise<void>): Promise<void> {
  try {
    await step();
  } catch (error) {
    check(false, label, error instanceof Error ? error.message : String(error));
  }
}

let wabas: string[] = [];
await run('Token', async () => {
  const fromToken = await checkToken();
  wabas = [...new Set([...fromToken, ...process.argv.slice(FIRST_ARG)])];
  check(
    wabas.length > 0,
    'Alguma conta do WhatsApp para conferir',
    wabas.join(', ') || 'passe o id da conta',
  );
});
await run('App', checkApp);
await run('Webhook', checkWebhookHandshake);
for (const waba of wabas) await run(`Conta ${waba}`, () => checkWaba(waba));

for (const r of results) {
  const detail = r.detail ? ` (${r.detail})` : '';
  console.log(`${r.ok ? '✓' : '✗'} ${r.label}${detail}`);
}
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${String(results.length - failed)}/${String(results.length)} ok`);
console.log(
  'Fora do alcance da API: App Review (permissões avançadas) e status do app (modo ao vivo).',
);
process.exitCode = failed ? 1 : 0;
