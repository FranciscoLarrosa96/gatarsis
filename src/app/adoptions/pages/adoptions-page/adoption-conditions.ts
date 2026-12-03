import { IconName } from '../../../shared/components/icon/icon.component';

export const adoptionHousingPreference = {
  title: 'Preferimos hogares de interior',
  description: 'Priorizamos que el gato viva principalmente en el interior. Puede disfrutar de patios, balcones u otros espacios exteriores si están protegidos para evitar escapes y accidentes.',
} as const;

export const adoptionConditions: readonly { icon: IconName; title: string; description: string }[] = [
  {
    icon: 'check', title: 'Adoptantes mayores de edad',
    description: 'La responsabilidad del animal deberá recaer siempre sobre una persona adulta. Los niños pueden participar de su cuidado, pero no serán sus responsables principales.',
  },
  {
    icon: 'heart', title: 'Castración obligatoria',
    description: 'Las hembras deberán ser castradas alrededor de los 6 meses y los machos alrededor del año de edad, contemplando las indicaciones del profesional veterinario. Se deberá enviar el comprobante correspondiente a Gatarsis.',
  },
  {
    icon: 'stethoscope', title: 'Plan de vacunación completo',
    description: 'La familia adoptante deberá completar el calendario de vacunación indicado por el profesional veterinario, mantener los refuerzos correspondientes y enviar los comprobantes.',
  },
  {
    icon: 'shield', title: 'Estudios de VIF y ViLeF',
    description: 'La familia adoptante se compromete a realizar ambos estudios alrededor de los 6 meses de edad, o antes si corresponde por indicación veterinaria, y enviar los resultados.',
  },
  {
    icon: 'calendar', title: 'Seguimiento durante un año',
    description: 'La familia adoptante deberá mantener el contacto con Gatarsis durante el primer año de adopción, mediante fotografías, videos, mensajes o visitas previamente acordadas.',
  },
  {
    icon: 'paw', title: 'Atención veterinaria y bienestar',
    description: 'El adoptante deberá garantizar alimentación adecuada, higiene, desparasitación, controles veterinarios periódicos, atención ante enfermedades o emergencias, enriquecimiento ambiental y un entorno libre de maltrato.',
  },
  {
    icon: 'home', title: 'Compromiso de por vida',
    description: 'El animal no podrá ser abandonado, vendido, regalado ni entregado a terceros sin previa comunicación con Gatarsis. Si por cualquier circunstancia la familia no pudiera continuar con su cuidado, deberá contactarnos para buscar una solución conjunta.',
  },
];
