import { sendTemplateEmail } from './email-templates/send-email'
import type { SaleAlertData } from './sale-alert'

export type { SaleAlertData }

/** A infraestrutura está configurada; a entrega começa quando o DNS for verificado. */
export const SALE_EMAIL_READY = true

export async function sendSaleAlertEmail(
  to: string,
  data: SaleAlertData,
  idempotencyKey: string,
): Promise<{ ok: boolean; error?: string }> {
  try {
    const result = await sendTemplateEmail('aviso-venda', to, {
      templateData: { ...data },
      idempotencyKey,
    })

    if (result.sent) return { ok: true }

    return {
      ok: false,
      error:
        result.reason === 'recipient_suppressed'
          ? 'O destinatário está com o recebimento bloqueado.'
          : 'O envio foi agendado, mas este aviso não usa agendamento.',
    }
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error && error.message
        ? error.message
        : 'Não foi possível enviar o aviso de venda.',
    }
  }
}
