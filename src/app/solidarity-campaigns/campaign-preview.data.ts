export const previewCampaign = {
  slug: 'corazones',
  title: '850 corazones, un deseo.',
  description:
    'Ayudanos a reducir la deuda veterinaria de Gatarsis y a seguir cuidando a los gatos que rescatamos en Tandil.',
  story: [
    'Detrás de cada rescate hay consultas, tratamientos y medicamentos. También hay tiempo, cuidados y personas que hacen posible una segunda oportunidad.',
    'Con esta campaña queremos reducir la deuda veterinaria de Gatarsis. Tu aporte se suma al de otras personas para que podamos seguir acompañando a los gatos que rescatamos en Tandil.',
  ],
  fundsPurpose: 'Reducir la deuda veterinaria de Gatarsis',
  currency: 'ARS',
  goalInCents: 85_000_000,
  unitAmountInCents: 100_000,
  heartGoal: 850,
  blockSize: 100,
  maxQuantity: 100,
  messageMaxLength: 500,
  media: {
    hero: {
      url: 'images/cases/tiky/04.avif',
      alt: 'Tiky, una gata rescatada por Gatarsis',
      caption: 'Tiky · Caso de rescate de Gatarsis',
      caseUrl: '/casos/tiky',
    },
  },
  milestones: [
    { heartCount: 107, label: 'Los primeros latidos' },
    { heartCount: 213, label: 'Un cuarto del camino' },
    { heartCount: 425, label: 'Estamos a mitad de camino' },
    { heartCount: 638, label: 'Cada vez más cerca' },
    { heartCount: 850, label: 'Un deseo hecho realidad' },
  ],
} as const;

export interface PreviewActivity {
  from: number;
  to: number;
  displayName?: string;
  message?: string;
}

export const previewActivity: PreviewActivity[] = [
  { from: 235, to: 237, displayName: 'Mariana', message: 'Por más segundas oportunidades.' },
  { from: 234, to: 234 },
  { from: 229, to: 233, displayName: 'Sofía' },
];

export const previewOutcomes = {
  CONFIRMED: {
    title: '¡Gracias por dejar tu huella!',
    description: 'Tus corazones ya forman parte del mural de prueba.',
  },
  VERIFYING: {
    title: 'Estamos verificando el aporte',
    description: 'Los corazones se sumarán al mural cuando el pago se acredite.',
  },
  PENDING: {
    title: 'Tu pago está pendiente',
    description:
      'Podés consultar el estado cuando quieras. Los corazones todavía están disponibles.',
  },
  REJECTED: {
    title: 'El pago fue rechazado',
    description: 'Podés revisar el resumen y volver a intentar.',
  },
  CANCELED: {
    title: 'El pago fue cancelado',
    description: 'Podés retomar tu aporte cuando quieras.',
  },
  EXPIRED: {
    title: 'El pago venció',
    description: 'Volvé al resumen para iniciar un nuevo intento.',
  },
  ERROR: {
    title: 'No pudimos consultar el pago',
    description: 'Podés volver a intentar la consulta.',
  },
} as const;

export type PreviewOutcome = keyof typeof previewOutcomes;

export { overviewRows } from './campaign-overview';
