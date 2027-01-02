import type { Server } from 'node:http';

export const hooks = new Map<string, Buffer>();
export const hits = new Map<string, number[]>();
// What a hook answers: a status, or a status with JSON for the caller to read, as a bot's terminal hooks need.
// retryAfter is the seconds a caller should wait before it asks again, sent as the Retry-After header.
export type HookAnswer = number | { readonly status: number; readonly json: unknown; readonly retryAfter?: number };
// at: when it was posted, for a post the agents daemon kept while the app was closed.
export const runners = new Map<string, (body: string, at?: number) => HookAnswer | Promise<HookAnswer>>();
export const listener: { server?: Server; ready?: Promise<number>; port?: number } = {};
