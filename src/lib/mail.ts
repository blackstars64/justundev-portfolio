// =============================================================================
// src/lib/mail.ts — le client Resend, créé au moment de l'envoi
// =============================================================================
// Créé au chargement du module, il faisait échouer `next build` sans RESEND_API_KEY
// (« Missing API key ») : aucun build possible sans le secret, en CI comme en local.
// Les routes vérifient la clé avant d'appeler getResend().

import { Resend } from 'resend';

let _resend: Resend | null = null;

export function getResend(): Resend {
  if (!_resend) _resend = new Resend(process.env.RESEND_API_KEY);
  return _resend;
}
