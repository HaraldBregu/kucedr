import type { Server } from 'node:http';

export const hooks = new Map<string, Buffer>();
export const hits = new Map<string, number[]>();
// What a hook answers: a status, or a status with JSON for the caller to read, as a bot's terminal hooks need.
export type HookAnswer = number | { readonly status: number; readonly json: unknown };
export const runners = new Map<string, (body: string) => HookAnswer | Promise<HookAnswer>>();
export const listener: { server?: Server; ready?: Promise<number>; port?: number } = {};
