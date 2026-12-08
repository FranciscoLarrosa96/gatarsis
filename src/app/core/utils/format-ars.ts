const arsFormatter = new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'ARS',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0
});

const arsFormatterWithCents = new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'ARS',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatArsWithCents(value: number): string {
  return arsFormatterWithCents.format(value).replace(/\s/g, '');
}

export function formatArs(value: number): string {
  return arsFormatter.format(value).replace(/\s/g, '');
}
