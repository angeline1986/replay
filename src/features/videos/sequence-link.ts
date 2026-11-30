import { element } from '../../shared/dom.ts'

interface SequenceLink { href: string; count: number; pending: number }

export function videoSequenceLink(sequence: SequenceLink): HTMLElement {
  const link = element('a', 'video-sequence-link', `Ver sequência (+${sequence.count})`)
  link.href = sequence.href
  link.title = sequence.pending ? `${sequence.pending} vídeo(s) aguardando confirmação` : 'Ver sequência da obra'
  return link
}
