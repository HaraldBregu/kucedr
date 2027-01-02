import { lazy } from 'react';

export const Outcome = lazy(() => import('./ActivityOutcome').then((module) => ({ default: module.ActivityOutcome })));
