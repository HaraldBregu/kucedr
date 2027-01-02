import type { Location } from 'react-router-dom';

// The entry of the history the page was opened with. An address that names it goes on with the same page: one that was only
// corrected, or that Settings gave back when it closed.
export const placeOf = ({ key, state }: Location): string => (state as { place?: string } | null)?.place ?? key;
