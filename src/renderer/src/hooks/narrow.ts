import { useIsMobile } from './use-mobile';

export function useNarrow(): boolean {
	return useIsMobile('(max-width: 1199px)');
}
