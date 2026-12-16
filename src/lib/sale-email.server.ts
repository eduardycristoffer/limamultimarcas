// Somente servidor. Envio do e-mail "aviso-venda" para a loja.
// O envio depende do domínio de e-mail configurado no Lovable (More → Emails). Enquanto ele não estiver
// ativo, esta função só informa que falta configurar: nada quebra no pedido nem no webhook.
import type { SaleAlertData } from "./sale-alert";
export type { SaleAlertData };

/** true quando o envio de e-mails do app já está ligado neste projeto. */
export const SALE_EMAIL_READY = false;

export async function sendSaleAlertEmail(_to: string, _data: SaleAlertData, _idempotencyKey: string): Promise<{ ok: boolean; error?: string }> {
  return { ok: false, error: "O domínio de envio de e-mails ainda não foi configurado no Lovable." };
}
