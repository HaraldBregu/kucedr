import type { Server } from 'node:http';

export const hooks = new Map<string, Buffer>();
export const hits = new Map<string, number[]>();
export const runners = new Map<string, (body: string) => number>();
export const listener: { server?: Server; ready?: Promise<number>; port?: number } = {};
