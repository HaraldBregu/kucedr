import { z } from 'zod';

/** The conversations a channel's account can post in without anyone writing there first, such as Discord server channels. */
export const placesSchema = z
	.array(
		z.object({
			id: z.string().regex(/^[A-Za-z0-9][\w.:@+-]{0,199}$/),
			name: z.string().trim().min(1).max(200),
			group: z.string().trim().max(200).optional(),
		})
	)
	.max(1000);
