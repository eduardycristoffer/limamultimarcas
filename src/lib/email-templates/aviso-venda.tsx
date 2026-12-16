import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Preview,
  Section,
  Text,
} from '@react-email/components'
import type { TemplateEntry } from './registry'

interface AvisoVendaProps {
  titulo?: string
  pedido?: string
  produto?: string
  cliente?: string
  telefone?: string
  cidade?: string
  pagamento?: string
  falta?: string
  entrega?: string
  linkPainel?: string
}

function DetailRow({ label, value, accent = false }: { label: string; value?: string | undefined; accent?: boolean }) {
  if (!value?.trim()) return null

  return (
    <Section style={detailRow}>
      <Text style={detailLabel}>{label}</Text>
      <Text style={accent ? detailValueAccent : detailValue}>{value}</Text>
    </Section>
  )
}

function AvisoVenda({
  titulo,
  pedido,
  produto,
  cliente,
  telefone,
  cidade,
  pagamento,
  falta,
  entrega,
  linkPainel,
}: AvisoVendaProps) {
  const tituloExibido = titulo?.trim() || 'Nova venda confirmada'
  const pedidoExibido = pedido?.trim() || 'Pedido sem número'

  return (
    <Html lang="pt-BR" dir="ltr">
      <Head />
      <Preview>{`${tituloExibido} · ${pedidoExibido}`}</Preview>
      <Body style={main}>
        <Container style={container}>
          <Text style={brand}>LIMA MULTIMARCAS</Text>
          <Text style={internalLabel}>AVISO INTERNO DE VENDA</Text>
          <Heading style={heading}>{tituloExibido}</Heading>
          <Text style={orderNumber}>Pedido {pedidoExibido}</Text>

          <Section style={detailsCard}>
            <DetailRow label="Produto" value={produto} />
            <DetailRow label="Cliente" value={cliente} />
            <DetailRow label="Telefone" value={telefone} />
            <DetailRow label="Cidade" value={cidade} />
            <DetailRow label="Pagamento" value={pagamento} />
            <DetailRow label="Saldo" value={falta} accent />
            <DetailRow label="Entrega" value={entrega} />
          </Section>

          {linkPainel?.trim() ? (
            <Section style={buttonSection}>
              <Button href={linkPainel} style={button}>
                Abrir pedido no painel
              </Button>
            </Section>
          ) : null}

          <Hr style={divider} />
          <Text style={footer}>Mensagem automática para a equipe da Lima Multimarcas.</Text>
        </Container>
      </Body>
    </Html>
  )
}

export const template = {
  component: AvisoVenda,
  subject: (data) => `${data['titulo'] || 'Aviso de venda'} · ${data['pedido'] || 'Pedido'}`,
  displayName: 'Aviso de venda',
  previewData: {
    titulo: 'Sinal de R$ 300 pago',
    pedido: 'LM-ABC123',
    produto: '1× Scooter Elétrica 500 W (Branca)',
    cliente: 'Cliente de exemplo',
    telefone: '(38) 99999-9999',
    cidade: 'Montes Claros/MG',
    pagamento: 'Pix · total R$ 4.290,00',
    falta: 'Falta receber R$ 3.690,00 na entrega',
    entrega: 'Entrega no endereço: Rua X, 10 · Centro',
    linkPainel: 'https://l1mamultimarcas.com.br/admin/pedidos',
  },
} satisfies TemplateEntry

const main = {
  backgroundColor: '#ffffff',
  fontFamily: 'Inter, Arial, Helvetica, sans-serif',
  color: '#0E0E10',
}

const container = {
  boxSizing: 'border-box' as const,
  width: '100%',
  maxWidth: '560px',
  margin: '0 auto',
  padding: '28px 20px 24px',
}

const brand = {
  margin: '0 0 4px',
  color: '#E3000F',
  fontSize: '14px',
  lineHeight: '20px',
  fontWeight: 800,
  letterSpacing: '0.08em',
}

const internalLabel = {
  margin: '0 0 24px',
  color: '#6B6B70',
  fontSize: '11px',
  lineHeight: '16px',
  fontWeight: 700,
  letterSpacing: '0.08em',
}

const heading = {
  margin: '0',
  color: '#0E0E10',
  fontSize: '26px',
  lineHeight: '32px',
  fontWeight: 800,
}

const orderNumber = {
  margin: '8px 0 24px',
  color: '#E3000F',
  fontSize: '16px',
  lineHeight: '24px',
  fontWeight: 700,
}

const detailsCard = {
  padding: '6px 16px',
  backgroundColor: '#F6F6F7',
  border: '1px solid #E7E7E9',
  borderRadius: '10px',
}

const detailRow = {
  padding: '12px 0',
  borderBottom: '1px solid #E7E7E9',
}

const detailLabel = {
  margin: '0 0 3px',
  color: '#6B6B70',
  fontSize: '12px',
  lineHeight: '16px',
  fontWeight: 600,
}

const detailValue = {
  margin: '0',
  color: '#0E0E10',
  fontSize: '15px',
  lineHeight: '22px',
  fontWeight: 600,
  overflowWrap: 'break-word' as const,
}

const detailValueAccent = {
  ...detailValue,
  color: '#E3000F',
}

const buttonSection = {
  padding: '24px 0 4px',
  textAlign: 'center' as const,
}

const button = {
  boxSizing: 'border-box' as const,
  display: 'inline-block',
  width: '100%',
  padding: '15px 20px',
  backgroundColor: '#E3000F',
  borderRadius: '8px',
  color: '#ffffff',
  fontSize: '16px',
  lineHeight: '20px',
  fontWeight: 700,
  textAlign: 'center' as const,
  textDecoration: 'none',
}

const divider = {
  margin: '28px 0 16px',
  borderColor: '#E7E7E9',
}

const footer = {
  margin: '0',
  color: '#6B6B70',
  fontSize: '12px',
  lineHeight: '18px',
  textAlign: 'center' as const,
}
