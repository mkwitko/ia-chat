// RF-29b: many QR code channels dropping in one check round is the gateway or WhatsApp, not the
// owners. The operator is told to publish a notice on the status page (docs/ops/producao.md).
const MIN_DOWN = 3;
const MIN_SHARE = 0.5;

export const MASS_FAILURE_CODE = 'qr_mass_failure';

export function isMassFailure({ down, checked }: { down: number; checked: number }): boolean {
  return down >= MIN_DOWN && down >= checked * MIN_SHARE;
}
