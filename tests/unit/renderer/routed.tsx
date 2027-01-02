import type { ReactElement } from 'react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';

globalThis.Request ??= class {
	readonly method = 'GET';
	constructor(readonly url: string, init: RequestInit = {}) {
		Object.assign(this, init);
	}
} as unknown as typeof Request;

type Routed = { readonly router: ReturnType<typeof createMemoryRouter>; readonly view: ReactElement };

export const routed = (path: string, element: ReactElement): Routed => {
	const router = createMemoryRouter([{ path, element }, { path: '*', element: <p>Elsewhere</p> }], { initialEntries: [path] });
	return { router, view: <RouterProvider router={router} /> };
};
