import { EmailAPIError } from '@lovable.dev/email-js'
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
    // O motivo fica no log do servidor; para a tela vai só uma frase curta.
    const code = error instanceof EmailAPIError ? error.code : null
    const status = error instanceof EmailAPIError ? error.status : null
    console.error(`[aviso-venda] envio recusado (código ${code ?? 'sem código'}, status ${status ?? '-'})`)
    return {
      ok: false,
      error:
        code === 'domain_not_verified'
          ? 'O domínio de envio ainda está em verificação de DNS no Lovable. Os avisos começam a sair quando ele ficar ativo.'
          : 'Não foi possível enviar o aviso de venda.',
    }
  }
}
