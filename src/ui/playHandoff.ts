const labels: Readonly<Record<string, string>> = { 'not-recorded': 'Not recorded', offered: 'Offered', ignored: 'Ignored', 'voluntarily-joined': 'Joined in by choice' };

/** The form, the receipt and the records name real play after a scene in the same words. */
export const playHandoffLabel = (value: string): string => labels[value] ?? value;
