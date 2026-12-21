import type { IPty } from 'node-pty';

// What the terminals use of a program's pseudo terminal, whether it runs in main or in the agents daemon.
export type Pty = Pick<IPty, 'pid' | 'onData' | 'onExit' | 'write' | 'resize' | 'kill'>;
