// The windows the user can have follow them: above the others and on every desktop.
export const FOLLOWING_WINDOWS = ['bots', 'terminal'] as const;
export type FollowingWindow = (typeof FOLLOWING_WINDOWS)[number];
export type Follows = { readonly window: FollowingWindow; readonly enabled: boolean };
